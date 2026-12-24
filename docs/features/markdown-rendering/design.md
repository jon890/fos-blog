# 마크다운 렌더링 설계

글, 폴더 README, 용어 설명의 마크다운을 안전한 HTML과 화면 요소로 바꾸는 구조를 설명한다.
기술을 고른 이유는 [ADR-019](../../adr/019-code-highlight.md), [ADR-020](../../adr/020-markdown-unified-async.md), [ADR-026](../../adr/026-markdown-sanitize.md), [ADR-027](../../adr/027-katex.md)에 있다.

## 요구사항 연결

이 기능은 스펙 문서가 없다. 아래 값은 변환 결과가 지켜야 하는 조건이다.

| ID | 해결 방법 |
| --- | --- |
| REQ1 GFM, 수식, 코드 강조, Mermaid를 표시한다 | [변환 순서](#변환-순서)의 각 단계가 맡는다 |
| REQ2 위험한 HTML을 실행하지 않는다 | sanitize 단계가 스크립트, 이벤트 속성, 위험한 URL을 제거한다 |
| REQ3 저장소의 링크가 블로그 안에서 이어진다 | 컴포넌트 매핑에서 상대 링크를 블로그 주소로 바꾼다 |

## 책임과 경계

- `src/components/markdown/`에서 서버 런타임에 의존하는 모듈은 `import "server-only"`를 선언한다.
  타입만 내보내는 모듈은 선언하지 않는다.
  이 모듈의 Node 테스트는 `server-only`를 mock해 서버 런타임 검사와 분리한다.
- 클라이언트 상태가 필요한 기능만 client island(서버가 만든 화면 안에서 따로 동작하는 클라이언트 컴포넌트)로 분리한다.
- 외부 HTML은 반드시 sanitize 단계를 통과한다.

## 인터페이스와 데이터

### 변환 순서

```text
마크다운 원문
  → unified remark 파서
  → GFM · 수식 · raw HTML
  → GitHub alert · slug · KaTeX · Shiki 코드 강조
  → sanitize
  → 용어집 HAST 변환
  → JSX 컴포넌트 매핑
```

제목 id를 붙이는 slug는 KaTeX보다 먼저 실행한다.
뒤에 실행하면 수식이 든 제목의 id가 조판된 글자로 만들어져 목차의 링크와 어긋난다.

`CodeCard`, Mermaid, 용어 도움말과 이미지 확대는 컴포넌트 매핑으로 연결한다.
[MarkdownRenderer](../../../src/components/MarkdownRenderer.tsx)의 `passNode: true`가 HAST node를 전달한다.
코드블록과 Mermaid 분기는 이 node의 속성을 사용하므로 JSX 변환을 바꿀 때 함께 검증한다.

## 실패와 일관성

- 잘못된 수식은 변환 전체를 멈추지 않는다.
- 용어집 조회가 실패하면 로그를 남기고 도움말 없이 본문을 렌더링한다.
- 용어 변환은 sanitize 뒤에 실행하며 요청마다 다른 용어 목록을 공유 처리기에 넣지 않는다. 근거는 [ADR-032](../../adr/032-glossary-sync-and-mentions.md)다.

## 검증 전략

변환을 바꾸면 GFM, Mermaid, KaTeX, 링크 변환, HTML 정화의 회귀를 함께 확인한다.
sanitize 허용 목록을 바꾸면 수식과 코드 강조가 남는지, 위험한 입력이 제거되는지 모두 확인한다.

## 결정

없음: 이미 적용된 구조를 옮겨 적은 문서다. 근거는 문서 첫머리의 ADR에 있다.
