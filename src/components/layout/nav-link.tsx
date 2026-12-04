"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

type Props = { href: string; children: React.ReactNode; variant: "top" | "side" };

export function NavLink({ href, children, variant }: Props) {
  const pathname = usePathname();
  const active = isActivePath(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
        variant === "top" &&
          (active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"),
        variant === "side" && (active ? "bg-primary text-primary-foreground" : "hover:bg-accent"),
      )}
    >
      {children}
    </Link>
  );
}
