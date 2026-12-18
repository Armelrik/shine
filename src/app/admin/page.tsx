"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CircleDollarSign,
  LogOut,
  PackagePlus,
  Pencil,
  ShoppingBag,
  X,
} from "lucide-react";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";
import { money, photo } from "@/lib/products";

type Product = {
  id: string;
  name: string;
  category: string;
  size: string;
  description: string;
  brand: string;
  color: string;
  price: number;
  condition: string;
  image: string;
  status: string;
};

type Order = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string | null;
  delivery: string;
  provider: string;
  total: number;
  status: string;
  fulfillment_status: string;
  created_at: string;
  paid_at: string | null;
  order_items: {
    product_id: string;
    price: number;
    products: { name: string; size: string } | null;
  }[];
};

const emptyProduct = {
  name: "",
  category: "Robes",
  size: "M",
  description: "",
  brand: "",
  color: "",
  price: "",
  condition: "Très bon état",
  image: "",
  status: "available",
};

const fulfillmentLabels: Record<string, string> = {
  unfulfilled: "Non préparée",
  preparing: "À préparer",
  ready_for_pickup: "Prête au retrait",
  shipped: "Expédiée",
  completed: "Terminée",
};

export default function AdminPage() {
  const [session, setSession] = useState<{ user: { id: string }; token: string } | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [registrationEnabled, setRegistrationEnabled] = useState(false);
  const [adminName, setAdminName] = useState("Rabi");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tab, setTab] = useState<"products" | "orders">("products");
  const [form, setForm] = useState(emptyProduct);
  const [editing, setEditing] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function api(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (!(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
    const response = await fetch(path, { ...init, headers });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "Une erreur est survenue.");
    return data;
  }

  async function refresh() {
    setLoading(true);
    try {
      const [productsResponse, ordersResponse] = await Promise.all([
        fetch("/api/admin/products"),
        fetch("/api/admin/orders"),
      ]);
      if (!productsResponse.ok || !ordersResponse.ok) {
        const error = await productsResponse.json().catch(() => ({}));
        if (productsResponse.status === 401 || productsResponse.status === 403) {
          await authClient.signOut();
          setSession(null);
        }
        throw Error(error.error || "Accès administrateur indisponible.");
      }
      const [productsData, ordersData] = await Promise.all([
        productsResponse.json(),
        ordersResponse.json(),
      ]);
      setProducts(productsData.products);
      setOrders(ordersData.orders);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Impossible de charger le tableau de bord.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;
    authClient
      .getSession()
      .then(({ data }) => {
        if (alive && data?.session) {
          setSession({ user: { id: data.user.id }, token: data.session.token });
          void refresh();
        }
      })
      .catch(() => setMessage("Connexion à Neon indisponible."));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    fetch("/api/admin/activate")
      .then((response) => response.json())
      .then((data) => setRegistrationEnabled(data.registrationEnabled === true))
      .catch(() => setRegistrationEnabled(false));
  }, []);

  useEffect(
    () => () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function login(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error, data } = await authClient.signIn.email({ email, password });
      if (error || !data?.user) {
        setMessage("Identifiants incorrects ou compte non activé.");
      } else {
        const current = await authClient.getSession();
        if (current.data?.session) {
          const activation = await fetch("/api/admin/activate", { method: "POST" });
          const result = await activation.json();
          if (!activation.ok) throw Error(result.error || "Ce compte n’est pas autorisé à administrer la boutique.");
          setSession({ user: { id: current.data.user.id }, token: current.data.session.token });
          void refresh();
        }
      }
    } catch {
      setMessage("Connexion impossible pour le moment. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  async function register(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await authClient.signUp.email({ name: adminName.trim(), email, password });
      if (error) throw Error(error.message || "Création du compte impossible.");
      const activation = await fetch("/api/admin/activate", { method: "POST" });
      const result = await activation.json();
      if (!activation.ok) throw Error(result.error || "Activation du compte impossible.");
      const current = await authClient.getSession();
      if (!current.data?.session) throw Error("Votre compte est créé. Connectez-vous pour continuer.");
      setSession({ user: { id: current.data.user.id }, token: current.data.session.token });
      void refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Création du compte impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form.image && !imageFile) {
      setMessage("Ajoutez une photo ou indiquez une URL d’image.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      let image = form.image.trim();
      if (imageFile) {
        if (!session) throw Error("Session expirée. Reconnectez-vous.");
        const uploadForm = new FormData();
        uploadForm.set("image", imageFile);
        const upload = await fetch("/api/admin/products", { method: "PUT", body: uploadForm }).then(
          (response) => response.json(),
        );
        if (!upload.key) throw Error(upload.error || "Envoi de la photo impossible.");
        image = upload.url;
      }
      const product = { ...form, image, price: Number(form.price) };
      const result = editing
        ? await api("/api/admin/products", {
            method: "PATCH",
            body: JSON.stringify({ id: editing, product }),
          })
        : await api("/api/admin/products", { method: "POST", body: JSON.stringify(product) });
      setProducts((current) =>
        editing
          ? current.map((item) => (item.id === editing ? result.product : item))
          : [result.product, ...current],
      );
      setForm(emptyProduct);
      setEditing(null);
      setImageFile(null);
      setPreview(null);
      setMessage(editing ? "Article modifié." : "Article ajouté au catalogue.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(product: Product) {
    if (!window.confirm(`Supprimer « ${product.name} » ?`)) return;
    setMessage("");
    try {
      await api(`/api/admin/products?id=${encodeURIComponent(product.id)}`, { method: "DELETE" });
      setProducts((current) => current.filter((item) => item.id !== product.id));
      setMessage("Article supprimé.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Suppression impossible.");
    }
  }

  async function toggleAvailability(product: Product) {
    const status = product.status === "sold" ? "available" : "sold";
    try {
      const result = await api("/api/admin/products", {
        method: "PATCH",
        body: JSON.stringify({ id: product.id, product: { ...product, status } }),
      });
      setProducts((current) => current.map((item) => (item.id === product.id ? result.product : item)));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Mise à jour impossible.");
    }
  }

  async function advanceOrder(order: Order, status: string) {
    setBusy(true);
    setMessage("");
    try {
      const result = await api("/api/admin/orders/fulfillment", {
        method: "PATCH",
        body: JSON.stringify({ orderId: order.id, status }),
      });
      setOrders((current) =>
        current.map((item) =>
          item.id === order.id ? { ...item, fulfillment_status: result.fulfillment_status } : item,
        ),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Mise à jour impossible.");
    } finally {
      setBusy(false);
    }
  }

  function edit(product: Product) {
    setForm({ ...product, price: String(product.price) });
    setImageFile(null);
    setPreview(null);
    setEditing(product.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (!session) {
    return (
      <main className="admin-login">
        <Link href="/" className="admin-back">
          <ArrowLeft size={16} /> Retour à la boutique
        </Link>
        <form className="admin-auth" onSubmit={creatingAccount ? register : login}>
          <div className="eyebrow">ESPACE RÉSERVÉ</div>
          <div className="brand">
            shine<span>B O U T I Q U E</span>
          </div>
          <h1>Bonjour Rabi.</h1>
          <p>{creatingAccount ? "Créez le compte associé à l’adresse autorisée par Shine." : "Connectez-vous pour gérer la boutique."}</p>
          {creatingAccount && (
            <label>
              Votre nom
              <input required maxLength={80} autoComplete="name" value={adminName} onChange={(event) => setAdminName(event.target.value)} />
            </label>
          )}
          <label>
            Adresse e-mail
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            Mot de passe
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {message && <p className="admin-message">{message}</p>}
          <button disabled={busy} className="button dark">
            {busy ? "Patientez…" : creatingAccount ? "Créer mon compte" : "Ouvrir mon espace"}
          </button>
          {registrationEnabled ? (
            <button type="button" className="admin-cancel" onClick={() => { setCreatingAccount(!creatingAccount); setMessage(""); }}>
              {creatingAccount ? "J’ai déjà un compte" : "Créer le compte administrateur de Rabi"}
            </button>
          ) : (
            <small>La création du compte administrateur doit être activée par Shine avant la première connexion.</small>
          )}
          <small>Seule l’adresse administratrice configurée sur Shine pourra accéder au catalogue et aux commandes.</small>
        </form>
      </main>
    );
  }

  return (
    <main className="admin-page">
      <header className="admin-header">
        <Link href="/" className="brand">
          shine<span>B O U T I Q U E</span>
        </Link>
        <div>
          <span>ESPACE RABI</span>
          <button
            onClick={() => {
              void authClient.signOut();
              setSession(null);
            }}
            aria-label="Se déconnecter"
          >
            <LogOut size={17} />
          </button>
        </div>
      </header>
      <section className="admin-content">
        <div className="admin-welcome">
          <div>
            <div className="eyebrow">VOTRE BOUTIQUE, EN UN COUP D’ŒIL</div>
            <h1>
              Bonjour Rabi <em>♥</em>
            </h1>
            <p>Gérez vos pièces uniques et gardez le fil des commandes.</p>
          </div>
          <Link href="/" className="admin-back">
            <ArrowLeft size={15} /> Voir la boutique
          </Link>
        </div>

        <div className="admin-stats">
          <div>
            <span>PIÈCES EN LIGNE</span>
            <strong>{products.filter((product) => product.status === "available").length}</strong>
          </div>
          <div>
            <span>COMMANDES</span>
            <strong>{orders.length}</strong>
          </div>
          <div>
            <span>À PRÉPARER</span>
            <strong>
              {orders.filter((order) => order.status === "paid" && order.fulfillment_status !== "completed").length}
            </strong>
          </div>
        </div>

        <div className="admin-tabs">
          <button className={tab === "products" ? "selected" : ""} onClick={() => setTab("products")}>
            <PackagePlus size={16} /> Catalogue <span>{products.length}</span>
          </button>
          <button className={tab === "orders" ? "selected" : ""} onClick={() => setTab("orders")}>
            <ShoppingBag size={16} /> Commandes <span>{orders.length}</span>
          </button>
        </div>

        {message && (
          <div className="admin-message" role="status">
            {message}
            <button aria-label="Fermer" onClick={() => setMessage("")}>
              <X size={15} />
            </button>
          </div>
        )}

        {loading ? (
          <p className="admin-empty">Chargement de votre boutique…</p>
        ) : tab === "products" ? (
          <div className="admin-grid">
            <form className="admin-product-form" onSubmit={save}>
              <div className="eyebrow">{editing ? "MODIFIER LA PIÈCE" : "AJOUTER UNE PIÈCE"}</div>
              <h2>{editing ? "Un petit changement ?" : "Une nouvelle trouvaille ?"}</h2>
              <label>
                Nom de la pièce
                <input
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Ex. La robe Lumière"
                />
              </label>
              <div className="admin-form-row">
                <label>
                  Catégorie
                  <select
                    value={form.category}
                    onChange={(event) => setForm({ ...form, category: event.target.value })}
                  >
                    {["Robes", "Hauts", "Vestes", "Pantalons", "Chaussures", "Accessoires"].map(
                      (category) => <option key={category}>{category}</option>,
                    )}
                  </select>
                </label>
                <label>
                  Taille
                  <input
                    required
                    maxLength={20}
                    value={form.size}
                    onChange={(event) => setForm({ ...form, size: event.target.value })}
                    placeholder="M, 38, Unique"
                  />
                </label>
              </div>
              <div className="admin-form-row">
                <label>
                  Prix en FCFA
                  <input
                    required
                    type="number"
                    min="1"
                    max="100000000"
                    value={form.price}
                    onChange={(event) => setForm({ ...form, price: event.target.value })}
                    placeholder="12500"
                  />
                </label>
                <label>
                  État
                  <input
                    required
                    maxLength={60}
                    value={form.condition}
                    onChange={(event) => setForm({ ...form, condition: event.target.value })}
                  />
                </label>
              </div>
              <div className="admin-form-row">
                <label>
                  Marque (facultatif)
                  <input
                    maxLength={80}
                    value={form.brand}
                    onChange={(event) => setForm({ ...form, brand: event.target.value })}
                    placeholder="Ex. Zara"
                  />
                </label>
                <label>
                  Couleur
                  <input
                    maxLength={40}
                    value={form.color}
                    onChange={(event) => setForm({ ...form, color: event.target.value })}
                    placeholder="Ex. Beige"
                  />
                </label>
              </div>
              <label>
                Description
                <textarea
                  maxLength={2000}
                  rows={4}
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  placeholder="Coupe, matière, détails remarquables…"
                />
                <small>{form.description.length}/2 000 caractères</small>
              </label>
              <label>
                Photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={(event) => {
                    const file = event.target.files?.[0] || null;
                    setImageFile(file);
                    setPreview(file ? URL.createObjectURL(file) : null);
                    if (file) setForm({ ...form, image: "" });
                  }}
                />
                <small>JPG, PNG, WebP ou AVIF. 8 Mo maximum. Image stockée dans Neon Object Storage.</small>
              </label>
              <label>
                Ou coller une URL HTTPS
                <input
                  type="url"
                  value={form.image}
                  onChange={(event) => {
                    setForm({ ...form, image: event.target.value });
                    setImageFile(null);
                    setPreview(null);
                  }}
                  placeholder="https://…"
                />
              </label>
              {(preview || form.image) && (
                <img
                  className="admin-upload-preview"
                  src={preview || photo(form.image)}
                  alt="Aperçu de la photo produit"
                />
              )}
              {editing && (
                <label>
                  Disponibilité
                  <select
                    value={form.status}
                    onChange={(event) => setForm({ ...form, status: event.target.value })}
                  >
                    <option value="available">Disponible</option>
                    <option value="sold">Vendu</option>
                  </select>
                </label>
              )}
              <div className="admin-form-actions">
                <button className="button dark" disabled={busy}>
                  {busy ? "Enregistrement…" : editing ? "Enregistrer" : "Ajouter au catalogue"}
                </button>
                {editing && (
                  <button
                    type="button"
                    className="admin-cancel"
                    onClick={() => {
                      setEditing(null);
                      setForm(emptyProduct);
                    }}
                  >
                    Annuler
                  </button>
                )}
              </div>
            </form>

            <section className="admin-products">
              <div className="admin-list-heading">
                <div>
                  <div className="eyebrow">VOTRE SÉLECTION</div>
                  <h2>Les pièces Shine</h2>
                </div>
                <span>{products.length} articles</span>
              </div>
              {products.map((product) => (
                <article className="admin-product" key={product.id}>
                  <img src={photo(product.image, 240)} alt={product.name} />
                  <div className="admin-product-info">
                    <strong>{product.name}</strong>
                    <span>{product.category} · {product.size} · {money(product.price)}</span>
                    <span className={`status ${product.status}`}>
                      {product.status === "available"
                        ? "Disponible"
                        : product.status === "reserved"
                          ? "Réservé"
                          : "Vendu"}
                    </span>
                  </div>
                  <button
                    disabled={product.status === "reserved"}
                    aria-label={`Modifier ${product.name}`}
                    onClick={() => edit(product)}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    aria-label={product.status === "sold" ? `Rendre ${product.name} disponible` : `Marquer ${product.name} vendu`}
                    disabled={product.status === "reserved"}
                    onClick={() => void toggleAvailability(product)}
                  >
                    {product.status === "sold" ? <Check size={15} /> : <CircleDollarSign size={15} />}
                  </button>
                  <button
                    aria-label={`Supprimer ${product.name}`}
                    disabled={product.status !== "available"}
                    onClick={() => void remove(product)}
                  >
                    <X size={15} />
                  </button>
                </article>
              ))}
              {!products.length && <p>Aucun article pour l’instant.</p>}
            </section>
          </div>
        ) : (
          <section className="admin-orders">
            <div className="admin-list-heading">
              <div>
                <div className="eyebrow">LES DERNIÈRES VENTES</div>
                <h2>Vos commandes</h2>
              </div>
              <span>200 dernières commandes</span>
            </div>
            {orders.map((order) => {
              const next =
                order.fulfillment_status === "preparing"
                  ? order.delivery === "pickup"
                    ? { status: "ready_for_pickup", label: "Marquer prête au retrait" }
                    : { status: "shipped", label: "Marquer expédiée" }
                  : ["ready_for_pickup", "shipped"].includes(order.fulfillment_status)
                    ? { status: "completed", label: "Confirmer la remise" }
                    : null;
              return (
                <article className="admin-order" key={order.id}>
                  <div className="order-summary">
                    <div>
                      <strong>{order.name}</strong>
                      <span>{new Date(order.created_at).toLocaleString("fr-FR")}</span>
                    </div>
                    <span className={`status ${order.status}`}>
                      {order.status === "paid" ? "Payée" : order.status === "pending" ? "Paiement en attente" : order.status}
                    </span>
                    <span className={`status ${order.fulfillment_status}`}>
                      {fulfillmentLabels[order.fulfillment_status] || order.fulfillment_status}
                    </span>
                    <strong>{money(order.total)}</strong>
                  </div>
                  <div className="order-details">
                    {order.order_items.map((item, index) => (
                      <span key={`${item.product_id}-${index}`}>
                        {item.products?.name || item.product_id} · {item.products?.size || ""} · {money(item.price)}
                      </span>
                    ))}
                    <span>
                      {order.delivery === "delivery"
                        ? `Livraison · ${order.address || "Adresse à confirmer"}`
                        : "Retrait au showroom"}
                    </span>
                    <span>{order.email} · {order.phone}</span>
                    <span>Paiement : {order.provider === "ligdicash" ? "Orange Money / LigdiCash" : "Stripe"}</span>
                  </div>
                  {next && (
                    <div className="order-actions">
                      <button
                        className="button dark"
                        disabled={busy || order.status !== "paid"}
                        onClick={() => void advanceOrder(order, next.status)}
                      >
                        {busy ? "Mise à jour…" : next.label}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
            {!orders.length && <p className="admin-empty">Les commandes apparaîtront ici dès votre première vente.</p>}
          </section>
        )}
      </section>
    </main>
  );
}
