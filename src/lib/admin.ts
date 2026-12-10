import { NextResponse } from "next/server";
import { database } from "@/lib/server";
import { getAuth } from "@/lib/auth/server";

export async function requireAdmin(request: Request) {
  void request;
  if (!process.env.NEON_AUTH_BASE_URL || !process.env.NEON_AUTH_COOKIE_SECRET || !process.env.DATABASE_URL) return { error: NextResponse.json({ error: "La connexion Neon nÃ¢â‚¬â„¢est pas encore configurÃƒÂ©e." }, { status: 503 }) };
  const { data: session, error: authError } = await getAuth().getSession();
  const user = session?.user;
  if (authError || !user) return { error: NextResponse.json({ error: "Connexion requise." }, { status: 401 }) };
  if (!user.id) return { error: NextResponse.json({ error: "Session invalide." }, { status: 401 }) };

  const sql = database();
  let rows: Record<string, unknown>[];
  try { rows = await sql`SELECT user_id FROM admin_users WHERE user_id = ${user.id} LIMIT 1`; }
  catch { return { error: NextResponse.json({ error: "La base Neon nÃ¢â‚¬â„¢est pas encore initialisÃƒÂ©e." }, { status: 503 }) }; }
  if (!rows.length) return { error: NextResponse.json({ error: "AccÃƒÂ¨s administrateur non autorisÃƒÂ©." }, { status: 403 }) };
  return { user };
}

export function validProduct(value: unknown): value is { name: string; category: string; size: string; price: number; condition: string; image: string; status?: string } {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  return typeof p.name === "string" && p.name.trim().length >= 2 && p.name.length <= 120
    && typeof p.category === "string" && ["Vestes", "Robes", "Hauts", "Accessoires", "Chaussures", "Pantalons"].includes(p.category)
    && typeof p.size === "string" && p.size.trim().length > 0 && p.size.length <= 20
    && Number.isSafeInteger(p.price) && Number(p.price) > 0 && Number(p.price) <= 100_000_000
    && typeof p.condition === "string" && p.condition.trim().length > 0 && p.condition.length <= 60
    && typeof p.image === "string" && p.image.length <= 1000 && (/^https:\/\//.test(p.image) || /^photo-[a-zA-Z0-9-]+$/.test(p.image))
    && (p.status === undefined || p.status === "available" || p.status === "sold" || p.status === "reserved");
}
