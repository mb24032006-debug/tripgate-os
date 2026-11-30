"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ModuleDef, NavItem } from "@/lib/modules";
import { Icon } from "./ModuleIcons";

type SimpleItem = { href: string; label: string; icon: NavItem["icon"] };

// A client component purely so the sidebar can follow the current path — the rest of the staff
// shell stays server-rendered. Like Compliance Expert: on the launcher it lists the modules; inside
// a module it shows that module's own sections, with "Accueil" always one click away.
export default function NavLinks({
  modules,
  homeLabel,
  modulesLabel,
  optionsLabel,
  options,
  accountingCounts,
}: {
  modules: ModuleDef[];
  homeLabel: string;
  modulesLabel: string;
  optionsLabel: string;
  options: SimpleItem[];
  accountingCounts: Record<string, number>;
}) {
  const pathname = usePathname();
  const matches = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

  // The module owning this path: the one with the longest matching prefix.
  let active: ModuleDef | undefined;
  let best = 0;
  for (const m of modules) {
    for (const p of m.match) {
      if (matches(p) && p.length > best) {
        best = p.length;
        active = m;
      }
    }
  }

  // Accounting's month links follow the year being viewed (/comptabilite/2025/…), not just today's.
  const viewedYear = /^\/comptabilite\/(\d{4})/.exec(pathname)?.[1] ?? String(new Date().getFullYear());
  const fill = (s: string) => s.replaceAll("{year}", viewedYear);

  const sections = active?.sections.map((s) => ({
    title: fill(s.title),
    items: s.items.map((i) => {
      const href = fill(i.href);
      const monthMatch = /^\/comptabilite\/(\d{4})\/(\d{1,2})$/.exec(href);
      const count = monthMatch ? accountingCounts[`${monthMatch[1]}-${monthMatch[2]}`] ?? 0 : i.count;
      return { ...i, href, count };
    }),
  }));

  // Within a module, the single most specific matching item is active.
  let activeHref = "";
  for (const s of sections ?? []) {
    for (const i of s.items) {
      const hit = i.exact ? pathname === i.href : matches(i.href);
      if (hit && i.href.length > activeHref.length) activeHref = i.href;
    }
  }

  return (
    <nav style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <Link href="/" className={`sidebar-home${pathname === "/" ? " active" : ""}`}>
        {homeLabel}
      </Link>

      {active && sections ? (
        sections.map((s) => (
          <div key={s.title}>
            <div className="nav-section">{s.title}</div>
            {s.items.map((i) => (
              <Link key={i.href} href={i.href} className={`nav-link${activeHref === i.href ? " active" : ""}`}>
                <Icon name={i.icon} size={16} className="nav-icon" />
                <span>{i.label}</span>
                {i.count != null && i.count > 0 && (
                  <span className="nav-count" style={i.alert ? { background: "rgba(239,125,108,.3)", color: "#ffd1c9" } : undefined}>
                    {i.count}
                  </span>
                )}
              </Link>
            ))}
          </div>
        ))
      ) : (
        <div>
          <div className="nav-section">{modulesLabel}</div>
          {modules.map((m) => (
            <Link key={m.key} href={m.href} className="nav-link">
              <Icon name={m.icon} size={16} className="nav-icon" />
              <span>{m.title}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="nav-section" style={{ marginTop: 8 }}>{optionsLabel}</div>
      {options.map((o) => (
        <Link key={o.href} href={o.href} className={`nav-link${matches(o.href) ? " active" : ""}`}>
          <Icon name={o.icon} size={16} className="nav-icon" />
          <span>{o.label}</span>
        </Link>
      ))}
    </nav>
  );
}
