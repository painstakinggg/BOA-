import { all, first, batch, errorJson, type Env } from "../../../_shared/d1";
import { requireSession, roleError, writeAuditLog } from "../../../_shared/auth";
import { generateRefCode } from "../../../_shared/crypto";
interface Context{request:Request;env:Env;params:Record<string,string>;}
function format(a:any){return{id:a.id,userId:a.user_id,institutionName:a.institution_name,accountType:a.account_type,nickname:a.nickname,maskedNumber:a.masked_number,availableBalance:Number(a.available_balance),currentBalance:Number(a.current_balance),creditLimit:a.credit_limit===null?null:Number(a.credit_limit),apyOrApr:a.apy_or_apr,status:a.status,createdAt:a.created_at};}
export async function onRequestPut({request,env,params}:Context):Promise<Response>{const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"admin");if(f)return f;const id=Number(params.id);let b:any;try{b=await request.json()}catch{return errorJson("Invalid JSON request body.",400)}const nickname=typeof b?.nickname==="string"?b.nickname.trim():"";if(nickname.length<2||nickname.length>60)return errorJson("Account nickname must be 2 to 60 characters.",400);const old=await first<any>(env.DB,"SELECT * FROM accounts WHERE id=?",[id]);if(!old)return errorJson("Account not found.",404);await env.DB.prepare("UPDATE accounts SET nickname=? WHERE id=?").bind(nickname,id).run();await writeAuditLog(env,s.user.id,s.user.email,"admin","ADMIN_EDIT_NICKNAME","account",String(id),`Renamed account from "${old.nickname}" to "${nickname}"`);const a=await first<any>(env.DB,"SELECT * FROM accounts WHERE id=?",[id]);return Response.json({account:format(a)});}
export async function onRequestPost({request,env,params}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;
 const f=roleError(s.user,"admin");if(f)return f;
 const id=Number(params.id);if(!Number.isSafeInteger(id)||id<=0)return errorJson("Account not found.",404);
 let b:any;try{b=await request.json()}catch{return errorJson("Invalid JSON request body.",400)}
 const type=b?.adjustmentType==="debit"?"debit":"credit";
 const raw=Number(b?.amount),amount=Number.isFinite(raw)&&raw>0?Math.round(raw*100)/100:null;
 const reason=typeof b?.reason==="string"?b.reason.trim():"";
 if(!amount||amount>500000)return errorJson("Adjustment amount must be between $0.01 and $500,000.00.",400);
 if(reason.length<3||reason.length>160)return errorJson("Please provide an administrative adjustment reason (3-160 characters).",400);
 const account=await first<any>(env.DB,"SELECT * FROM accounts WHERE id=?",[id]);
 if(!account)return errorJson("Account not found.",404);
 const now=new Date().toISOString(),ref=generateRefCode("ADM");
 const isCreditCard=account.account_type==="Credit Card";
 const update=isCreditCard
  ? env.DB.prepare(`UPDATE accounts
      SET current_balance=CASE WHEN ?='credit' THEN MAX(0,ROUND(current_balance-?,2)) ELSE ROUND(current_balance+?,2) END,
          available_balance=MAX(0,ROUND(COALESCE(credit_limit,15000)-
            CASE WHEN ?='credit' THEN MAX(0,ROUND(current_balance-?,2)) ELSE ROUND(current_balance+?,2) END,2))
      WHERE id=? AND changes()=1`)
      .bind(type,amount,amount,type,amount,amount,id)
  : env.DB.prepare(`UPDATE accounts
      SET available_balance=CASE WHEN ?='credit' THEN ROUND(available_balance+?,2) ELSE ROUND(available_balance-?,2) END,
          current_balance=CASE WHEN ?='credit' THEN ROUND(current_balance+?,2) ELSE ROUND(current_balance-?,2) END
      WHERE id=? AND (?='credit' OR available_balance>=?)`)
      .bind(type,amount,amount,type,amount,amount,id,type,amount);
 const results=await batch(env.DB,[
  update,
  env.DB.prepare(`INSERT INTO transactions
    (account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
    SELECT id,user_id,'Admin Adjustment','Adjustment',?,?,?,?,'Completed',
      CASE WHEN account_type='Credit Card' THEN current_balance ELSE available_balance END,?,1,?
    FROM accounts WHERE id=? AND changes()=1`)
    .bind(`Administrative ${type==="credit"?"Credit":"Debit"}`,`Admin Note: ${reason}`,amount,type,ref,now,id),
  env.DB.prepare(`INSERT INTO notifications(user_id,category,title,message,is_read,created_at)
    SELECT user_id,'Account','Simulated Balance Adjusted by Admin',?,0,?
    FROM accounts WHERE id=? AND changes()=1`)
    .bind(`An administrator applied a simulated ${type} of $${amount.toFixed(2)} on ${account.nickname}: ${reason}`,now,id),
 ]);
 if(Number(results[0]?.meta?.changes??0)!==1)return errorJson("Unable to adjust account balance. Verify the available balance and try again.",400);
 await writeAuditLog(env,s.user.id,s.user.email,"admin","ADMIN_BALANCE_ADJUST","account",String(id),`Applied simulated ${type} of $${amount.toFixed(2)} to ${account.nickname}. Reason: ${reason}`);
 const updated=await first<any>(env.DB,"SELECT * FROM accounts WHERE id=?",[id]);
 return Response.json({account:format(updated)});
}
