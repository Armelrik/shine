import Stripe from "stripe";
import { database } from "@/lib/server";
export async function POST(req:Request){
 if(!process.env.STRIPE_SECRET_KEY||!process.env.STRIPE_WEBHOOK_SECRET)return new Response("Non configuré",{status:503});
 const stripe=new Stripe(process.env.STRIPE_SECRET_KEY);let event:Stripe.Event;
 try{event=stripe.webhooks.constructEvent(await req.text(),req.headers.get("stripe-signature")||"",process.env.STRIPE_WEBHOOK_SECRET);}catch{return new Response("Signature invalide",{status:400});}
 if(event.type==="checkout.session.completed"||event.type==="checkout.session.async_payment_succeeded"){
 const session=event.data.object as Stripe.Checkout.Session;
 if(session.payment_status==="paid"&&session.currency==="xof"&&session.metadata?.order_id){const db=database();await db`SELECT confirm_order(${session.metadata.order_id}::uuid,${session.amount_total},'stripe')`;}
 }
 return Response.json({received:true});
}
