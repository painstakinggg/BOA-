import { errorJson, first, json, readJson, run, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";
interface Context { request: Request; env: Env; params: { id: string }; }
interface BillerRow {
  id:number; user_id:number; name:string; category:string; account_number_masked:string;
  default_amount:number; auto_pay_enabled:number; due_day:number; created_at:string;
}
function formatBiller(row:BillerRow) {
  return {id:row.id,userId:row.user_id,name:row.name,category:row.category,accountNumberMasked:row.account_number_masked,
    defaultAmount:Number(row.default_amount),autoPayEnabled:Boolean(row.auto_pay_enabled),dueDay:Number(row.due_day),createdAt:row.created_at};
}
export async function onRequestPut({request,env,params}:Context):Promise<Response> {
  const session=await requireSession(request,env);
  if(session.response)return session.response;
  const forbidden=roleError(session.user,"customer"); if(forbidden)return forbidden;
  const id=Number(params.id);
  if(!Number.isSafeInteger(id)||id<=0)return errorJson("Biller not found.",404);
  const body=await readJson<{name?:unknown;category?:unknown;defaultAmount?:unknown;dueDay?:unknown;autoPayEnabled?:unknown}>(request);
  const name=typeof body.name==="string"?body.name.trim():"";
  const category=typeof body.category==="string"?body.category.trim():"Utilities";
  const defaultAmount=Number(body.defaultAmount??0);
  const dueDay=Math.min(28,Math.max(1,Number(body.dueDay??15)||15));
  const autoPayEnabled=Boolean(body.autoPayEnabled);
  if(name.length<2||name.length>60)return errorJson("Biller name must be between 2 and 60 characters.",400);
  if(!Number.isFinite(defaultAmount)||defaultAmount<0)return errorJson("Default amount must be 0 or greater.",400);
  const updated=await run(env.DB,`UPDATE billers SET name=?,category=?,default_amount=?,auto_pay_enabled=?,due_day=?
    WHERE id=? AND user_id=?`,[name,category,Math.round(defaultAmount*100)/100,autoPayEnabled?1:0,dueDay,id,session.user.id]);
  if(Number(updated.meta?.changes??0)===0)return errorJson("Biller not found.",404);
  const row=await first<BillerRow>(env.DB,"SELECT * FROM billers WHERE id=? AND user_id=?",[id,session.user.id]);
  if(!row)return errorJson("Biller not found.",404);
  return json({biller:formatBiller(row)});
}
export async function onRequestDelete({request,env,params}:Context):Promise<Response> {
  const session=await requireSession(request,env);
  if(session.response)return session.response;
  const forbidden=roleError(session.user,"customer"); if(forbidden)return forbidden;
  const id=Number(params.id);
  if(!Number.isSafeInteger(id)||id<=0)return errorJson("Biller not found.",404);
  const result=await run(env.DB,"DELETE FROM billers WHERE id=? AND user_id=?",[id,session.user.id]);
  if(Number(result.meta?.changes??0)===0)return errorJson("Biller not found.",404);
  return json({ok:true});
}
