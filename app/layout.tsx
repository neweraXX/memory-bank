import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Memory Bank",
  description: "Compare past form builds and QA notes before starting a new investor form. A fictional Kestrel Forms demo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <a href="/" className="brand">
            <span className="brand-mark" aria-hidden>
              ◆
            </span>
            Memory Bank
          </a>
          <nav>
            <a href="/">New<span className="nav-long"> request</span></a>
            <a href="/cases"><span className="nav-long">Case </span>Library</a>
            <a href="/about">How it works</a>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
