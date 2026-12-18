import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Shine Boutique — Des pièces uniques. Un style qui brille.",
  description: "La seconde main soigneusement sélectionnée par Rabi à Ouagadougou.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
