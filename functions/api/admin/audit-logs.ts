import { all, first, errorJson, type Env } from "../../_shared/d1";
import { formatUserRow, requireSession, roleError, writeAuditLog } from "../../_shared/auth";
interface Context{request:Request;env:Env;params:Record<string,string>;}
export async function onRequestGet({request,env}:Context):Promise<Response>{const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"admin");if(f)return f;const rows=await all<any>(env.DB,"SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150");return Response.json({logs:rows.map(l=>({id:l.id,actorUserId:l.actor_user_id,actorEmail:l.actor_email,actorRole:l.actor_role,action:l.action,targetType:l.target_type,targetId:l.target_id,details:l.details,createdAt:l.created_at}))});}
