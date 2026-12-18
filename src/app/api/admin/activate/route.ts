import { NextResponse } from "next/server";
import { database } from "@/lib/server";
import { getAuth } from "@/lib/auth/server";

export async function GET() {
  return NextResponse.json({ registrationEnabled: Boolean(process.env.ADMIN_EMAIL?.trim()) });
}

export async function POST() {
  const allowedEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!allowedEmail) {
    return NextResponse.json({ error: "L’adresse administratrice n’est pas encore configurée." }, { status: 503 });
  }

  const { data, error } = await getAuth().getSession();
  const user = data?.user;
  if (error || !user) {
    return NextResponse.json({ error: "Connectez-vous pour activer l’espace administrateur." }, { status: 401 });
  }
  if (user.email.toLowerCase() !== allowedEmail) {
    return NextResponse.json({ error: "Cette adresse n’est pas autorisée à administrer la boutique." }, { status: 403 });
  }
  if (!user.emailVerified) {
    return NextResponse.json({ error: "Confirmez votre adresse e-mail avant d’activer l’espace administrateur." }, { status: 403 });
  }

  await database()`
    INSERT INTO admin_users(user_id) VALUES (${user.id})
    ON CONFLICT (user_id) DO NOTHING`;
  return NextResponse.json({ activated: true });
}
