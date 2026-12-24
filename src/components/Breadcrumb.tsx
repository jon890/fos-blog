import Link from "next/link";
import { Home } from "lucide-react";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
}

export function Breadcrumb({ items }: BreadcrumbProps) {
  return (
    <nav
      aria-label="breadcrumb"
      className="mx-auto flex max-w-[calc(var(--max)+var(--pad)*2)] flex-wrap items-center gap-2 px-[var(--pad)] pt-[18px] text-[15px] text-mut"
    >
      <Home className="size-3.5 flex-none" aria-hidden />
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-2">
          <span className="select-none">/</span>
          {item.href ? (
            <Link
              href={item.href}
              className="px-2 py-1 decoration-2 underline-offset-[6px] hover:text-ink hover:underline"
            >
              {item.label}
            </Link>
          ) : (
            <span className="px-2 py-1 text-ink">
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}
