import { AUTHOR, SITE } from "@/lib/site";

const LINKS = [
  { label: "GitHub", href: AUTHOR.url },
  { label: "블로그 코드", href: "https://github.com/jon890/fos-blog" },
  { label: "글 원본", href: SITE.repository },
];

export function LinksGrid() {
  return (
    <ul>
      {LINKS.map((link) => (
        <li
          key={link.href}
          className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line py-2.5"
        >
          <span className="font-semibold">{link.label}</span>
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[16px] text-link underline underline-offset-[5px] hover:decoration-2"
          >
            {link.href.replace("https://", "")}
            <span className="sr-only"> (새 창에서 열림)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
