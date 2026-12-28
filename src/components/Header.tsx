"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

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
 * 머리가 화면 밖으로 나가면 낮은 막대가 되어 화면 위에 남는다. 빈자리는 바깥 상자가 지켜 본문이 움직이지 않는다.
 */
export function Header() {
  const pathname = usePathname() ?? "";
  const [searchOpen, setSearchOpen] = useState(false);
  const slotRef = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  // 붙는 때와 떨어지는 때를 다르게 둔다. 같으면 경계에서 막대와 원래 머리가 번갈아 깜빡인다.
  useEffect(() => {
    const update = () => {
      const height = slotRef.current?.offsetHeight ?? 0;
      setStuck((now) => window.scrollY > (now ? 0 : height));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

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
      <div ref={slotRef} className="site-head-slot h-[84px] phone:h-[66px]">
        <header data-stuck={stuck || undefined} className="site-head h-full border-b border-line">
          <Wrap className="flex h-full items-center gap-8 phone:gap-[18px]">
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
      </div>
      <SearchDialog isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
