import type { Metadata } from "next";
import { Arsenal } from "next/font/google";
import "./globals.css";

const arsenal = Arsenal({
  variable: "--font-arsenal",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "CRM Barokah Ridho Ilahi",
  description: "Dashboard CRM jamaah Umroh & Haji PT. Barokah Ridho Ilahi",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className={`${arsenal.variable} font-sans antialiased`}>{children}</body>
    </html>
  );
}
