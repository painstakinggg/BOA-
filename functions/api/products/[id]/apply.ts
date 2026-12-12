import { errorJson, first, json, readJson, run, type Env } from "../../../_shared/d1";
import { requireSession, roleError } from "../../../_shared/auth";
import { generateRefCode } from "../../../_shared/crypto";
interface Context {request:Request;env:Env;params:{id:string};}
interface ProductRow {id:number;category:string;name:string;}
export async function onRequestPost({request,env,params}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const productId=Number(params.id),body=await readJson<{nickname?:unknown;initialDeposit?:unknown}>(request);
 const nickname=typeof body.nickname==="string"?body.nickname.trim():"",initialDeposit=Number(body.initialDeposit??0);
 const product=await first<ProductRow>(env.DB,"SELECT * FROM products WHERE id=?",[productId]);
 if(!product)return errorJson("Product not found.",404);
 if(!Number.isFinite(initialDeposit)||initialDeposit<0||initialDeposit>100000)return errorJson("Initial deposit amount must be between $0 and $100,000.",400);
 const now=new Date().toISOString(),ref=generateRefCode("APP");
 await run(env.DB,`INSERT INTO applications(user_id,product_id,product_name,account_type,nickname,initial_deposit,status,reference_code,created_at) VALUES(?,?,?,?,?,?,'Submitted (Simulated)',?,?)`,[s.user.id,product.id,product.name,product.category,nickname||product.name,initialDeposit,ref,now]);
 await run(env.DB,"INSERT INTO notifications(user_id,category,title,message,is_read,created_at) VALUES(?,'Account','Product Application Received (Simulated)',?,0,?)",[s.user.id,`Your simulated application for ${product.name} was submitted (${ref}).`,now]);
 return json({referenceCode:ref,productName:product.name},201);
}
