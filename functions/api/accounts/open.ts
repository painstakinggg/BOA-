import { batch, errorJson, first, type Env } from "../../_shared/d1";
import { requireSession, roleError, writeAuditLog } from "../../_shared/auth";
import { generateRefCode } from "../../_shared/crypto";
interface Context{request:Request;env:Env;}
interface AccountRow{id:number;user_id:number;institution_name:string;account_type:string;nickname:string;masked_number:string;available_balance:number;current_balance:number;credit_limit:number|null;apy_or_apr:string;status:string;created_at:string;}
export async function onRequestPost({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 let b:any;try{b=await request.json();}catch{return errorJson("Invalid JSON request body.",400);}
 const type=typeof b?.accountType==="string"?b.accountType.trim():"",nickname=typeof b?.nickname==="string"?b.nickname.trim():"",deposit=Number(b?.initialDeposit??0);
 if(!["Checking","Savings","Credit Card"].includes(type))return errorJson("Please select a valid account type (Checking, Savings, or Credit Card).",400);
 if(nickname.length<2||nickname.length>60)return errorJson("Account nickname must be between 2 and 60 characters.",400);
 if(!Number.isFinite(deposit)||deposit<0||deposit>100000)return errorJson("Initial simulated deposit must be between $0 and $100,000.",400);
 const last4=String(crypto.getRandomValues(new Uint32Array(1))[0]%9000+1000),fullNickname=nickname.includes(last4)?nickname:`${nickname} - ${last4}`,masked=`•••• ${last4}`;
 const now=new Date().toISOString(),ref=generateRefCode("APP"),apy=type==="Savings"?"4.15% APY":type==="Checking"?"0.45% APY":"18.99% APR",limit=type==="Credit Card"?10000:null,avail=type==="Credit Card"?10000:Math.round(deposit*100)/100,curr=type==="Credit Card"?0:Math.round(deposit*100)/100;
 const insert=env.DB.prepare(`INSERT INTO accounts(user_id,institution_name,account_type,nickname,masked_number,available_balance,current_balance,credit_limit,apy_or_apr,status,created_at)
 VALUES(?,'Meridian Crest Bank',?,?,?,?,?,?,?,'Active',?)`).bind(s.user.id,type,fullNickname,masked,avail,curr,limit,apy,now);
 const statements=[
  insert,
  env.DB.prepare(`INSERT INTO applications(user_id,product_id,product_name,account_type,nickname,initial_deposit,status,reference_code,created_at)
  VALUES(?,NULL,?,?,?,?,'Approved (Simulated)',?,?)`).bind(s.user.id,`Meridian ${type}`,type,fullNickname,curr,ref,now),
  env.DB.prepare(`INSERT INTO notifications(user_id,category,title,message,is_read,created_at)
  VALUES(?,'Account','New Simulated Account Opened',?,0,?)`).bind(s.user.id,`Your new simulated ${type} account (${fullNickname}) is now active.`,now)
 ];
 const results=await batch(env.DB,statements),id=Number(results[0]?.meta?.last_row_id??0);
 if(!id)return errorJson("Unable to open simulated account.",500);
 if(type!=="Credit Card"&&curr>0){
  await env.DB.prepare(`INSERT INTO transactions(account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
  VALUES(?,?,'Opening Deposit','Deposit','Initial Account Funding (Simulated)','Simulated opening deposit',?,'credit','Completed',?,?,1,?)`).bind(id,s.user.id,curr,curr,generateRefCode("TX"),now).run();
 }
 const row=await first<AccountRow>(env.DB,"SELECT * FROM accounts WHERE id=? AND user_id=?",[id,s.user.id]);
 if(!row)return errorJson("Account was created but could not be retrieved.",500);
 await writeAuditLog(env,s.user.id,s.user.email,"customer","OPEN_ACCOUNT","account",String(id),`Opened simulated ${type}: ${fullNickname}`);
 return Response.json({account:{id:row.id,userId:row.user_id,institutionName:row.institution_name,accountType:row.account_type,nickname:row.nickname,maskedNumber:row.masked_number,availableBalance:Number(row.available_balance),currentBalance:Number(row.current_balance),creditLimit:row.credit_limit===null?null:Number(row.credit_limit),apyOrApr:row.apy_or_apr,status:row.status,createdAt:row.created_at},referenceCode:ref},{status:201,headers:{"Cache-Control":"no-store"}});
}
