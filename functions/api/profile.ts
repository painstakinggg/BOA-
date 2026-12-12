import { errorJson, first, run, type Env } from "../_shared/d1";
import { formatUserRow, requireSession, roleError } from "../_shared/auth";
interface Context{request:Request;env:Env;}
interface UserRow extends Record<string,unknown>{id:number;}
export async function onRequestPut({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 let b:any;try{b=await request.json();}catch{return errorJson("Invalid JSON request body.",400);}
 const fields=["fullName","greetingName","phone","addressLine","city","state","postalCode"] as const;
 const v=Object.fromEntries(fields.map(k=>[k,typeof b?.[k]==="string"?b[k].trim():""])) as Record<typeof fields[number],string>;
 if(v.fullName.length<2||v.greetingName.length<1||fields.slice(2).some(k=>!v[k]))return errorJson("All profile and contact fields are required.",400);
 await run(env.DB,`UPDATE users SET full_name=?,greeting_name=?,phone=?,address_line=?,city=?,state=?,postal_code=?,updated_at=? WHERE id=?`,[v.fullName,v.greetingName,v.phone,v.addressLine,v.city,v.state,v.postalCode,new Date().toISOString(),s.user.id]);
 const row=await first<UserRow>(env.DB,"SELECT u.*,r.name AS role_name FROM users u JOIN roles r ON u.role_id=r.id WHERE u.id=?",[s.user.id]);
 if(!row)return errorJson("Profile not found.",404);
 return Response.json({user:formatUserRow(row)},{headers:{"Cache-Control":"no-store"}});
}
