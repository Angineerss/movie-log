"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CompassIcon, PlusIcon, ReelIcon } from "./icons";

const TABS = [
  { href: "/", label: "My films", Icon: ReelIcon },
  { href: "/search", label: "Rate a film", Icon: PlusIcon },
  { href: "/recommend", label: "What to watch", Icon: CompassIcon },
];

export function Tabs() {
  const pathname = usePathname();
  return (
    <nav className="tabs" aria-label="Menu">
      {TABS.map(({ href, label, Icon }) => (
        <Link key={href} href={href} aria-label={label} title={label} aria-current={pathname === href ? "page" : undefined}>
          <Icon />
        </Link>
      ))}
    </nav>
  );
}
