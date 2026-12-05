import type { Metadata } from "next";
import "./globals.css";
import { Icon } from "./ui.tsx";
import Navigation from "./Navigation.tsx";

export const metadata: Metadata = {
  title: "Memory Bank",
  description:
    "Compare past form builds and QA notes before starting a new investor form. A fictional Kestrel Forms demo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <header className="topbar">
          <a href="/" className="brand">
            <span className="brand-mark">
              <Icon name="note" />
            </span>
            Memory Bank
          </a>
          <Navigation />
        </header>
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
