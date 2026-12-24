# Phase 03. 주제 정보와 사이트 문구

**Execution profile**: standard

## 목표

주제의 이름, 설명, 색, 그림 종류와 사이트 문구를 한 곳씩에만 두고, 메타데이터와 RSS 가 거기서 읽게 한다.

**범위 외**: 구조화 데이터의 값, 색인 설정, 주소, 화면 본문의 문구.

## 컨텍스트

**요구사항**: REQ8

**근거 문서**: `docs/previews/blog-hall/copy.md`, `docs/features/blog-hall/spec.md`

## 의도 메모

- 이름과 색의 원본은 시안 `engine.js` 의 `TOPICS`, 설명의 원본은 `copy.md` 다.
- 표에 없는 폴더는 "그 밖의 글" 로 묶는다. 폴더 이름은 소문자 주소로도 들어오므로 대소문자를 가리지 않고 찾는다.
- 구조화 데이터의 설명은 바꾸지 않기로 한 값이라 지금 문장을 그대로 둔다.

## 작업 항목

### 1. `src/lib/category-meta.ts`

`TOPICS`, `topicKeyOf`, `getTopic` 을 더한다. 옛 함수는 남기되 색은 새 주제 색에서 나오게 한다.

### 2. `src/lib/site.ts`

제목, 화면별 제목과 설명, 시리즈 설명, 저자를 둔다.

### 3. 화면 메타데이터와 RSS

각 화면의 `metadata` 와 `src/app/rss.xml/route.ts` 가 `site.ts` 를 읽는다. `alternates`, `robots` 는 그대로 둔다.

### 4. 테스트 `src/lib/site.test.ts`, `src/lib/category-meta.test.ts`, `src/app/site-metadata.test.ts`

주제 찾기, 화면 메타데이터가 새 문구와 같은지, 색인 설정과 주소가 그대로인지, RSS 머리의 설명을 확인한다.

## 검증

```bash
pnpm vitest run src/lib/category-meta.test.ts src/lib/site.test.ts src/app/site-metadata.test.ts src/app/layout.test.tsx
pnpm lint
pnpm type-check
```

## 변경 파일

| 파일 | 변경 |
|---|---|
| `src/lib/category-meta.ts` | 수정 |
| `src/lib/category-meta.test.ts` | 수정 |
| `src/lib/site.ts` | 신규 |
| `src/lib/site.test.ts` | 신규 |
| `src/app/site-metadata.test.ts` | 신규 |
| `src/app/layout.test.tsx` | 수정 |
| `src/app/rss.xml/route.ts` | 수정 |
| `src/app/(blog)/layout.tsx` | 수정 |
| `src/app/(blog)/page.tsx` | 수정 |
| `src/app/(blog)/about/page.tsx` | 수정 |
| `src/app/(blog)/contact/page.tsx` | 수정 |
| `src/app/(blog)/privacy/page.tsx` | 수정 |
| `src/app/(blog)/glossary/page.tsx` | 수정 |
| `src/app/(blog)/categories/page.tsx` | 수정 |
| `src/app/(blog)/category/[...path]/page.tsx` | 수정 |
| `src/app/(blog)/series/page.tsx` | 수정 |
| `src/app/(blog)/series/[name]/page.tsx` | 수정 |
| `src/app/(blog)/posts/latest/page.tsx` | 수정 |
| `src/app/(blog)/posts/popular/page.tsx` | 수정 |
| `src/app/(blog)/posts/[...slug]/page.tsx` | 수정 (저자 상수만) |
