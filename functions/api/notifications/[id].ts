import { errorJson, json, run, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";
interface Context { request: Request; env: Env; params: { id: string }; }
export async function onRequestPost({request,env,params}:Context):Promise<Response> {
  const session=await requireSession(request,env);
  if(session.response)return session.response;
  const forbidden=roleError(session.user,"customer"); if(forbidden)return forbidden;
  const id=Number(params.id);
  if(!Number.isSafeInteger(id)||id<=0)return errorJson("Notification not found.",404);
  await run(env.DB,"UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?",[id,session.user.id]);
  return json({ok:true});
}
export async function onRequestDelete({request,env,params}:Context):Promise<Response> {
  const session=await requireSession(request,env);
  if(session.response)return session.response;
  const forbidden=roleError(session.user,"customer"); if(forbidden)return forbidden;
  const id=Number(params.id);
  if(!Number.isSafeInteger(id)||id<=0)return errorJson("Notification not found.",404);
  await run(env.DB,"DELETE FROM notifications WHERE id=? AND user_id=?",[id,session.user.id]);
  return json({ok:true});
}
