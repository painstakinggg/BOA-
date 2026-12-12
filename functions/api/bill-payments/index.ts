import { all, errorJson, first, json, readJson, run, type Env } from "../../_shared/d1";
import { requireSession, roleError, writeAuditLog } from "../../_shared/auth";
import { generateRefCode } from "../../_shared/crypto";
interface Context {request:Request;env:Env;}
interface PaymentRow {id:number;user_id:number;biller_id:number;biller_name:string;account_id:number;account_name?:string;amount:number;scheduled_date:string;memo:string;status:string;reference_code:string;created_at:string;}
interface BillerRow {id:number;name:string;category:string;account_number_masked:string;}
interface AccountRow {id:number;nickname:string;account_type:string;status:string;available_balance:number;current_balance:number;}
function formatPayment(p:PaymentRow){return {id:p.id,userId:p.user_id,billerId:p.biller_id,billerName:p.biller_name,accountId:p.account_id,accountName:p.account_name,amount:Number(p.amount),scheduledDate:p.scheduled_date,memo:p.memo,status:p.status,referenceCode:p.reference_code,createdAt:p.created_at};}
export async function onRequestGet({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const rows=await all<PaymentRow>(env.DB,`SELECT bp.*,a.nickname AS account_name FROM bill_payments bp JOIN accounts a ON bp.account_id=a.id WHERE bp.user_id=? ORDER BY bp.created_at DESC,bp.id DESC`,[s.user.id]);
 return json({payments:rows.map(formatPayment)});
}
export async function onRequestPost({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const b=await readJson<{billerId?:unknown;accountId?:unknown;amount?:unknown;scheduledDate?:unknown;memo?:unknown}>(request);
 const billerId=Number(b.billerId),accountId=Number(b.accountId),raw=typeof b.amount==="number"?b.amount:Number(b.amount);
 const amount=Number.isFinite(raw)&&raw>0?Math.round(raw*100)/100:null;
 const scheduledDate=typeof b.scheduledDate==="string"?b.scheduledDate.trim():"";
 const memo=typeof b.memo==="string"?b.memo.trim().slice(0,120):"";
 if(!amount||amount>100000)return errorJson("Please enter a valid payment amount greater than $0.00.",400);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate))return errorJson("Please select a valid payment date.",400);
 const biller=await first<BillerRow>(env.DB,"SELECT * FROM billers WHERE id=? AND user_id=?",[billerId,s.user.id]);
 if(!biller)return errorJson("Selected biller not found.",400);
 const acc=await first<AccountRow>(env.DB,"SELECT * FROM accounts WHERE id=? AND user_id=?",[accountId,s.user.id]);
 if(!acc||acc.status!=="Active")return errorJson("Selected payment account is unavailable.",400);
 if(acc.account_type==="Credit Card")return errorJson("Please choose a Checking or Savings account for Bill Pay.",400);
 if(Number(acc.available_balance)<amount)return errorJson(`Insufficient funds in ${acc.nickname} for this payment.`,400);
 const now=new Date().toISOString(),ref=generateRefCode("BP"),immediate=scheduledDate<=now.slice(0,10),status=immediate?"Completed":"Scheduled";
 const inserted=await run(env.DB,`INSERT INTO bill_payments(user_id,biller_id,biller_name,account_id,amount,scheduled_date,memo,status,reference_code,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)`,[s.user.id,biller.id,biller.name,acc.id,amount,scheduledDate,memo,status,ref,now]);
 if(immediate){
  const avail=Math.round((Number(acc.available_balance)-amount)*100)/100,curr=Math.round((Number(acc.current_balance)-amount)*100)/100;
  const changed=await run(env.DB,"UPDATE accounts SET available_balance=?,current_balance=? WHERE id=? AND user_id=? AND available_balance>=?",[avail,curr,acc.id,s.user.id,amount]);
  if(Number(changed.meta?.changes??0)===0)return errorJson("Insufficient funds for this payment.",400);
  await run(env.DB,`INSERT INTO transactions(account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at) VALUES(?,?,'Bill Payment',?,?,?,?,'debit','Completed',?,?,1,?)`,[acc.id,s.user.id,biller.category,biller.name,memo||`Simulated bill payment (${biller.account_number_masked})`,amount,avail,ref,now]);
 }
 await run(env.DB,"INSERT INTO notifications(user_id,category,title,message,is_read,created_at) VALUES(?,'Payment',?,?,0,?)",[s.user.id,immediate?"Simulated Bill Payment Completed":"Simulated Bill Payment Scheduled",`${biller.name} payment of $${amount.toFixed(2)} from ${acc.nickname} is ${status.toLowerCase()} (${ref}).`,now]);
 await writeAuditLog(env,s.user.id,s.user.email,"customer","BILL_PAYMENT","bill_payment",String(inserted.meta?.last_row_id),`Simulated bill payment $${amount.toFixed(2)} to ${biller.name} (${status})`);
 return json({payment:{id:Number(inserted.meta?.last_row_id),billerName:biller.name,accountName:acc.nickname,amount,scheduledDate,status,referenceCode:ref}},201);
}
