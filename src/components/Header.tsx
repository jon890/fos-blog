"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { SITE } from "@/lib/site";
import { SearchDialog } from "./SearchDialog";
import { ThemeToggle } from "./ThemeToggle";
import { Wrap } from "./ui/wrap";

const NAV_LINKS = [
  { href: "/posts/latest", label: "글", sections: ["/posts/latest", "/posts/popular", "/categories", "/category", "/tag"] },
  { href: "/series", label: "시리즈", sections: ["/series"] },
];

const HOVER_UNDERLINE = "hover:underline hover:decoration-2 hover:underline-offset-[6px]";

function currentOf(pathname: string, link: (typeof NAV_LINKS)[number]): "page" | "true" | undefined {
  if (pathname === link.href) return "page";
  return link.sections.some((s) => pathname === s || pathname.startsWith(`${s}/`)) ? "true" : undefined;
}

/**
 * 모든 공개 화면의 머리. 줄 위에 놓이는 모양이 기본이고,
 * 화면에 FieldSection 이 있으면 globals.css 의 site-head 규칙이 색 바탕 위에 겹친다.
 */
export function Header() {
  const pathname = usePathname() ?? "";
  const [searchOpen, setSearchOpen] = useState(false);

  // Cmd/Ctrl + K 단축키로 검색 열기. Caps Lock 이면 K, 한글 입력이면 ㅏ 로 온다.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        !e.altKey &&
        ["k", "K", "ㅏ"].includes(e.key)
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      <header className="site-head border-b border-line">
        <Wrap className="flex h-[84px] items-center gap-8 phone:h-[66px] phone:gap-[18px]">
          <Link href="/" className="font-serif text-[23px] font-bold tracking-[-0.022em]">
            {SITE.name}
          </Link>
          <nav aria-label="주 메뉴" className="ml-auto flex gap-[26px] text-[16px] phone:gap-[18px]">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={currentOf(pathname, link)}
                className={`flex min-h-11 items-center aria-[current]:font-semibold ${HOVER_UNDERLINE}`}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-keyshortcuts="Meta+K Control+K"
            className={`-mx-2 noscript:hidden flex min-h-11 items-center gap-2 px-2 text-[16px] ${HOVER_UNDERLINE}`}
          >
            <Search aria-hidden className="size-[19px]" />
            <span className="phone:sr-only">찾기</span>
          </button>
          <ThemeToggle />
        </Wrap>
      </header>
      <SearchDialog isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
