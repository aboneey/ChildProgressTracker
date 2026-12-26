"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Disclaimer } from "@/components/shell/disclaimer";
import { NAV_BY_ROLE, type NavItem } from "@/components/shell/nav";
import { UserMenu } from "@/components/shell/user-menu";
import { ROLE_LABEL, type Role } from "@/server/auth/roles";

function isCurrent(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

// The same links appear twice: in the top bar on desktop, and in the bottom bar on phones. CSS shows one.
function NavLinks({ items, pathname }: { items: readonly NavItem[]; pathname: string }) {
  return (
    <>
      {items.map((item) => {
        if (item.later) {
          return (
            <span key={item.href + item.label} className="nav-link is-later" aria-disabled="true" title="Available later">
              {item.label}
            </span>
          );
        }
        const current = isCurrent(pathname, item.href);
        return (
          <Link
            key={item.href + item.label}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={current ? "nav-link is-current" : "nav-link"}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

export function AppShell({
  role,
  name,
  children,
}: {
  role: Role;
  name: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const items = NAV_BY_ROLE[role];

  return (
    <div className="app">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-brand">
          <Link className="brand" href="/">
            Evolution Child Development Center
          </Link>
          <p className="brand-sub">Child Progress Tracker</p>
        </div>
        <nav className="nav-top" aria-label="Primary">
          <NavLinks items={items} pathname={pathname} />
        </nav>
        <div className="topbar-actions">
          <UserMenu
            label={`${name} · ${ROLE_LABEL[role]}`}
            links={[{ href: "/account/password", label: "Change my password" }]}
          />
        </div>
      </header>
      <div className="frame">
        <nav className="nav" aria-label="Primary navigation on phones">
          <NavLinks items={items} pathname={pathname} />
        </nav>
        <main id="content" className="content">
          {children}
        </main>
      </div>
      <Disclaimer />
    </div>
  );
}
