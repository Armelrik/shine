import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { database } from "@/lib/server";
import { requireAdmin, validProduct } from "@/lib/admin";
import { s3 } from "@/lib/storage/server";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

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
  if (!validProduct(input)) {
    return NextResponse.json({ error: "Vérifiez les informations de l’article." }, { status: 400 });
  }

  const id = `${slug(input.name).slice(0, 40)}-${crypto.randomUUID().slice(0, 8)}`;
  const [product] = await database()`
    INSERT INTO products (id,name,category,size,description,brand,color,price,condition,image,status)
    VALUES (
      ${id},${input.name.trim()},${input.category},${input.size.trim()},${input.description?.trim() || ""},
      ${input.brand?.trim() || ""},${input.color?.trim() || ""},${input.price},${input.condition.trim()},${input.image.trim()},'available'
    ) RETURNING *`;
  return NextResponse.json({ product }, { status: 201 });
}

export async function PATCH(request: Request) {
  const access = await requireAdmin(request);
  if (access.error) return access.error;
  const input = await request.json().catch(() => null);
  if (!input || typeof input.id !== "string" || input.id.length > 100 || !validProduct(input.product)) {
    return NextResponse.json({ error: "Vérifiez les informations de l’article." }, { status: 400 });
  }

  const productInput = input.product;
  const nextStatus = productInput.status || "available";
  if (nextStatus === "reserved") {
    return NextResponse.json({ error: "La réservation est gérée par le paiement." }, { status: 400 });
  }
  const updated = await database()`
    UPDATE products SET
      name=${productInput.name.trim()},category=${productInput.category},size=${productInput.size.trim()},
      description=${productInput.description?.trim() || ""},brand=${productInput.brand?.trim() || ""},
      color=${productInput.color?.trim() || ""},price=${productInput.price},condition=${productInput.condition.trim()},
      image=${productInput.image.trim()},status=${nextStatus}
    WHERE id=${input.id} AND status<>'reserved'
      AND NOT (status='sold' AND ${nextStatus}='available' AND EXISTS (
        SELECT 1 FROM order_items WHERE order_items.product_id=products.id
      ))
    RETURNING *`;
  if (updated.length) return NextResponse.json({ product: updated[0] });

  const [current] = await database()`SELECT status FROM products WHERE id=${input.id}`;
  if (!current) return NextResponse.json({ error: "Article introuvable." }, { status: 404 });
  if (current.status === "reserved") {
    return NextResponse.json({ error: "Cet article est réservé par un paiement en cours." }, { status: 409 });
  }
  if (current.status === "sold" && nextStatus === "available") {
    return NextResponse.json({ error: "Cette pièce a déjà été vendue et figure dans l’historique." }, { status: 409 });
  }
  return NextResponse.json({ error: "L’article n’a pas pu être modifié." }, { status: 409 });
}

export async function DELETE(request: Request) {
  const access = await requireAdmin(request);
  if (access.error) return access.error;
  const id = new URL(request.url).searchParams.get("id");
  if (!id || id.length > 100) return NextResponse.json({ error: "Article invalide." }, { status: 400 });

  const [product] = await database()`SELECT id,status,image FROM products WHERE id=${id}`;
  if (!product) return NextResponse.json({ error: "Article introuvable." }, { status: 404 });
  if (product.status !== "available") {
    return NextResponse.json({ error: "Un article réservé ou vendu ne peut pas être supprimé." }, { status: 409 });
  }
  const [history] = await database()`SELECT count(*)::int AS count FROM order_items WHERE product_id=${id}`;
  if (history.count > 0) {
    return NextResponse.json({ error: "Cet article figure dans un historique et ne peut pas être supprimé." }, { status: 409 });
  }

  const deleted = await database()`DELETE FROM products WHERE id=${id} AND status='available' RETURNING id`;
  if (!deleted.length) {
    return NextResponse.json({ error: "L’article a changé d’état. Actualisez la page." }, { status: 409 });
  }
  await deleteProductImage(product.image);
  return NextResponse.json({ deleted: true });
}

export async function PUT(request: Request) {
  const access = await requireAdmin(request);
  if (access.error) return access.error;
  const form = await request.formData();
  const image = form.get("image");
  if (
    !(image instanceof File) ||
    !image.size ||
    image.size > MAX_IMAGE_SIZE ||
    !ALLOWED_IMAGE_TYPES.includes(image.type)
  ) {
    return NextResponse.json(
      { error: "Choisissez une image JPG, PNG, WebP ou AVIF de 8 Mo maximum." },
      { status: 400 },
    );
  }
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  if (!endpoint) {
    return NextResponse.json({ error: "Le stockage des photos n’est pas configuré." }, { status: 503 });
  }

  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" }[
    image.type
  ];
  const key = `products/${access.user.id}/${crypto.randomUUID()}.${extension}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: "product-images",
      Key: key,
      Body: Buffer.from(await image.arrayBuffer()),
      ContentType: image.type,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return NextResponse.json({ key, url: publicProductImage(key, endpoint) });
}

function slug(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function publicProductImage(key: string, endpoint = process.env.AWS_ENDPOINT_URL_S3) {
  if (!endpoint) throw new Error("Le stockage des photos n’est pas configuré.");
  const safeKey = key.split("/").map(encodeURIComponent).join("/");
  return `${endpoint.replace(/\/$/, "")}/product-images/${safeKey}`;
}

async function deleteProductImage(image: unknown) {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  if (typeof image !== "string" || !endpoint || !image.startsWith(`${endpoint}/product-images/`)) return;
  const pathname = new URL(image).pathname;
  const marker = "/product-images/";
  const index = pathname.indexOf(marker);
  if (index < 0) return;
  const key = pathname
    .slice(index + marker.length)
    .split("/")
    .map((part) => decodeURIComponent(part))
    .join("/");
  await s3.send(new DeleteObjectCommand({ Bucket: "product-images", Key: key }));
}
