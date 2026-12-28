# GEO 권고의 근거

생성형 답변에 인용되게 한다는 조언은 많지만 공식 근거가 있는 것은 적다.
권고를 올리기 전에 이 표에서 근거의 세기를 확인한다. 확인한 날짜는 2026-12-28 이다. 석 달이 지났으면 원문을 다시 연다.

| 할 일 | 근거 | 출처 |
| --- | --- | --- |
| 구글 검색에 색인되게 한다 | 공식 | 구글의 AI 기능은 색인된 화면만 쓴다([AI 최적화 안내](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)). `index: false` 인 글은 AI 개요에도 나오지 않는다 |
| 검색용 봇을 막지 않는다 | 공식 | `OAI-SearchBot` 을 막으면 ChatGPT 검색 답변에 나오지 않는다([OpenAI](https://developers.openai.com/api/docs/bots)). [Perplexity](https://docs.perplexity.ai/guides/bots), [Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)도 같은 안내를 한다 |
| 본문이 자바스크립트 없이 HTML 에 있다 | 우리가 잰다 | `check_site.mts` 의 `body` |
| 다른 곳에 없는 내용을 쓴다 | 공식 | 같은 AI 최적화 안내가 흔하지 않은 내용을 권한다. 직접 겪은 장애와 잰 값이 여기에 든다 |
| 화면의 날짜와 구조화 데이터의 날짜를 맞춘다 | 공식 | [구글의 날짜 안내](https://developers.google.com/search/docs/appearance/publication-dates) |
| 저자를 알아볼 수 있는 주소를 넣는다 | 공식(검색) | [Article 문서](https://developers.google.com/search/docs/appearance/structured-data/article). AI 기능에 필수는 아니다 |
| 글 첫머리에 결론을 쓴다 | 약함 | 직접 권하는 공식 문서를 찾지 못했다. 사람이 읽기에도 좋아 새 글에는 권하고, 옛 글을 이것 때문에 고치지는 않는다 |
| 개념 글에 공식 문서 링크를 단다 | 약함 | 인용이 늘어난다는 공식 근거는 없다. 사실 확인에는 도움이 된다 |
| `llms.txt` 를 만든다 | 없음 | 구글 검색은 쓰지 않는다고 같은 안내가 밝힌다. 다른 회사가 쓴다는 근거도 찾지 못했다. 만들지 않는다 |

## 학습용 봇과 검색용 봇

이름이 비슷하지만 하는 일이 다르다. 학습용을 막아도 답변의 출처로는 나올 수 있다.

| 회사 | 답변의 출처를 찾는 봇 | 학습 자료를 모으는 봇 |
| --- | --- | --- |
| OpenAI | `OAI-SearchBot` | `GPTBot` |
| Anthropic | `Claude-SearchBot` | `ClaudeBot` |
| Perplexity | `PerplexityBot` | |
| 구글 | `Googlebot` | `Google-Extended`(robots.txt 의 이름만 있다) |

지금은 모두 허용한다. 막기로 하면 학습용만 막는다.
