import { all, json, type Env } from "../_shared/d1";
interface Context {request:Request;env:Env;}
interface ProductRow {id:number;category:string;name:string;tagline:string;description:string;benefits_json:string;features_json:string;eligibility:string;rate_label:string;annual_fee:string;cart_price:number;is_featured:number;}
function formatProduct(p:ProductRow){return {id:p.id,category:p.category,name:p.name,tagline:p.tagline,description:p.description,benefits:JSON.parse(p.benefits_json),features:JSON.parse(p.features_json),eligibility:p.eligibility,rateLabel:p.rate_label,annualFee:p.annual_fee,cartPrice:Number(p.cart_price),isFeatured:Boolean(p.is_featured)};}
export async function onRequestGet({env}:Context):Promise<Response>{
 const rows=await all<ProductRow>(env.DB,"SELECT * FROM products ORDER BY id ASC");
 return json({products:rows.map(formatProduct)});
}
