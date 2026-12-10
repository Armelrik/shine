"use client";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { ArrowLeft, ArrowRight, PackageCheck } from "lucide-react";
import { money } from "@/lib/products";

type TrackedOrder = { id: string; status: string; fulfillment_status: string; delivery: string; total: number; created_at: string; items: {name:string;price:number}[]; points: number };
const labels: Record<string,string> = { pending:"Paiement en attente de confirmation", paid:"Paiement confirmé", refunded:"Remboursée", cancelled:"Annulée", preparing:"Préparation de votre commande", ready_for_pickup:"Prête au showroom", shipped:"Expédiée", completed:"Remise effectuée", unfulfilled:"En attente de préparation" };

export default function PaymentTracker({initialReference,initialError}:{initialReference:string;initialError:string}) {
  const [reference,setReference]=useState(initialReference);
  const [email,setEmail]=useState("");
  const [order,setOrder]=useState<TrackedOrder|null>(null);
  const [error,setError]=useState(initialError);
  const [busy,setBusy]=useState(false);
  async function track(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError("");setOrder(null);try{const response=await fetch("/api/orders/track",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reference,email})});const result=await response.json();if(!response.ok)throw new Error(result.error);setOrder(result.order);}catch(cause){setError(cause instanceof Error?cause.message:"Le suivi est indisponible.");}finally{setBusy(false);}}
  return <main className="section" style={{minHeight:"100vh",maxWidth:760,margin:"auto",paddingTop:90}}><Link className="text-link" href="/"><ArrowLeft size={16}/> Retour à la boutique</Link><div className="eyebrow" style={{marginTop:54}}>SHINE BOUTIQUE · SUIVI</div><h1 style={{whiteSpace:"normal",fontSize:58}}>Votre commande,<br/><em>en quelques nouvelles.</em></h1><p style={{lineHeight:1.9}}>Le retour depuis le paiement ne confirme pas à lui seul la transaction. Entrez la référence et l’e-mail utilisés lors de la commande pour vérifier son statut.</p><form className="checkout-form" onSubmit={track} style={{maxWidth:480}}><label>Référence de commande<input required value={reference} onChange={e=>setReference(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" autoComplete="off"/></label><label>Adresse e-mail<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/></label><button className="button dark" disabled={busy}>{busy?"Vérification…":"Suivre ma commande"}<ArrowRight size={17}/></button></form>{error&&<p className="notice" role="status" style={{marginTop:18}}>{error}</p>}{order&&<section aria-live="polite" className="admin-orders" style={{marginTop:28}}><div className="eyebrow"><PackageCheck size={16}/> COMMANDE SHINE</div><h2 style={{fontSize:36,marginTop:12}}>{labels[order.status]||order.status}</h2><p>Réf. {order.id} · {new Date(order.created_at).toLocaleDateString("fr-FR")}</p><p><strong>{labels[order.fulfillment_status]||order.fulfillment_status}</strong> · {order.delivery==="pickup"?"Retrait showroom":"Livraison"}</p>{order.items.map((item,index)=><p key={`${item.name}-${index}`}>{item.name} · {money(item.price)}</p>)}<p><strong>Total : {money(order.total)}</strong></p>{order.status==="paid"&&<p>Merci pour votre achat : {order.points} point(s) Shine ont été crédités à votre commande.</p>}</section>}</main>;
}
