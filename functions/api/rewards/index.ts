import { all, batch, errorJson, type Env } from "../../_shared/d1";
import { requireSession, roleError, writeAuditLog } from "../../_shared/auth";
import { generateRefCode } from "../../_shared/crypto";
interface Context{request:Request;env:Env;}
interface RewardRow{id:number;user_id:number;points_balance:number;tier:string;next_tier:string;points_to_next_tier:number;}
interface EventRow{id:number;user_id:number;title:string;points_delta:number;event_type:string;occurred_at:string;}
interface AccountRow{id:number;nickname:string;account_type:string;available_balance:number;current_balance:number;credit_limit:number|null;}
export async function onRequestGet({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 const r=await env.DB.prepare("SELECT * FROM rewards WHERE user_id=?").bind(s.user.id).first<RewardRow>();
 const events=await all<EventRow>(env.DB,"SELECT * FROM reward_events WHERE user_id=? ORDER BY occurred_at DESC,id DESC",[s.user.id]);
 const points=r?Number(r.points_balance):0;
 return Response.json({rewards:{pointsBalance:points,cashValue:Math.round(points)/100,tier:r?.tier||"Preferred Rewards Platinum",nextTier:r?.next_tier||"Preferred Rewards Diamond",pointsToNextTier:r?Number(r.points_to_next_tier):10000,benefits:["50%–75% Preferred Rewards points booster on Meridian Visa purchases","+20% interest rate booster on Advantage High-Yield Savings","$0 monthly maintenance fees on eligible checking & savings accounts","Waived fees on simulated outgoing domestic wires and cashier checks","Priority 24/7 digital support desk access"],history:events.map(e=>({id:e.id,userId:e.user_id,title:e.title,pointsDelta:Number(e.points_delta),eventType:e.event_type,occurredAt:e.occurred_at}))}},{headers:{"Cache-Control":"no-store"}});
}
export async function onRequestPost({request,env}:Context):Promise<Response>{
 const s=await requireSession(request,env);if(s.response)return s.response;const f=roleError(s.user,"customer");if(f)return f;
 let b:any;try{b=await request.json();}catch{return errorJson("Invalid JSON request body.",400);}
 const points=Math.floor(Number(b?.points)),accountId=Number(b?.accountId);
 if(!Number.isFinite(points)||points<1000)return errorJson("Minimum simulated redemption is 1,000 points ($10.00).",400);
 const reward=await env.DB.prepare("SELECT * FROM rewards WHERE user_id=?").bind(s.user.id).first<RewardRow>();
 if(!reward||Number(reward.points_balance)<points)return errorJson("Insufficient Preferred Rewards points balance.",400);
 const acc=await env.DB.prepare("SELECT * FROM accounts WHERE id=? AND user_id=?").bind(accountId,s.user.id).first<AccountRow>();
 if(!acc)return errorJson("Target account not found.",400);
 const cash=Math.round(points)/100,now=new Date().toISOString(),ref=generateRefCode("RWD");
 let avail=Number(acc.available_balance),curr=Number(acc.current_balance);
 if(acc.account_type==="Credit Card"){curr=Math.max(0,Math.round((curr-cash)*100)/100);const limit=Number(acc.credit_limit||15000);avail=Math.min(limit,Math.round((limit-curr)*100)/100);}
 else{avail=Math.round((avail+cash)*100)/100;curr=Math.round((curr+cash)*100)/100;}
 const statements=[
  env.DB.prepare("UPDATE rewards SET points_balance=points_balance-? WHERE user_id=? AND points_balance>=?").bind(points,s.user.id,points),
  env.DB.prepare("INSERT INTO reward_events(user_id,title,points_delta,event_type,occurred_at) SELECT ?,?,?, 'Redeemed',? WHERE changes()=1").bind(s.user.id,`Cash Redemption to ${acc.nickname}`,-points,now),
  env.DB.prepare("UPDATE accounts SET available_balance=?,current_balance=? WHERE id=? AND user_id=? AND changes()=1").bind(avail,curr,acc.id,s.user.id),
  env.DB.prepare(`INSERT INTO transactions(account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
  SELECT ?,?,'Rewards Redemption','Income','Preferred Rewards Statement Credit','Simulated rewards point redemption',?,'credit','Completed',?,?,1,? WHERE changes()=1`).bind(acc.id,s.user.id,cash,acc.account_type==="Credit Card"?curr:avail,ref,now)
 ];
 const result=await batch(env.DB,statements);
 if(Number(result[0]?.meta?.changes??0)===0)return errorJson("Insufficient Preferred Rewards points balance.",400);
 await writeAuditLog(env,s.user.id,s.user.email,"customer","REWARDS_REDEEM","account",String(acc.id),`Redeemed ${points} simulated points for $${cash.toFixed(2)}`);
 return Response.json({redeemedPoints:points,cashValue:cash,referenceCode:ref},{headers:{"Cache-Control":"no-store"}});
}
