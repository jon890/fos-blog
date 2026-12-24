# /contact 연락처 페이지

## 목적

운영자에게 연락할 방법을 알린다. AdSense 심사 때문에 함께 두는 페이지의 구성은 [개인정보처리방침 페이지](./privacy.md#목적)에 있다. 이메일과 GitHub Issues 두 채널 안내. Footer 링크나 직접 주소로 들어온다.

## 컴포넌트 구성

정적 JSX (외부 컴포넌트 없음). 이메일 `<a href="mailto:...">`와 GitHub Issues 외부 링크 두 카드로 구성.

## 레이아웃

container max-width 2xl (`max-w-2xl mx-auto`), 카드 2개 (`border rounded-lg`). 별도 CSS 없음. Tailwind utility 만 사용.

## revalidate

미설정. 본문은 바뀌지 않지만 폴더 사이드바는 DB를 읽으므로 첫 요청 때 만들고, 글을 바꾼 동기화가 캐시를 비우면 다시 만든다. 기준은 [캐시와 갱신](../development-rules.md#캐시와-갱신)을 따른다.

## Notes

- `robots: { index: true }` — AdSense 심사 봇이 접근 가능해야 함
- 이메일 주소 변경 시 이 파일이 아니라 `src/app/(blog)/contact/page.tsx` 직접 수정
