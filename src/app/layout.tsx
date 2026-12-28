import type { Metadata } from "next";
import { Inter, Montserrat } from "next/font/google";
import "./globals.css";
import { BRANDING_DEFAULTS } from "@/lib/constants/branding";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  title: `Manajemen SO & JD — ${BRANDING_DEFAULTS.companyName}`,
  description:
    "Aplikasi Manajemen Struktur Organisasi dan Job Description PT Reethau Cipta Energi.",
  icons: {
    icon: [{ url: "/branding/reethau-mark.svg", type: "image/svg+xml" }],
    shortcut: "/branding/reethau-mark.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${inter.variable} ${montserrat.variable}`}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
