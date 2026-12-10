import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { database } from "@/lib/server";

export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if (access.error) return access.error;
  const orders = await database()`
    SELECT o.id,o.name,o.email,o.phone,o.address,o.delivery,o.provider,o.total,o.status,o.fulfillment_status,o.created_at,o.paid_at,
      COALESCE(json_agg(json_build_object('product_id',oi.product_id,'price',oi.price,'products',
        CASE WHEN p.id IS NULL THEN NULL ELSE json_build_object('name',p.name,'size',p.size) END))
        FILTER (WHERE oi.product_id IS NOT NULL),'[]'::json) AS order_items
    FROM orders o LEFT JOIN order_items oi ON oi.order_id=o.id LEFT JOIN products p ON p.id=oi.product_id
    GROUP BY o.id ORDER BY o.created_at DESC LIMIT 200`;
  return NextResponse.json({ orders });
}
