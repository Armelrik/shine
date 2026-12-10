# Boutique Shine

Première version de Shine Boutique, la boutique de seconde main sélectionnée par Rabi à Ouagadougou. Identité rose poudré, taupe, ivoire et encre, inspirée de la référence fournie.

## Démarrer

Node.js 20.9 ou supérieur.

```sh
npm install
npm run dev
```

La configuration locale `.env.local` est ignorée par Git. Elle contient les URLs Neon, les secrets Auth et Storage; ne jamais les copier dans une variable `NEXT_PUBLIC_*`.

## Stack et services

Next.js App Router, Neon PostgreSQL, Neon Auth (Better Auth géré), Neon Object Storage, Stripe et LigdiCash/Orange Money. Supabase a été retiré du code et des dépendances.

Le schéma de base versionné se trouve dans `db/schema.sql`. Il est appliqué au projet Neon `boutiqueshine`, branche `main`, région `aws-eu-central-1`. L’application utilise `DATABASE_URL` poolée; `DATABASE_URL_UNPOOLED` est réservée aux migrations. `neon.ts` déclare Neon Auth et le bucket public `product-images`. Les identifiants S3 restent côté serveur; les lectures des images du catalogue sont publiques.

## Espace admin

Ouvrir `/admin`. Créer le compte de Rabi dans Neon Auth (e-mail/mot de passe), puis autoriser explicitement son identifiant Better Auth dans Neon SQL Editor :

```sql
insert into admin_users(user_id) values ('ID-NEON-AUTH-DE-RABI');
```

Chaque route admin valide la session Neon côté serveur et vérifie cet identifiant dans `admin_users`. Les commandes payées suivent les étapes de préparation, retrait ou expédition, puis remise. Les transitions sont contrôlées et historisées dans la base.

Les photos produits sont envoyées par une route admin protégée, puis stockées dans le bucket Neon `product-images`. Les formats JPG, PNG, WebP et AVIF sont acceptés jusqu’à 8 Mo.

## Paiements

`POST /api/checkout` réserve le stock transactionnellement dans Neon, puis redirige vers Stripe Checkout ou LigdiCash (Orange Money selon les opérateurs activés sur le compte marchand). Les prix sont relus dans Neon. Les webhooks Stripe signés et la confirmation distante LigdiCash valident les paiements. Les points sont attribués une seule fois après confirmation serveur.

Garder `CATALOG_LIVE=false` et `PAYMENTS_ENABLED=false` tant que les produits réels, secrets marchands, URL publique HTTPS et webhooks n’ont pas été configurés. Les paiements ne sont pas activés par défaut.

Configurer les webhooks `/api/webhooks/stripe` (checkout.session.completed et checkout.session.async_payment_succeeded) et `/api/webhooks/ligdicash` avant ouverture.

Les photos d’ambiance viennent d’Unsplash et sont incluses dans `public/images`. Le catalogue de démonstration est dans `src/lib/products.ts`.

Le pitch original est conservé dans `docs/pitch.md`.
