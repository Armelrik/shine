import { NextResponse } from "next/server";
import Stripe from "stripe";
import { database, ligdiHeaders } from "@/lib/server";
export async function POST(req:Request){
 if(process.env.PAYMENTS_ENABLED!=="true")return NextResponse.json({error:"La boutique est en préparation. Les paiements seront disponibles à l’ouverture, après connexion de Stripe et LigdiCash."},{status:503});
 try{
 const body=await req.json();const {ids,email,name,phone,address,delivery,provider}=body;
 if(!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some(id=>typeof id!=="string")||new Set(ids).size!==ids.length||typeof email!=="string"||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||typeof name!=="string"||name.length<2||name.length>150||typeof phone!=="string"||phone.length>30||!['pickup','delivery'].includes(delivery)||!['stripe','ligdicash'].includes(provider)||(delivery==='delivery'&&(typeof address!=='string'||address.length<4||address.length>500)))return NextResponse.json({error:"Vérifiez vos coordonnées et votre panier."},{status:400});
 if(provider==='stripe'&&!process.env.STRIPE_SECRET_KEY||provider==='ligdicash'&&(!process.env.LIGDICASH_API_KEY||!process.env.LIGDICASH_API_TOKEN))return NextResponse.json({error:"Ce moyen de paiement n’est pas encore disponible."},{status:503});
 const base=process.env.APP_URL!;if(!base?.startsWith("https://"))return NextResponse.json({error:"Le paiement nécessite une adresse publique HTTPS configurée."},{status:503});
 const db=database();const [order]=await db`SELECT reserve_order(${ids}::text[],${email},${name},${phone},${address||""},${delivery},${provider}) AS order`;
 if(!order?.order) return NextResponse.json({error:"Une pièce n’est plus disponible. Actualisez votre panier."},{status:409});
 const reserved=order.order as {id:string;total:number;items:{name:string;price:number}[]};
 const lines=reserved.items;const shipping=delivery==='delivery'?1500:0;
 if(provider==='stripe'){
 const stripe=new Stripe(process.env.STRIPE_SECRET_KEY!);
 const session=await stripe.checkout.sessions.create({mode:"payment",customer_email:email,client_reference_id:reserved.id,metadata:{order_id:reserved.id},line_items:[...lines.map(p=>({price_data:{currency:"xof",product_data:{name:p.name},unit_amount:p.price},quantity:1})),...(shipping?[{price_data:{currency:"xof",product_data:{name:"Livraison à Ouagadougou"},unit_amount:shipping},quantity:1}]:[])],success_url:`${base}/paiement?etat=retour&reference=${reserved.id}`,cancel_url:`${base}/paiement?etat=annule&reference=${reserved.id}`},{idempotencyKey:reserved.id});
 await db`UPDATE orders SET payment_token=${session.id} WHERE id=${reserved.id}::uuid`;
 return NextResponse.json({url:session.url});
 }
 const response=await fetch("https://app.ligdicash.com/pay/v01/redirect/checkout-invoice/create",{method:"POST",headers:ligdiHeaders(),signal:AbortSignal.timeout(20000),body:JSON.stringify({commande:{invoice:{items:[...lines.map(p=>({name:p.name,price:p.price,quantity:1})),...(shipping?[{name:"Livraison",price:shipping,quantity:1}]:[])],total_amount:reserved.total,devise:"XOF",description:`Shine ${reserved.id}`,customer:"",customer_firstname:name,customer_lastname:"",customer_email:email},store:{name:"Shine Boutique",website_url:base},actions:{return_url:`${base}/paiement?etat=retour&reference=${reserved.id}`,cancel_url:`${base}/paiement?etat=annule&reference=${reserved.id}`,callback_url:`${base}/api/webhooks/ligdicash`},custom_data:{transaction_id:reserved.id}}})});
 const result=await response.json();if(!response.ok||result.response_code!=="00"||!result.token||!result.response_text?.startsWith("https://"))throw Error("LigdiCash indisponible");
 await db`UPDATE orders SET payment_token=${result.token} WHERE id=${reserved.id}::uuid`;
 return NextResponse.json({url:result.response_text});
 }catch{return NextResponse.json({error:"Le paiement n’a pas pu être initialisé. Merci de réessayer plus tard."},{status:500});}
}
