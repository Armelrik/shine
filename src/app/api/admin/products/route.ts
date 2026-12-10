import { NextResponse } from "next/server";
import { requireAdmin, validProduct } from "@/lib/admin";
import { database } from "@/lib/server";
import { getAuth } from "@/lib/auth/server";
import { s3 } from "@/lib/storage/server";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";

export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if (access.error) return access.error;
  const products = await database()`SELECT * FROM products ORDER BY name`;
  return NextResponse.json({ products });
}

export async function POST(request: Request) {
  const access = await requireAdmin(request);
  if (access.error) return access.error;
  const input = await request.json().catch(() => null);
  if (!validProduct(input)) return NextResponse.json({ error: "Vérifiez les informations de l’article." }, { status: 400 });
  const image = typeof input.image === "string" && input.image.startsWith("image/") ? publicProductImage(await saveProductImage(input.image, access.user.id)) : input.image.trim();
  const id = `${input.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}-${crypto.randomUUID().slice(0, 8)}`;
  const [product] = await database()`INSERT INTO products(id,name,category,size,price,condition,image,status) VALUES (${id},${input.name.trim()},${input.category},${input.size.trim()},${input.price},${input.condition.trim()},${image},'available') RETURNING *`;
  return NextResponse.json({ product }, { status: 201 });
}

export async function PATCH(request: Request) {
  const access = await requireAdmin(request);
  if (access.error) return access.error;
  const input = await request.json().catch(() => null);
  if (!input || typeof input.id !== "string" || !validProduct(input.product)) return NextResponse.json({ error: "Article invalide." }, { status: 400 });
  const db = database();
  const [current] = await db`SELECT status FROM products WHERE id=${input.id}`;
  if (!current) return NextResponse.json({ error: "Article introuvable." }, { status: 404 });
  if (current.status === "reserved" && input.product.status !== "reserved") return NextResponse.json({ error: "Cet article est réservé par un paiement en cours." }, { status: 409 });
  if (current.status !== "reserved" && input.product.status === "reserved") return NextResponse.json({ error: "La réservation est gérée par le paiement." }, { status: 400 });
  if (current.status === "sold" && input.product.status === "available") {
    const [history] = await db`SELECT count(*)::int AS count FROM order_items WHERE product_id=${input.id}`;
    if (history.count > 0) return NextResponse.json({ error: "Cette pièce a déjà été vendue et figure dans l’historique." }, { status: 409 });
  }
  const image = typeof input.product.image === "string" && input.product.image.startsWith("image/") ? publicProductImage(await saveProductImage(input.product.image, access.user.id)) : input.product.image.trim();
  const [product] = await db`UPDATE products SET name=${input.product.name.trim()},category=${input.product.category},size=${input.product.size.trim()},price=${input.product.price},condition=${input.product.condition.trim()},image=${image},status=${input.product.status || current.status} WHERE id=${input.id} RETURNING *`;
  return NextResponse.json({ product });
}

export async function DELETE(request: Request) {
  const access = await requireAdmin(request);
  if (access.error) return access.error;
  const id = new URL(request.url).searchParams.get("id");
  if (!id || id.length > 100) return NextResponse.json({ error: "Article invalide." }, { status: 400 });
  const db = database();
  const [current] = await db`SELECT status FROM products WHERE id=${id}`;
  if (!current) return NextResponse.json({ error: "Article introuvable." }, { status: 404 });
  if (current.status !== "available") return NextResponse.json({ error: "Un article réservé ou vendu ne peut pas être supprimé." }, { status: 409 });
  const [history] = await db`SELECT count(*)::int AS count FROM order_items WHERE product_id=${id}`;
  if (history.count > 0) return NextResponse.json({ error: "Cet article figure dans un historique de commande et ne peut pas être supprimé." }, { status: 409 });
  const [product] = await db`SELECT image FROM products WHERE id=${id}`;
  await db`DELETE FROM products WHERE id=${id}`;
  const storagePrefix = `${process.env.AWS_ENDPOINT_URL_S3}/product-images/`;
  if (typeof product?.image === "string" && product.image.startsWith(storagePrefix)) await s3.send(new DeleteObjectCommand({ Bucket: "product-images", Key: new URL(product.image).pathname.split("/product-images/")[1] }));
  return NextResponse.json({ deleted: true });
}

export async function PUT(request: Request) {
  const access = await requireAdmin(request);
  if (access.error) return access.error;
  const session = await getAuth().getSession();
  if (!session.data?.user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const form = await request.formData();
  const image = form.get("image");
  if (!(image instanceof File) || !image.size || image.size > 8 * 1024 * 1024) return NextResponse.json({ error: "Image invalide (8 Mo maximum)." }, { status: 400 });
  const key = await saveProductImage(image, session.data.user.id);
  return NextResponse.json({ key, url: publicProductImage(key) });
}

async function saveProductImage(image: File | string, userId: string) {
  if (typeof image === "string") {
    const [mime, encoded] = image.split(",", 2);
    const type = mime.match(/^data:(image\/(?:jpeg|png|webp|avif));base64$/)?.[1];
    if (!type || !encoded) throw new Error("Format d’image non pris en charge.");
    image = new File([Buffer.from(encoded, "base64")], "photo", { type });
  }
  if (!image.type.match(/^image\/(jpeg|png|webp|avif)$/) || image.size > 8 * 1024 * 1024) throw new Error("Format d’image non pris en charge ou fichier trop volumineux.");
  const extension = { "image/jpeg":"jpg", "image/png":"png", "image/webp":"webp", "image/avif":"avif" }[image.type];
  const key = `products/${userId}/${crypto.randomUUID()}.${extension}`;
  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  await s3.send(new PutObjectCommand({ Bucket:"product-images",Key:key,Body:Buffer.from(await image.arrayBuffer()),ContentType:image.type,CacheControl:"public, max-age=31536000, immutable" }));
  return key;
}

function publicProductImage(key: string) {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  if (!endpoint) throw new Error("Le stockage Neon n’est pas encore configuré.");
  return `${endpoint.replace(/\/$/, "")}/product-images/${key.split("/").map(encodeURIComponent).join("/")}`;
}
