"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconBuilding, IconHome, IconList, IconPlug, IconShield, IconUpload, IconUsers } from "./icons";

const NAV = [
  { href: "/painel", label: "Painel", icon: IconHome },
  { href: "/contas", label: "Contas a pagar", icon: IconList },
  { href: "/importar", label: "Importar", icon: IconUpload },
  { href: "/empresas", label: "Empresas", icon: IconBuilding },
  { href: "/organizacao", label: "Pessoas", icon: IconUsers },
  { href: "/integracoes", label: "MCP e API", icon: IconPlug },
];

export function SideNav({ isAdmin, pending }: { isAdmin: boolean; pending: number }) {
  const path = usePathname();
  const items = isAdmin ? [...NAV, { href: "/admin", label: "Aprovações", icon: IconShield }] : NAV;
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {items.map(({ href, label, icon: Icon }) => {
        const active = path === href || path.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            className={`group flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              active ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
            }`}
          >
            <Icon className={`h-[18px] w-[18px] ${active ? "text-brand-400" : "text-slate-500 group-hover:text-slate-300"}`} />
            {label}
            {href === "/admin" && pending > 0 && (
              <span className="ml-auto rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-slate-900">{pending}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
