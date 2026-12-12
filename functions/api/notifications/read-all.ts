import { json, run, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";
interface Context { request: Request; env: Env; }
export async function onRequestPost({request,env}:Context):Promise<Response> {
  const session=await requireSession(request,env);
  if(session.response)return session.response;
  const forbidden=roleError(session.user,"customer"); if(forbidden)return forbidden;
  await run(env.DB,"UPDATE notifications SET is_read=1 WHERE user_id=?",[session.user.id]);
  return json({ok:true});
}
