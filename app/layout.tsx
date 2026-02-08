import type { Metadata } from "next";
import { Geist, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Kora | No-Code MCP Ecosystem",
  description:
    "Kora turns natural language prompts into hosted MCP servers and syncs them to local AI agents in one click.",
  icons: {
    icon: "/kora-brand.png",
    shortcut: "/kora-brand.png",
    apple: "/kora-brand.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body suppressHydrationWarning className={`${geist.variable} ${sourceSerif.variable} antialiased`}>{children}</body>
    </html>
  );
}
