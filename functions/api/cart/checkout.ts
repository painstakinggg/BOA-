import { all, batch, errorJson, json, run, type Env } from "../../_shared/d1";
import { requireSession, roleError, writeAuditLog } from "../../_shared/auth";
import { generateRefCode } from "../../_shared/crypto";
interface Context {request:Request;env:Env;}
interface CartProduct {product_id:number;name:string;category:string;cart_price:number;quantity:number;}
export async function onRequestPost({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const items=await all<CartProduct>(env.DB,`SELECT ci.*,p.name,p.category,p.cart_price FROM cart_items ci JOIN products p ON ci.product_id=p.id WHERE ci.user_id=?`,[s.user.id]);
 if(items.length===0)return errorJson("Your demonstration application cart is empty.",400);
 const now=new Date().toISOString(),ref=generateRefCode("CART");
 const statements=items.map(item=>env.DB.prepare(`INSERT INTO applications(user_id,product_id,product_name,account_type,nickname,initial_deposit,status,reference_code,created_at) VALUES(?,?,?,?,?,?,'Submitted (Simulated)',?,?)`).bind(s.user.id,item.product_id,item.name,item.category,`${item.name} (x${item.quantity})`,Number(item.cart_price)*Number(item.quantity),ref,now));
 statements.push(env.DB.prepare("DELETE FROM cart_items WHERE user_id=?").bind(s.user.id));
 statements.push(env.DB.prepare("INSERT INTO notifications(user_id,category,title,message,is_read,created_at) VALUES(?,'Account','Product Applications Submitted (Simulated)',?,0,?)").bind(s.user.id,`Submitted ${items.length} simulated banking product application(s) under reference ${ref}.`,now));
 await batch(env.DB,statements);
 await writeAuditLog(env,s.user.id,s.user.email,"customer","CART_APPLICATION_SUBMIT","application",ref,`Submitted ${items.length} simulated product applications from cart`);
 return json({referenceCode:ref,count:items.length});
}
