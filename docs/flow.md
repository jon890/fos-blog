# 주요 흐름

여러 기능이 함께 지나는 큰 흐름만 적는다. 폴더의 책임은 [코드 구조](./code-architecture.md)에 있다.

## 주요 상호작용

### 저장소의 글이 화면에 나오기까지

```mermaid
sequenceDiagram
    participant G as GitHub fos-study
    participant S as /api/sync
    participant D as MySQL
    participant P as 공개 페이지
    participant V as 방문자
    G->>S: main push 웹훅이 홈서버 작업을 거쳐 호출
    S->>G: 현재 커밋과 바뀐 파일 조회
    S->>D: 용어 정의 저장
    S->>D: 글 저장과 비활성화
    S->>D: 카테고리 집계와 폴더 README 저장
    S->>D: 용어가 언급된 페이지 저장
    S->>P: 글이 바뀌었으면 전체 캐시 비우기
    V->>P: 페이지 요청
    P->>D: 캐시가 없으면 조회
    P-->>V: 화면
```

주기적으로 도는 동기화는 없다. 웹훅을 놓치거나 동기화가 실패하면 다음 push 나 수동 호출이 그동안의 변경을 함께 반영한다.

글이 바뀐 뒤 뒷단계가 실패해도 캐시는 비운다.
글이 바뀌지 않은 갱신은 각 페이지의 갱신 주기 안에서 반영한다.

### 방문자의 요청

```mermaid
flowchart TD
    A[페이지 요청] --> B{요청 제한}
    B -->|한도 초과| C[429]
    B -->|통과| D{서버 액션 요청의 모양}
    D -->|틀림| E[400]
    D -->|정상 또는 해당 없음| G[페이지]
    G --> H{필요한 조회}
    H -->|성공| I[화면]
    H -->|글 없음| J[404]
    H -->|조회 실패| K[이전 캐시 또는 500]
    I -->|홈이나 글이 브라우저에서 열림| F[방문 API가 방문 기록]
```

`/api` 요청은 이 순서를 거치지 않으므로 인증이 필요한 API가 직접 확인한다.
방문은 화면이 열린 뒤 브라우저가 방문 API에 알리므로, 링크를 보고 미리 읽은 페이지는 세지 않는다.
방문 기록은 인기 글 순서, 조회수, 꼬리의 방문자 수에 쓴다.

## 상세 설계

| 흐름 | 자세한 문서 |
| --- | --- |
| 동기화 순서와 실패 처리 | [콘텐츠 동기화 설계](./features/content-sync/design.md) |
| 본문을 화면으로 바꾸는 순서 | [마크다운 렌더링 설계](./features/markdown-rendering/design.md) |
| 용어 도움말과 용어집 | [용어집 설계](./features/glossary/design.md) |
| 달별 목록과 낱말로 찾기, 인기 글 이어 보기 | [글 목록 탐색 설계](./features/post-list-browsing/design.md) |
| 목록의 그림과 대표 이미지 선택 | [글 카드 설계](./features/post-cards/design.md) |
| 글 검색 | [글 검색 설계](./features/post-search/design.md) |
| 페이지마다의 화면과 이동 | [페이지 문서](./pages) |

## 공통 상태와 실패 처리

- 조회 실패, 빈 상태, 없는 페이지를 나누는 기준과 캐시를 비우는 조건은 [캐시와 갱신](./development-rules.md#캐시와-갱신)을 따른다.
- 요청 제한과 서버 액션 검사의 순서, 방문 API의 규칙은 [요청 보호](./development-rules.md#요청-보호)를 따른다.

<!-- 문서 양식: flow -->
