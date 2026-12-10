import { NextResponse } from "next/server";
import { database } from "@/lib/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const reference = typeof body.reference === "string" ? body.reference.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reference) || !/^\S+@\S+\.\S+$/.test(email) || email.length > 254) {
      return NextResponse.json({ error: "Saisissez une référence et une adresse e-mail valides." }, { status: 400 });
    }
    const sql = database();
    const [order] = await sql`
      SELECT o.id, o.status, o.fulfillment_status, o.delivery, o.total, o.created_at,
        COALESCE(jsonb_agg(jsonb_build_object('name', p.name, 'price', oi.price)) FILTER (WHERE p.id IS NOT NULL), '[]'::jsonb) AS items,
        COALESCE(l.points, 0)::int AS points
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.id
      LEFT JOIN products p ON p.id = oi.product_id
      LEFT JOIN loyalty_ledger l ON l.order_id = o.id
      WHERE o.id = ${reference}::uuid AND lower(o.email) = ${email}
      GROUP BY o.id, l.points
    `;
    if (!order) return NextResponse.json({ error: "Aucune commande ne correspond à ces informations." }, { status: 404 });
    return NextResponse.json({ order });
  } catch (error) {
    const failure = error && typeof error === "object" ? error as { name?: unknown; code?: unknown } : {};
    console.error("Order tracking query failed", {
      name: typeof failure.name === "string" ? failure.name : "UnknownError",
      code: typeof failure.code === "string" ? failure.code : undefined,
    });
    return NextResponse.json({ error: "Le suivi est momentanément indisponible." }, { status: 500 });
  }
}
