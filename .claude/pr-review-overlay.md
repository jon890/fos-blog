# fos-blog pr-review 오버레이

## 머지 정책

PR은 merge commit으로 머지한다. base를 맞출 때도 `git merge origin/<base>`를 쓴다.

## CI와 자동 리뷰

- CI의 `ci.yml`은 `Lint, Test & Build` job 하나다. 실패한 step 이름으로 원인을 구분한다.
- `Drizzle migration` 실패는 [마이그레이션 절차](../docs/data-schema.md#스키마-변경과-마이그레이션)를 따른다. 로컬에서는 `docker compose -f local/docker-compose.yml up -d` 뒤에 `pnpm db:migrate:runtime`으로 확인한다.
- 자동 리뷰는 GitHub Actions가 아니라 ChatGPT Codex 연동(`chatgpt-codex-connector[bot]`)이 단다. 달리지 않으면 PR에 `@codex review` 댓글을 달아 다시 요청한다. 그래도 없으면 사용자에게 저장소 연동 설정의 확인을 요청한다.
- `.github/workflows/`의 `actions/` 버전을 바꾸는 일은 보안 영향을 확인하고 사용자 승인을 받는다.

## 회고와 계약 문서

기존 사례는 [회고 목록](../docs/retrospectives/INDEX.md)에서 찾아 해당 문서를 갱신한다.
현재 제품 계약은 기존 책임 문서에 반영하고 회고에서는 그 절을 링크한다.
장기 결정의 이유와 기각한 대안은 ADR, 실행 결과는 [실행 기록](../docs/retrospectives/RUNS.md)에 남긴다.

학습 누적은 리뷰 수정 PR에 섞지 않는다.
초안을 사용자에게 보여준 뒤 승인된 내용만 별도 `docs/` 또는 `chore/` 브랜치와 PR로 반영한다.
`main`에 직접 commit 또는 push하지 않는다.
