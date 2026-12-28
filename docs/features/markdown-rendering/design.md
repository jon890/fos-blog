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
| REQ4 같은 예제를 여러 언어로 적은 코드에서 읽을 언어를 고른다 | [언어 탭](#언어-탭)이 이름을 붙인 코드를 묶는다 |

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
  → GitHub alert · slug · KaTeX · 언어 탭 이름 표시 · Shiki 코드 강조
  → sanitize
  → 언어 탭 묶기
  → 용어집 HAST 변환
  → 본문 중간의 H2 앞에서 나누기(글 화면의 광고 자리)
  → JSX 컴포넌트 매핑
```

광고처럼 본문 중간에 넣을 조각은 `middleSlot`으로 받아 나눈 두 조각 사이에 둔다. 넘기지 않으면 나누지 않는다.
원문이나 sanitize 허용 목록은 바꾸지 않는다. 자리를 고르는 규칙은 [글 상세의 광고](../../pages/post-detail.md#광고)에 있다.

제목 id를 붙이는 slug는 KaTeX보다 먼저 실행한다.
뒤에 실행하면 수식이 든 제목의 id가 조판된 글자로 만들어져 목차의 링크와 어긋난다.

`CodeCard`, Mermaid, 용어 도움말과 이미지 확대는 컴포넌트 매핑으로 연결한다.
[MarkdownRenderer](../../../src/components/MarkdownRenderer.tsx)의 `passNode: true`가 HAST node를 전달한다.
코드블록과 Mermaid 분기는 이 node의 속성을 사용하므로 JSX 변환을 바꿀 때 함께 검증한다.

### 언어 탭

글쓴이는 코드 블록의 언어 뒤에 `tab="이름"`을 적는다.
이름을 적은 코드가 연달아 두 개 이상 놓이면 탭 하나로 묶인다.

````markdown
```python tab="Python"
print("안녕")
```

```java tab="Java"
System.out.println("안녕");
```
````

- 이름은 탭에 그대로 보인다. 글마다 같은 이름을 써야 독자가 고른 언어가 다른 글에서도 이어진다.
- 이름을 적지 않은 코드는 옆에 있어도 묶이지 않는다. 이름을 적은 코드가 하나뿐이면 보통 코드 블록으로 보인다.
- 사이에 글이나 이름 없는 코드가 있으면 묶음이 나뉜다. 같은 이름이 다시 나와도 그 코드부터 새 묶음이 된다.
- `title="파일 이름"`과 함께 쓸 수 있다.
- GitHub에서는 표시가 보이지 않고 코드가 차례로 보인다.

이름은 HTML 속성이 아니라 HAST node의 `data.codeTab`에 적어 sanitize를 지나게 한다.
허용 목록을 넓히지 않아도 되고, 본문의 raw HTML로는 이 값을 만들 수 없다.
묶는 요소도 sanitize 뒤에 만든다.
구현은 [rehype-code-tabs.ts](../../../src/components/markdown/rehype-code-tabs.ts)에 있다.

[CodeTabs](../../../src/components/CodeTabs.tsx)는 고른 이름을 `localStorage`의 `code-tab`에 기억하고 화면의 모든 묶음에 적용한다.
고른 언어가 없는 묶음은 첫 언어를 보인다.
저장소를 쓸 수 없으면 그 화면에서만 기억한다.
서버는 모든 언어의 코드를 보내고, 자바스크립트를 끄면 이름과 함께 차례로 보인다.

### 본문 모양

본문의 모양은 [markdown.css](../../../src/components/markdown/markdown.css)의 `.markdown` 규칙이 정한다.
글자 크기와 줄 간격은 쓰는 화면이 정하고, 본문 안의 요소는 그 크기를 기준으로 삼는다.
넓은 표와 긴 코드, 긴 수식은 각자의 칸 안에서 옆으로 움직인다.

코드 바탕은 두 테마에서 모두 어두워 `--shiki-dark` 색만 쓴다.

Mermaid는 화면에서 4000px 안으로 가까워지면 도구를 내려받아 그린다.
다이어그램까지 읽지 않은 독자는 받지 않으므로, 아래까지 내리지 않고 인쇄하면 그려지지 않은 다이어그램이 빠진다.

## 실패와 일관성

- 잘못된 수식은 변환 전체를 멈추지 않는다.
- 용어집 조회가 실패하면 로그를 남기고 도움말 없이 본문을 렌더링한다.
- 용어 변환은 sanitize 뒤에 실행하며 요청마다 다른 용어 목록을 공유 처리기에 넣지 않는다. 근거는 [ADR-032](../../adr/032-glossary-sync-and-mentions.md)다.

## 검증 전략

변환을 바꾸면 GFM, Mermaid, KaTeX, 링크 변환, HTML 정화의 회귀를 함께 확인한다.
언어 탭은 표시한 코드만 묶이는지, 고른 언어를 기억하는지, 저장소를 쓸 수 없어도 코드가 보이는지 확인한다.
sanitize 허용 목록을 바꾸면 수식과 코드 강조가 남는지, 위험한 입력이 제거되는지 모두 확인한다.

## 결정

없음: 이미 적용된 구조를 옮겨 적은 문서다. 근거는 문서 첫머리의 ADR에 있다.
