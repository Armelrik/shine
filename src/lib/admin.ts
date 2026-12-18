import { NextResponse } from "next/server";
import { database } from "@/lib/server";
import { getAuth } from "@/lib/auth/server";

export async function requireAdmin(request: Request) {
  void request;
  if (
    !process.env.NEON_AUTH_BASE_URL ||
    !process.env.NEON_AUTH_COOKIE_SECRET ||
    !process.env.DATABASE_URL
  ) {
    return {
      error: NextResponse.json(
        { error: "La connexion Neon n’est pas encore configurée." },
        { status: 503 },
      ),
    };
  }

  const { data: session, error: authError } = await getAuth().getSession();
  const user = session?.user;
  if (authError || !user) {
    return { error: NextResponse.json({ error: "Connexion requise." }, { status: 401 }) };
  }
  if (!user.id) {
    return { error: NextResponse.json({ error: "Session invalide." }, { status: 401 }) };
  }

  const sql = database();
  let rows: Record<string, unknown>[];
  try {
    rows = await sql`SELECT user_id FROM admin_users WHERE user_id = ${user.id} LIMIT 1`;
  } catch {
    return {
      error: NextResponse.json(
        { error: "La base Neon n’est pas encore initialisée." },
        { status: 503 },
      ),
    };
  }
  if (!rows.length) {
    return {
      error: NextResponse.json({ error: "Accès administrateur non autorisé." }, { status: 403 }),
    };
  }
  return { user };
}

export function validProduct(
  value: unknown,
): value is {
  name: string;
  category: string;
  size: string;
  description?: string;
  brand?: string;
  color?: string;
  price: number;
  condition: string;
  image: string;
  status?: string;
} {
  if (!value || typeof value !== "object") return false;
  const product = value as Record<string, unknown>;
  return (
    typeof product.name === "string" && product.name.trim().length >= 2 && product.name.length <= 120 &&
    typeof product.category === "string" &&
      ["Vestes", "Robes", "Hauts", "Accessoires", "Chaussures", "Pantalons"].includes(product.category) &&
    typeof product.size === "string" && product.size.trim().length > 0 && product.size.length <= 20 &&
    (product.description === undefined || (typeof product.description === "string" && product.description.length <= 2000)) &&
    (product.brand === undefined || (typeof product.brand === "string" && product.brand.length <= 80)) &&
    (product.color === undefined || (typeof product.color === "string" && product.color.length <= 40)) &&
    Number.isSafeInteger(product.price) && Number(product.price) > 0 && Number(product.price) <= 100_000_000 &&
    typeof product.condition === "string" && product.condition.trim().length > 0 && product.condition.length <= 60 &&
    typeof product.image === "string" &&
      product.image.length <= 1000 &&
      (/^https:\/\//.test(product.image) || /^photo-[a-zA-Z0-9-]+$/.test(product.image)) &&
    (product.status === undefined ||
      product.status === "available" ||
      product.status === "sold" ||
      product.status === "reserved")
  );
}
