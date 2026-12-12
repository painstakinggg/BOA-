import { all, errorJson, first, json, readJson, run, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";
interface Context {request:Request;env:Env;}
interface CartRow {id:number;user_id:number;product_id:number;quantity:number;category:string;name:string;tagline:string;description:string;benefits_json:string;features_json:string;eligibility:string;rate_label:string;annual_fee:string;cart_price:number;is_featured:number;}
function formatItem(r:CartRow){return {id:r.id,userId:r.user_id,productId:r.product_id,quantity:r.quantity,product:{id:r.product_id,category:r.category,name:r.name,tagline:r.tagline,description:r.description,benefits:JSON.parse(r.benefits_json),features:JSON.parse(r.features_json),eligibility:r.eligibility,rateLabel:r.rate_label,annualFee:r.annual_fee,cartPrice:Number(r.cart_price),isFeatured:Boolean(r.is_featured)}};}
export async function onRequestGet({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const rows=await all<CartRow>(env.DB,`SELECT ci.id,ci.user_id,ci.product_id,ci.quantity,p.* FROM cart_items ci JOIN products p ON ci.product_id=p.id WHERE ci.user_id=? ORDER BY ci.id ASC`,[s.user.id]);
 return json({items:rows.map(formatItem)});
}
export async function onRequestPost({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const body=await readJson<{productId?:unknown}>(request),productId=Number(body.productId);
 const product=await first<{id:number}>(env.DB,"SELECT id FROM products WHERE id=?",[productId]);
 if(!product)return errorJson("Product not found.",404);
 const existing=await first<{id:number}>(env.DB,"SELECT id FROM cart_items WHERE user_id=? AND product_id=?",[s.user.id,productId]);
 if(existing)await run(env.DB,"UPDATE cart_items SET quantity=quantity+1 WHERE id=? AND user_id=?",[existing.id,s.user.id]);
 else await run(env.DB,"INSERT INTO cart_items(user_id,product_id,quantity,created_at) VALUES(?,?,1,?)",[s.user.id,productId,new Date().toISOString()]);
 return json({ok:true},201);
}
