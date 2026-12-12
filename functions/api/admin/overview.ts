import { all, first, errorJson, type Env } from "../../_shared/d1";
import { formatUserRow, requireSession, roleError, writeAuditLog } from "../../_shared/auth";
interface Context{request:Request;env:Env;params:Record<string,string>;}
export async function onRequestGet({request,env}:Context):Promise<Response>{const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"admin");if(f)return f;
const queries=["SELECT COUNT(*) count FROM users u JOIN roles r ON u.role_id=r.id WHERE r.name='customer'","SELECT COUNT(*) count FROM accounts","SELECT COALESCE(SUM(available_balance),0) total FROM accounts WHERE account_type IN ('Checking','Savings')","SELECT COUNT(*) count FROM transactions","SELECT COUNT(*) count FROM transfers","SELECT COUNT(*) count FROM bill_payments","SELECT COUNT(*) count FROM check_deposits","SELECT COUNT(*) count FROM audit_logs"];
const values=await Promise.all(queries.map(q=>first<Record<string,number>>(env.DB,q)));
const n=(i:number,k:string)=>Number(values[i]?.[k]??0);
return Response.json({stats:{customerCount:n(0,"count"),accountCount:n(1,"count"),totalSimulatedDeposits:Math.round(n(2,"total")*100)/100,txCount:n(3,"count"),transferCount:n(4,"count"),paymentCount:n(5,"count"),depositCount:n(6,"count"),auditCount:n(7,"count")}});}
