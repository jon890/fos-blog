const STACK = [
  { name: "Next.js 16", role: "화면과 서버" },
  { name: "TypeScript", role: "언어" },
  { name: "Tailwind v4", role: "스타일" },
  { name: "shadcn/ui", role: "UI 컴포넌트" },
  { name: "MySQL 8", role: "데이터베이스" },
  { name: "Drizzle ORM", role: "DB 조회" },
  { name: "Octokit", role: "GitHub 동기화" },
  { name: "Docker", role: "배포" },
  { name: "rehype-pretty-code", role: "코드 하이라이트" },
  { name: "mermaid", role: "다이어그램" },
  { name: "Vitest", role: "테스트" },
  { name: "pino", role: "로그" },
];

export function StackGrid() {
  return (
    <dl className="grid grid-cols-2 gap-x-12 phone:grid-cols-1">
      {STACK.map((item) => (
        <div key={item.name} className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
          <dt className="font-semibold">{item.name}</dt>
          <dd className="text-right text-[16px] text-mut">{item.role}</dd>
        </div>
      ))}
    </dl>
  );
}
