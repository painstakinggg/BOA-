import { all, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";
interface Context{request:Request;env:Env;}
interface StatementRow{id:number;user_id:number;account_id:number;account_nickname:string;masked_number:string;period_label:string;statement_date:string;opening_balance:number;closing_balance:number;total_credits:number;total_debits:number;}
export async function onRequestGet({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const rows=await all<StatementRow>(env.DB,`SELECT st.*,a.nickname AS account_nickname,a.masked_number FROM statements st JOIN accounts a ON st.account_id=a.id WHERE st.user_id=? ORDER BY st.statement_date DESC,st.id DESC`,[s.user.id]);
 return Response.json({statements:rows.map(x=>({id:x.id,userId:x.user_id,accountId:x.account_id,accountNickname:x.account_nickname,maskedNumber:x.masked_number,periodLabel:x.period_label,statementDate:x.statement_date,openingBalance:Number(x.opening_balance),closingBalance:Number(x.closing_balance),totalCredits:Number(x.total_credits),totalDebits:Number(x.total_debits)}))},{headers:{"Cache-Control":"no-store"}});
}
