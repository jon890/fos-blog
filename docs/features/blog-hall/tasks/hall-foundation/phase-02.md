# Phase 02. 토큰, 테마, 머리와 꼬리

**Execution profile**: standard

## 목표

시안의 색, 간격, 선을 토큰으로 옮기고 모든 화면이 새 머리와 꼬리를 쓰게 한다.

**범위 외**: 홈, 목록, 글 화면의 배치. 옆 메뉴 컴포넌트를 지우는 일.

## 컨텍스트

**요구사항**: REQ1, REQ6, REQ7

**근거 문서**: `docs/features/blog-hall/spec.md`, `docs/features/blog-hall/design.md`, `docs/previews/blog-hall/src/app.css`

## 의도 메모

- 토큰 이름은 시안의 변수 이름을 그대로 쓴다. 옛 이름은 새 값으로 연결하고 마지막 PR 에서 지운다.
- 머리의 모양은 경로가 아니라 화면 안의 표시(`data-head="over"`)로 고른다. 경로로 고르면 같은 경로의 404 와 로딩 화면이 틀린다.

## 작업 항목

### 1. `src/app/globals.css` 의 토큰

새 토큰, 옛 이름 연결, 모서리 0, 화면 폭 변형(`narrow`, `tablet`, `phone`), 빛 번짐과 그라데이션 규칙 삭제.

### 2. 테마

`src/app/layout.tsx` 의 `ThemeProvider` 를 기기 설정을 따르게 바꾸고, `localStorage` 의 `theme` 은 그대로 읽는다.

### 3. 머리와 꼬리

`Header`, `SiteFooter`, `ThemeToggle`, `VisitorCount` 를 시안의 모양으로 바꾼다. 색 바탕을 까는 `FieldSection` 을 `ui/` 에 둔다.

### 4. 테스트 `src/app/tokens.test.ts`, `src/components/Header.test.tsx`, `src/components/SiteFooter.test.tsx`, `src/components/ThemeToggle.test.tsx`

테마의 우선순위, 머리의 링크와 찾기, 꼬리의 링크, 토큰 명암비를 확인한다.

## 검증

```bash
pnpm vitest run src/components/Header.test.tsx src/components/SiteFooter.test.tsx src/components/ThemeToggle.test.tsx src/app/tokens.test.ts src/app/layout.test.tsx
pnpm lint
pnpm type-check
```

## 변경 파일

| 파일 | 변경 |
|---|---|
| `src/app/globals.css` | 수정 |
| `src/app/tokens.test.ts` | 신규 |
| `src/app/layout.tsx` | 수정 |
| `src/app/layout.test.tsx` | 수정 |
| `src/app/(blog)/layout.tsx` | 수정 |
| `src/components/Header.tsx` | 수정 |
| `src/components/Header.test.tsx` | 신규 |
| `src/components/SiteFooter.tsx` | 수정 |
| `src/components/SiteFooter.test.tsx` | 신규 |
| `src/components/ThemeToggle.tsx` | 수정 |
| `src/components/ThemeToggle.test.tsx` | 신규 |
| `src/components/VisitorCount.tsx` | 수정 |
| `src/components/ui/field-section.tsx` | 신규 |
