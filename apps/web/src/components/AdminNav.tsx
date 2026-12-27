import Link from "next/link";
import { BarChart3, Users } from "lucide-react";

export function AdminNav({ active }: { active: "analytics" | "users" }) {
  return (
    <nav
      aria-label="Administration"
      className="flex gap-2 border-b border-border pb-3"
    >
      {[
        { key: "analytics", label: "Statistiques", icon: BarChart3 },
        { key: "users", label: "Utilisateurs", icon: Users },
      ].map(({ key, label, icon: Icon }) => (
        <Link
          key={key}
          href={`/admin/${key}`}
          aria-current={active === key ? "page" : undefined}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition ${active === key ? "bg-accent/10 text-accent" : "text-text-muted hover:bg-surface hover:text-text"}`}
        >
          <Icon size={17} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
