import { errorJson, json, readJson, run, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";
interface Context {request:Request;env:Env;params:{id:string};}
export async function onRequestPut({request,env,params}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const id=Number(params.id),body=await readJson<{quantity?:unknown}>(request),quantity=Math.floor(Number(body.quantity));
 if(!Number.isSafeInteger(id)||id<=0)return errorJson("Cart item not found.",404);
 if(!Number.isFinite(quantity)||quantity<1||quantity>10)return errorJson("Quantity must be between 1 and 10.",400);
 await run(env.DB,"UPDATE cart_items SET quantity=? WHERE id=? AND user_id=?",[quantity,id,s.user.id]);
 return json({ok:true});
}
export async function onRequestDelete({request,env,params}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const id=Number(params.id);if(!Number.isSafeInteger(id)||id<=0)return errorJson("Cart item not found.",404);
 await run(env.DB,"DELETE FROM cart_items WHERE id=? AND user_id=?",[id,s.user.id]);
 return json({ok:true});
}
