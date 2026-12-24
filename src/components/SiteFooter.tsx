import { SITE } from "@/lib/site";
import { FooterLink } from "./FooterLink";
import { Wrap } from "./ui/wrap";
import { VisitorCount } from "./VisitorCount";

const SITE_LINKS = [
  { href: "/posts/latest", label: "모든 글" },
  { href: "/categories", label: "주제" },
  { href: "/glossary", label: "용어 사전" },
  { href: "/about", label: "소개" },
  { href: "/contact", label: "연락처" },
  { href: "/privacy", label: "개인정보처리방침" },
];

const LINK_CLASS = "hover:text-ink hover:underline hover:underline-offset-[5px]";

export function SiteFooter() {
  return (
    <footer className="mt-[120px] border-t border-line">
      <Wrap className="flex flex-wrap gap-x-[60px] gap-y-6 pt-[34px] pb-[90px] text-[15.5px] text-mut">
        <div className="mr-auto">
          <FooterLink href="/" className="font-serif text-[18px] font-bold tracking-[-0.022em] text-ink">
            {SITE.name}
          </FooterLink>
          <p className="mt-1.5 leading-[1.6]">{SITE.footer}</p>
          <VisitorCount />
        </div>
        <nav aria-label="사이트 안내">
          <ul className="flex max-w-[640px] flex-wrap gap-x-[26px] gap-y-1">
            {SITE_LINKS.map((link) => (
              <li key={link.href}>
                <FooterLink href={link.href} className={LINK_CLASS}>
                  {link.label}
                </FooterLink>
              </li>
            ))}
            <li>
              <a href="/rss.xml" className={LINK_CLASS}>
                RSS
              </a>
            </li>
            <li>
              <a href={SITE.repository} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                GitHub
              </a>
            </li>
          </ul>
        </nav>
      </Wrap>
    </footer>
  );
}
