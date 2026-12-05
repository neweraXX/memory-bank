"use client";

import { usePathname } from "next/navigation";

export default function Navigation() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main navigation">
      {[
        { href: "/", label: "New request" },
        { href: "/cases", label: "Case Library" },
        { href: "/about", label: "How it works" },
      ].map(({ href, label }) => (
        <a key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}
