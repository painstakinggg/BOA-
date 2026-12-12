import { all, batch, errorJson, type Env } from "../../_shared/d1";
import { requireSession, roleError, writeAuditLog } from "../../_shared/auth";
import { generateRefCode } from "../../_shared/crypto";
interface Context { request:Request; env:Env; }
interface AccountRow { id:number; nickname:string; account_type:string; status:string; available_balance:number; current_balance:number; }
interface DepositRow { id:number; user_id:number; account_id:number; account_name:string; amount:number; check_number:string; front_image_data:string; back_image_data:string; status:string; reference_code:string; created_at:string; }
function validImage(value:unknown):value is string{return typeof value==="string"&&/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)&&value.length<=3500000;}
export async function onRequestGet({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const rows=await all<DepositRow>(env.DB,`SELECT cd.*,a.nickname AS account_name FROM check_deposits cd JOIN accounts a ON cd.account_id=a.id WHERE cd.user_id=? ORDER BY cd.created_at DESC,cd.id DESC`,[s.user.id]);
 return Response.json({deposits:rows.map(d=>({id:d.id,userId:d.user_id,accountId:d.account_id,accountName:d.account_name,amount:Number(d.amount),checkNumber:d.check_number,frontImageData:d.front_image_data,backImageData:d.back_image_data,status:d.status,referenceCode:d.reference_code,createdAt:d.created_at}))},{headers:{"Cache-Control":"no-store"}});
}
export async function onRequestPost({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 let b:any;try{b=await request.json();}catch{return errorJson("Invalid JSON request body.",400);}
 const accountId=Number(b?.accountId),raw=typeof b?.amount==="number"?b.amount:Number(b?.amount),amount=Number.isFinite(raw)&&raw>0?Math.round(raw*100)/100:null;
 const checkNumber=typeof b?.checkNumber==="string"?b.checkNumber.trim().slice(0,20):"";
 if(!amount||amount>50000)return errorJson("Simulated check deposit amount must be between $0.01 and $50,000.00.",400);
 if(!validImage(b?.frontImageData)||!validImage(b?.backImageData))return errorJson("Valid front and back check images (PNG, JPEG, or WebP) are required.",400);
 const acc=await env.DB.prepare("SELECT * FROM accounts WHERE id=? AND user_id=?").bind(accountId,s.user.id).first<AccountRow>();
 if(!acc||acc.status!=="Active")return errorJson("Selected deposit account not found.",400);
 if(acc.account_type==="Credit Card")return errorJson("Checks can only be deposited into Checking or Savings accounts.",400);
 const now=new Date().toISOString(),ref=generateRefCode("CHK"),number=checkNumber||String(crypto.getRandomValues(new Uint32Array(1))[0]%9000+1000);
 const results=await batch(env.DB,[
  env.DB.prepare("UPDATE accounts SET available_balance=ROUND(available_balance+?,2),current_balance=ROUND(current_balance+?,2) WHERE id=? AND user_id=? AND status='Active' AND account_type<>'Credit Card'").bind(amount,amount,acc.id,s.user.id),
  env.DB.prepare(`INSERT INTO transactions(account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
   SELECT id,user_id,'Check Deposit','Deposit',?,'Simulated mobile check deposit',?,'credit','Completed',available_balance,?,1,? FROM accounts WHERE id=? AND user_id=? AND changes()=1`).bind(`Mobile Check Deposit #${number}`,amount,ref,now,acc.id,s.user.id),
  env.DB.prepare(`INSERT INTO check_deposits(user_id,account_id,amount,check_number,front_image_data,back_image_data,status,reference_code,created_at)
   SELECT ?,?,?,?,?,?,'Completed (Simulated)',?,? WHERE changes()=1`).bind(s.user.id,acc.id,amount,number,b.frontImageData,b.backImageData,ref,now),
  env.DB.prepare(`INSERT INTO notifications(user_id,category,title,message,is_read,created_at)
   SELECT ?,'Deposit','Simulated Check Deposit Processed',?,0,? WHERE changes()=1`).bind(s.user.id,`Your simulated mobile check deposit (#${number}) of $${amount.toFixed(2)} to ${acc.nickname} is complete.`,now)
 ]);
 if(Number(results[0]?.meta?.changes??0)!==1)return errorJson("Unable to process simulated check deposit. Please retry.",400);
 const id=Number(results[2]?.meta?.last_row_id??0);
 if(!id)return errorJson("Unable to record simulated check deposit.",500);
 await writeAuditLog(env,s.user.id,s.user.email,"customer","CHECK_DEPOSIT","check_deposit",String(id),`Simulated check deposit $${amount.toFixed(2)} into ${acc.nickname}`);
 return Response.json({deposit:{id,accountName:acc.nickname,amount,checkNumber:number,referenceCode:ref,status:"Completed (Simulated)",createdAt:now}},{status:201,headers:{"Cache-Control":"no-store"}});
}
