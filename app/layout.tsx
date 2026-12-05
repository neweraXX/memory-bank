import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist } from "next/font/google";
import "./globals.css";
import Navigation from "./Navigation.tsx";

const geist = Geist({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Memory Bank",
  description:
    "Compare past work across form digitisation, software delivery and application support. Fictional demo libraries.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={geist.className}>
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <Suspense>
          <Navigation>{children}</Navigation>
        </Suspense>
      </body>
    </html>
  );
}
