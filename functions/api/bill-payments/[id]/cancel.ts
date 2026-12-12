import { errorJson, first, json, run, type Env } from "../../../_shared/d1";
import { requireSession, roleError } from "../../../_shared/auth";
interface Context {request:Request;env:Env;params:{id:string};}
interface PaymentRow {id:number;status:string;}
export async function onRequestPost({request,env,params}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const id=Number(params.id);if(!Number.isSafeInteger(id)||id<=0)return errorJson("Payment not found.",404);
 const row=await first<PaymentRow>(env.DB,"SELECT id,status FROM bill_payments WHERE id=? AND user_id=?",[id,s.user.id]);
 if(!row)return errorJson("Payment not found.",404);
 if(row.status!=="Scheduled")return errorJson("Only scheduled payments can be cancelled.",400);
 const result=await run(env.DB,"UPDATE bill_payments SET status='Cancelled' WHERE id=? AND user_id=? AND status='Scheduled'",[id,s.user.id]);
 if(Number(result.meta?.changes??0)===0)return errorJson("Only scheduled payments can be cancelled.",400);
 return json({ok:true});
}
