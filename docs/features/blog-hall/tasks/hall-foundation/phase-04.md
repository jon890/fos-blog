# Phase 04. 공통 조각과 문서

**Execution profile**: standard

## 목표

여러 화면이 쓰는 조각을 시안의 모양으로 만들고, 어디에 무엇이 있는지 문서로 남긴다.

**범위 외**: 조각을 실제 화면에 넣는 일. 각 화면 PR 이 한다.

## 컨텍스트

**요구사항**: REQ1

**근거 문서**: `docs/previews/blog-hall/src/app.css`, `docs/adr/017-design-system.md`, `docs/adr/029-design-md.md`

## 의도 메모

- 그림 자리는 비워 두고 받는다. 그림 도구는 다른 PR 이 만든다.

## 작업 항목

### 1. `src/components/ui/` 의 조각

바깥 여백, 구역 제목, 달 제목과 한 줄 목록, 글 정보 줄, 그림이 있는 글 행, 찾기 입력칸을 새로 만들고 단추, 입력칸, 확인 창을 각진 모양으로 바꾼다.

### 2. 문서

`docs/design.md` 를 다시 쓰고, 새 ADR 039 로 ADR-017 을 대체한다.

### 3. 조각 테스트 `src/components/ui/hall-ui.test.tsx`

날짜가 한국 시간으로 보이는지, 시맨틱 태그와 링크가 맞는지 확인한다.

## 검증

```bash
pnpm vitest run src/components/ui/hall-ui.test.tsx
pnpm lint
pnpm type-check
pnpm test
SKIP_ENV_VALIDATION=true pnpm build
```

## 변경 파일

| 파일 | 변경 |
|---|---|
| `src/components/ui/hall-ui.test.tsx` | 신규 |
| `src/components/ui/*` | 신규/수정 |
| `docs/design.md` | 수정 |
| `docs/adr/039-hall-design.md` | 신규 |
| `docs/adr/017-design-system.md` | 수정 |
| `docs/adr/008-og-font-pretendard.md` | 수정 |
| `docs/adr/README.md` | 수정 |
| `docs/code-architecture.md` | 수정 |
