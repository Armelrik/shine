import PaymentTracker from "./payment-tracker";

export default async function Payment({ searchParams }: PageProps<"/paiement">) {
  const params = await searchParams;
  const reference = typeof params.reference === "string" ? params.reference : "";
  const initialError = params.etat === "annule"
    ? "Le paiement a été annulé. Votre commande reste en attente et aucun achat n’est confirmé."
    : "";
  return <PaymentTracker initialReference={reference} initialError={initialError} />;
}
