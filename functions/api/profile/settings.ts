import { errorJson, first, run, type Env } from "../../_shared/d1";
import { formatUserRow, requireSession, roleError } from "../../_shared/auth";
interface Context{request:Request;env:Env;}
interface UserRow extends Record<string,unknown>{id:number;}
const keys=["twoFactorEnabled","paperlessStatements","loginAlerts","notifyTransfers","notifyBillPay","notifyDeposits","notifySecurity"] as const;
const columns=["two_factor_enabled","paperless_statements","login_alerts","notify_transfers","notify_bill_pay","notify_deposits","notify_security"];
export async function onRequestPut({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 let b:any;try{b=await request.json();}catch{return errorJson("Invalid JSON request body.",400);}
 const current=await first<Record<string,unknown>>(env.DB,"SELECT * FROM users WHERE id=?",[s.user.id]);if(!current)return errorJson("User not found.",404);
 const vals=keys.map((k,i)=>b?.[k]===undefined?Number(current[columns[i]]):b[k]?1:0);
 await run(env.DB,`UPDATE users SET ${columns.map(c=>c+"=?").join(",")},updated_at=? WHERE id=?`,[...vals,new Date().toISOString(),s.user.id]);
 const row=await first<UserRow>(env.DB,"SELECT u.*,r.name AS role_name FROM users u JOIN roles r ON u.role_id=r.id WHERE u.id=?",[s.user.id]);
 if(!row)return errorJson("User not found.",404);
 return Response.json({user:formatUserRow(row)},{headers:{"Cache-Control":"no-store"}});
}
