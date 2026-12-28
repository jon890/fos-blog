import { defineConfig } from "oxlint";

export default defineConfig({
  // 적은 플러그인만 켜진다. unicorn 은 oxlint 의 기본값이지만 이 저장소가 쓰던 규칙이 아니어서 뺀다.
  plugins: ["typescript", "oxc", "react", "nextjs"],
  // correctness 묶음이 ESLint 권장 규칙의 대부분과 React, Next.js 규칙을 켠다. 묶음에 없는 권장 규칙은 rules 에 적는다.
  categories: { correctness: "error" },
  ignorePatterns: [
    ".next/**",
    "node_modules/**",
    "out/**",
    "build/**",
    "dist/**",
    "tasks/**",
    ".claude/**",
    // Orca 가 만드는 자식 worktree. 그 안에서 각자 lint 를 돌린다.
    "worktrees/**",
  ],
  rules: {
    "no-array-constructor": "error",
    "no-case-declarations": "error",
    "no-empty": "error",
    "no-fallthrough": "error",
    "no-prototype-builtins": "error",
    "no-regex-spaces": "error",
    "no-unexpected-multiline": "error",
    "no-var": "error",
    "prefer-const": "error",
    "prefer-rest-params": "error",
    "prefer-spread": "error",
    "typescript/ban-ts-comment": "error",
    "typescript/no-empty-object-type": "error",
    "typescript/no-namespace": "error",
    "typescript/no-require-imports": "error",
    "typescript/no-unnecessary-type-constraint": "error",
    "typescript/no-unsafe-function-type": "error",

    "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    "typescript/no-explicit-any": "warn",

    "react/rules-of-hooks": "error",
    "react/exhaustive-deps": "warn",
    // 주소의 검색어를 화면이 뜬 뒤에 읽는 코드와, 최신 값을 ref 에 담아 두는 코드가 있어 끈다.
    "react/set-state-in-effect": "off",
    "react/refs": "off",

    // 확대 화면과 공유 이미지는 next/image 를 쓸 수 없어 <img> 를 쓴다.
    "nextjs/no-img-element": "off",
    // 페이지가 아닌 /rss.xml 과, 오류 뒤 화면 전체를 새로 여는 링크까지 잡아서 끈다.
    "nextjs/no-html-link-for-pages": "off",
  },
  overrides: [
    {
      files: ["**/*.{mjs,cjs,mts,cts}"],
      rules: {
        "no-unused-vars": ["error", {}],
        "typescript/no-explicit-any": "error",
      },
    },
    {
      // TypeScript 파일에서는 컴파일러가 잡는 규칙이다.
      files: ["**/*.{js,jsx,mjs,cjs}"],
      env: { node: true },
      rules: {
        "no-redeclare": "error",
        "no-undef": "error",
      },
    },
    {
      // src/ 는 @/lib/logger 를 쓴다. 클라이언트 컴포넌트의 개발 진단용 console.error 만 예외.
      files: ["src/**/*.{ts,tsx}"],
      rules: {
        "no-console": ["error", { allow: ["error"] }],
      },
    },
    {
      files: ["src/**/*.test.{ts,tsx}"],
      rules: {
        "no-console": "off",
        // next/script 를 흉내 내는 테스트가 <script> 를 그린다.
        "nextjs/no-sync-scripts": "off",
      },
    },
  ],
});
