import { database,ligdiHeaders } from "@/lib/server";
export async function POST(req:Request){
 if(!process.env.LIGDICASH_API_KEY||!process.env.LIGDICASH_API_TOKEN)return new Response("Non configuré",{status:503});
 try{
 const payload=await req.json();const id=Array.isArray(payload.custom_data)?payload.custom_data.find((x:{keyof_customdata:string})=>x.keyof_customdata==='transaction_id')?.valueof_customdata:payload.custom_data?.transaction_id;
 if(typeof id!=="string"||!/^[0-9a-f-]{36}$/i.test(id))return new Response("Référence invalide",{status:400});
 const db=database();const [order]=await db`SELECT id,payment_token,total,provider FROM orders WHERE id=${id}::uuid LIMIT 1`;if(!order?.payment_token||order.provider!=="ligdicash")return new Response("En attente",{status:409});
 const response=await fetch(`https://app.ligdicash.com/pay/v01/redirect/checkout-invoice/confirm/?invoiceToken=${encodeURIComponent(order.payment_token)}`,{headers:ligdiHeaders(),cache:"no-store",signal:AbortSignal.timeout(20000)});const result=await response.json();
 if(!response.ok)throw Error();
 if(result.response_code==="00"&&result.status==="completed"){await db`SELECT confirm_order(${id}::uuid,${Number(result.amount)},'ligdicash')`;}
 return Response.json({received:true});
 }catch{return new Response("Vérification impossible",{status:500});}
}
