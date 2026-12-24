# Phase 01. 글꼴

**Execution profile**: standard

## 목표

제목은 명조, 본문은 고딕, 코드는 고정폭 글꼴이 실제로 그려지게 한다. 지금은 `globals.css` 가 자기 자신을 가리키는 변수를 써서 지정한 글꼴이 적용되지 않는다.

**범위 외**: 공유 이미지가 쓰는 `public/fonts/Pretendard-Bold-subset.woff` 와 `src/lib/og.ts`.

## 컨텍스트

**요구사항**: REQ1, REQ7

**근거 문서**: `docs/features/blog-hall/design.md` 의 "글꼴" 칸, `docs/adr/008-og-font-pretendard.md`

원본은 Google Fonts 저장소의 Noto Serif KR, IBM Plex Sans KR, IBM Plex Mono 다. 둘 다 OFL 이고 예약 글꼴 이름이 있어, 잘라 낸 파일은 `FOS Serif`, `FOS Sans`, `FOS Mono` 로 이름을 바꾼다.

## 의도 메모

- `next/font/google` 을 쓰지 않는다. 빌드가 외부 네트워크에 기대고, 조각이 글꼴마다 100개가 넘어 첫 화면을 막는 CSS 가 커진다.
- `next/font/local` 을 쓰지 않는다. 한 글꼴을 조각과 굵기로 나누면서 일부만 미리 받게 할 수 없다.
- 자주 쓰는 글자를 첫 조각에 모아 그 조각만 미리 받는다. 빈도는 공개 콘텐츠 저장소의 글로 센다.
- KS X 1001 밖의 한글은 넣지 않고 크기를 맞춘 대체 글꼴로 보인다.

## 작업 항목

### 1. 조각을 만드는 `scripts/build-web-fonts.py`

원본 글꼴 폴더와 콘텐츠 폴더를 받아 `public/fonts/web/` 의 woff2, `src/app/fonts/fonts.css`, `src/app/fonts/preload.ts` 를 만든다. 파일 이름에 내용 해시를 넣는다.

### 2. `src/app/layout.tsx` 와 `src/app/globals.css` 연결

`fonts.css` 를 불러오고 `--font-serif`, `--font-sans`, `--font-mono` 를 정한다. 첫 조각은 `react-dom` 의 `preload` 로 미리 받는다. `geist`, `pretendard` 패키지를 뺀다. `next.config.ts` 에서 `/fonts/web/` 를 오래 캐시하게 한다.

### 3. 글꼴 회귀 테스트 `src/app/fonts/fonts.test.ts`

자기 자신을 가리키는 글꼴 변수가 없다, CSS 가 가리키는 파일이 모두 있다, 같은 굵기 안에서 글자가 겹치지 않는다, 미리 받는 파일이 CSS 에 있다를 확인한다.

## 검증

```bash
pnpm vitest run src/app/fonts/fonts.test.ts src/app/layout.test.tsx
pnpm lint
pnpm type-check
```

## 변경 파일

| 파일 | 변경 |
|---|---|
| `scripts/build-web-fonts.py` | 신규 |
| `public/fonts/web/*` | 신규 |
| `src/app/fonts/fonts.css` | 신규 |
| `src/app/fonts/preload.ts` | 신규 |
| `src/app/fonts/fonts.test.ts` | 신규 |
| `src/app/globals.css` | 수정 |
| `src/app/layout.tsx` | 수정 |
| `src/app/layout.test.tsx` | 수정 |
| `next.config.ts` | 수정 |
| `package.json` | 수정 |
| `pnpm-lock.yaml` | 수정 |
