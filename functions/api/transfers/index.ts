import { all, batch, errorJson, type Env } from "../../_shared/d1";
import { requireSession, roleError, writeAuditLog } from "../../_shared/auth";
import { generateRefCode } from "../../_shared/crypto";

interface Context { request: Request; env: Env; }
interface AccountRow { id:number; nickname:string; account_type:string; status:string; available_balance:number; current_balance:number; credit_limit:number|null; }
interface RecipientRow { id:number; name:string; }
interface TransferRow { id:number; user_id:number; source_account_id:number; source_name:string; destination_account_id:number|null; destination_name:string|null; recipient_id:number|null; recipient_name:string|null; transfer_kind:string; amount:number; memo:string; status:string; reference_code:string; created_at:string; }

export async function onRequestGet({request,env}:Context):Promise<Response> {
 const s=await requireSession(request,env); if(s.response)return s.response;
 const forbidden=roleError(s.user,"customer"); if(forbidden)return forbidden;
 const rows=await all<TransferRow>(env.DB,`SELECT tr.*,sa.nickname AS source_name,da.nickname AS destination_name,r.name AS recipient_name
 FROM transfers tr JOIN accounts sa ON tr.source_account_id=sa.id
 LEFT JOIN accounts da ON tr.destination_account_id=da.id
 LEFT JOIN recipients r ON tr.recipient_id=r.id
 WHERE tr.user_id=? ORDER BY tr.created_at DESC,tr.id DESC`,[s.user.id]);
 return Response.json({transfers:rows.map(t=>({id:t.id,userId:t.user_id,sourceAccountId:t.source_account_id,sourceAccountName:t.source_name,destinationAccountId:t.destination_account_id,destinationAccountName:t.destination_name,recipientId:t.recipient_id,recipientName:t.recipient_name,transferKind:t.transfer_kind,amount:Number(t.amount),memo:t.memo,status:t.status,referenceCode:t.reference_code,createdAt:t.created_at}))},{headers:{"Cache-Control":"no-store"}});
}

export async function onRequestPost({request,env}:Context):Promise<Response> {
 const s=await requireSession(request,env); if(s.response)return s.response;
 const forbidden=roleError(s.user,"customer"); if(forbidden)return forbidden;
 let body:any; try{body=await request.json();}catch{return errorJson("Invalid JSON request body.",400);}
 const kind=body?.transferKind==="zelle"?"zelle":"internal";
 const sourceId=Number(body?.sourceAccountId),destId=body?.destinationAccountId?Number(body.destinationAccountId):null,recipientId=body?.recipientId?Number(body.recipientId):null;
 const raw=typeof body?.amount==="number"?body.amount:Number(body?.amount),amount=Number.isFinite(raw)&&raw>0?Math.round(raw*100)/100:null;
 const memo=typeof body?.memo==="string"?body.memo.trim().slice(0,140):"";
 if(!amount||amount>250000)return errorJson("Please enter a valid simulated transfer amount greater than $0.00.",400);
 if(kind==="internal"&&!destId)return errorJson("Please select a destination account.",400);
 if(kind==="internal"&&sourceId===destId)return errorJson("Source and destination accounts cannot be the same.",400);
 if(kind==="zelle"&&!recipientId)return errorJson("Please select a Zelle® demonstration recipient.",400);
 const source=await env.DB.prepare("SELECT * FROM accounts WHERE id=? AND user_id=?").bind(sourceId,s.user.id).first<AccountRow>();
 if(!source)return errorJson("Source account not found.",400);
 if(source.status!=="Active")return errorJson("Source account is not active.",400);
 if(source.account_type==="Credit Card")return errorJson("Please choose a Checking or Savings account as the transfer source.",400);
 if(Number(source.available_balance)<amount)return errorJson(`Insufficient available balance in ${source.nickname}.`,400);
 let dest:AccountRow|null=null,recipient:RecipientRow|null=null;
 if(kind==="internal"){
  dest=await env.DB.prepare("SELECT * FROM accounts WHERE id=? AND user_id=?").bind(destId,s.user.id).first<AccountRow>();
  if(!dest)return errorJson("Destination account not found.",400);
 }else{
  recipient=await env.DB.prepare("SELECT id,name FROM recipients WHERE id=? AND user_id=?").bind(recipientId,s.user.id).first<RecipientRow>();
  if(!recipient)return errorJson("Recipient not found.",400);
 }
 const now=new Date().toISOString(),ref=generateRefCode("TRF");
 const sourceAvail=Math.round((Number(source.available_balance)-amount)*100)/100,sourceCurr=Math.round((Number(source.current_balance)-amount)*100)/100;
 const destLabel=dest?.nickname??recipient!.name;
 const statements=[];
 statements.push(env.DB.prepare("UPDATE accounts SET available_balance=?,current_balance=? WHERE id=? AND user_id=? AND status='Active' AND account_type<>'Credit Card' AND available_balance>=?").bind(sourceAvail,sourceCurr,source.id,s.user.id,amount));
 if(dest){
  let destAvail=Number(dest.available_balance),destCurr=Number(dest.current_balance);
  if(dest.account_type==="Credit Card"){destCurr=Math.max(0,Math.round((destCurr-amount)*100)/100);const limit=Number(dest.credit_limit||15000);destAvail=Math.min(limit,Math.round((limit-destCurr)*100)/100);}
  else{destAvail=Math.round((destAvail+amount)*100)/100;destCurr=Math.round((destCurr+amount)*100)/100;}
  statements.push(env.DB.prepare("UPDATE accounts SET available_balance=?,current_balance=? WHERE id=? AND user_id=? AND changes()=1").bind(destAvail,destCurr,dest.id,s.user.id));
 }
 statements.push(env.DB.prepare(`INSERT INTO transactions(account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
 SELECT ?,?,'Internal Transfer','Transfer',?,?,?,'debit','Completed',?,?,1,? WHERE changes()=1`).bind(source.id,s.user.id,`Transfer to ${destLabel}`,memo||"Simulated internal account transfer",amount,sourceAvail,ref,now));
 if(dest) statements.push(env.DB.prepare(`INSERT INTO transactions(account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
 SELECT ?,?,?,'Transfer',?,?,?,'credit','Completed',?,?,1,? WHERE changes()=1`).bind(dest.id,s.user.id,dest.account_type==="Credit Card"?"Card Payment":"Internal Transfer",`Transfer from ${source.nickname}`,memo||"Simulated internal account transfer",amount,dest.account_type==="Credit Card"?Math.max(0,Number(dest.current_balance)-amount):Number(dest.available_balance)+amount,ref,now));
 else statements.push(env.DB.prepare(`INSERT INTO transactions(account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
 SELECT ?,?,'Zelle® Transfer','Transfer',?,?,?,'debit','Completed',?,?,1,? WHERE changes()=1`).bind(source.id,s.user.id,`Zelle® to ${recipient!.name}`,memo||"Simulated Zelle® peer transfer",amount,sourceAvail,ref,now));
 statements.push(env.DB.prepare(`INSERT INTO transfers(user_id,source_account_id,destination_account_id,recipient_id,transfer_kind,amount,memo,status,reference_code,created_at)
 SELECT ?,?,?,?,?,?,?,'Completed (Simulated)',?,? WHERE changes()=1`).bind(s.user.id,source.id,destId,recipientId,kind,amount,memo,ref,now));
 statements.push(env.DB.prepare(`INSERT INTO notifications(user_id,category,title,message,is_read,created_at)
 SELECT ?,'Transfer',?,?,0,? WHERE changes()=1`).bind(s.user.id,kind==="zelle"?"Simulated Zelle® Transfer Sent":"Simulated Transfer Completed",`A simulated transfer of $${amount.toFixed(2)} from ${source.nickname} to ${destLabel} completed (${ref}).`,now));
 const results=await batch(env.DB,statements);
 if(Number(results[0]?.meta?.changes??0)===0)return errorJson("Unable to complete simulated transfer. Please verify the source account balance and try again.",400);
 const transferId=Number(results[statements.length-2]?.meta?.last_row_id??0);
 await writeAuditLog(env,s.user.id,s.user.email,"customer",kind==="zelle"?"ZELLE_TRANSFER":"INTERNAL_TRANSFER","transfer",String(transferId),`Simulated $${amount.toFixed(2)} transfer from ${source.nickname} to ${destLabel}`);
 return Response.json({transfer:{id:transferId,referenceCode:ref,amount,sourceName:source.nickname,destinationName:destLabel,transferKind:kind,createdAt:now}},{status:201,headers:{"Cache-Control":"no-store"}});
}
