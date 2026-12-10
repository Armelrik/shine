import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { database } from "@/lib/server";

const allowed = new Set(["ready_for_pickup", "shipped", "completed"]);

export async function PATCH(request: Request) {
  const access = await requireAdmin(request);
  if (access.error) return access.error;
  const input = await request.json().catch(() => null);
  if (!input || typeof input.orderId !== "string" || !/^[0-9a-f-]{36}$/i.test(input.orderId) || !allowed.has(input.status)) {
    return NextResponse.json({ error: "Mise à jour de commande invalide." }, { status: 400 });
  }
  try {
    const [row] = await database()`SELECT advance_order_fulfillment(${input.orderId}::uuid,${input.status},${access.user.id}::text) AS status`;
    return NextResponse.json({ fulfillment_status: row.status });
  } catch {
    return NextResponse.json({ error: "Cette étape n’est pas disponible pour la commande." }, { status: 409 });
  }
}
