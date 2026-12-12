import { all, json, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";
interface Context { request: Request; env: Env; }
interface NotificationRow { id:number; user_id:number; category:string; title:string; message:string; is_read:number; created_at:string; }
function formatNotification(n:NotificationRow) {
  return {id:n.id,userId:n.user_id,category:n.category,title:n.title,message:n.message,isRead:Boolean(n.is_read),createdAt:n.created_at};
}
export async function onRequestGet({request,env}:Context):Promise<Response> {
  const session=await requireSession(request,env);
  if(session.response)return session.response;
  const forbidden=roleError(session.user,"customer"); if(forbidden)return forbidden;
  const rows=await all<NotificationRow>(env.DB,"SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC,id DESC",[session.user.id]);
  return json({notifications:rows.map(formatNotification)});
}
