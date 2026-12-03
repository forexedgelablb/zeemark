import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ZEEMARK | Curated shopping for Lebanon",
  description:
    "Discover a curated marketplace experience built for shoppers in Lebanon.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
