# 카테고리/폴더 상세 Page PRD

**Route:** `/category/[...path]`  
**File:** `src/app/(blog)/category/[...path]/page.tsx`
**Updated:** 2026-12-25

---

## Purpose

특정 카테고리 또는 하위 폴더의 내용을 보여주는 페이지.
분류 색을 입힌 보조 영웅 영역, README 본문 틀, 하위 폴더 카드, 썸네일 중심 글 카드를 표시한다.
다단계 중첩 경로를 지원한다.

---

## Data

| Source | Method | Returns |
|--------|--------|---------|
| FolderRepository | `getFolderContents(folderPath)` | `{ folders, posts, readme }` |
| PostRepository | `getCrossCategoryPosts(folderPath)` | 현재 폴더 경로를 frontmatter `categories` 에 포함하지만 경로상 해당 폴더 밖에 있는 cross-post 글 |

`folderPath` = `pathSegments.join("/")`  
`pathSegments` = URL 세그먼트 배열 (decodeURIComponent 처리)

frontmatter `categories` 는 `AI` 같은 최상위 폴더뿐 아니라 `AI/RAG` 같은 하위 폴더 경로도 허용한다.
페이지는 `getFolderContents(folderPath)` 결과와 `getCrossCategoryPosts(folderPath)` 결과를 path 기준으로 중복 제거해 합친다.
색상과 아이콘은 slash path의 첫 세그먼트 기준으로 fallback한다.

**ISR:** `revalidate = 60`  
**Static params:** `generateStaticParams`는 빈 목록을 반환하며, 처음 요청할 때 렌더링하고 결과를 캐시한다

**에러 처리:**
- `folders`, merged posts, `readme` 모두 없으면 `notFound()`
- 폴더 조회가 실패하면 404로 바꾸지 않는다. 처리 기준은 [캐시와 갱신](../development-rules.md#캐시와-갱신)을 따른다.
- cross-post 조회만 실패하면 폴더 자체의 내용으로 렌더링한다. 폴더 자체의 내용도 없으면 폴더 조회 실패와 같게 처리한다.

---

## Components

| Component | Role |
|-----------|------|
| `Breadcrumb` | 다단계 경로 네비 (`fos-blog / categories / ... / current`) |
| `CategoryDetailSubHero` | 왼쪽에 2px 분류 색을 두고 배경에 그러데이션을 적용한 보조 영웅 영역 |
| `CategoriesSection` | 섹션 헤더 helper |
| `ReadmeFrame` | 파일명, 확장자 머리글, 본문을 감싸는 README.md 틀 |
| `MarkdownRenderer` | README.md 본문 렌더링 (있을 때만) |
| `SubfolderCard` | 하위 폴더 카드 (folder icon + name + count + ↗) |
| `PostCard` | `variant="grid"`로 전용·대체 썸네일과 최대 두 줄 제목 표시 |
| `BreadcrumbJsonLd` | JSON-LD 브레드크럼 (SEO 그대로 유지) |

---

## Interactions

- **Breadcrumb 링크**: 경로 중간 세그먼트 / `/categories` / `/` 이동
- **하위 폴더 카드 클릭**: `/category/<folder.path>` 이동 (`-translate-y-0.5` lift, cat-color border, ↗ translate)
- **PostCard 클릭**: `/posts/<post.path>` 이동
- **PostCard hover**: 카드 경계 강조, 이미지 확대, 미세한 위쪽 이동

## plan054 README 용어 툴팁 상호작용

- README의 제외 영역 밖에서 개념별 첫 등장 용어를 `<GlossaryTooltip>`로 표시한다.
- desktop hover·focus 또는 mobile tap으로 설명을 열고 `/glossary#<id>`로 이동한다.

---

## SEO

- `generateMetadata()`: canonical, og type=website
- title과 description: 주제의 첫 화면이면 [category-meta.ts](../../src/lib/category-meta.ts)의 주제 이름과 설명을 쓴다. 하위 폴더와 표에 없는 폴더는 폴더 이름을 쓴다.
- 내용이 전혀 없는 카테고리: `robots: { index: false, follow: false }`
- 내용이 있지만 얇은 카테고리: `robots: { index: false, follow: true }`
  - `README` 길이가 800바이트 미만이고 직속 글이 5개 미만일 때 적용한다.
  - 교차 카테고리 글은 직속 글 수에 포함하지 않는다.
  - sitemap에서도 빼며 이유는 [얇은 카테고리](#얇은-카테고리)에 있다.
- `BreadcrumbJsonLd`: 홈 → 카테고리 세그먼트들

### 대표 URL

카테고리 경로를 소문자로 바꾼 URL이 대표 형태다.
라우트는 `/category/AI`와 `/category/ai`를 모두 열기 때문에, 표기를 하나로 정하지 않으면 같은 페이지가 따로 색인된다.

- canonical은 요청 경로가 아니라 소문자 경로를 가리킨다.
- `sitemap.xml`은 소문자 경로만 싣고 같은 URL을 두 번 싣지 않는다.
- 폴더 글과 cross-post 글은 대소문자를 구분하지 않고 조회한다. 구분하면 대표 URL에서 일부 글이 빠진다.
- 대소문자가 다른 요청을 리디렉션하지 않는다. canonical로 하나로 모으고 기존 링크는 그대로 연다.

글 URL은 저장소의 표기를 유지한다. 소문자로 바꾸면 이미 색인된 글의 주소가 한꺼번에 바뀐다.
`/tag/[name]`과 `/series/[name]`의 canonical은 요청한 이름을 그대로 쓴다. 이 페이지들을 sitemap에 넣게 되면 대표 표기를 함께 정한다.

### 얇은 카테고리

글보다 목록 성격의 카테고리 페이지에서 본문이 짧은 경우가 많다.
검색엔진은 사이트 단위로도 품질을 평가하므로, 내용이 얇은 페이지가 많으면 사이트 전체가 낮게 평가될 수 있다.

- 본문 길이는 `README` 길이에 거의 비례하므로 `README` 크기로 판정한다. 직속 글이 많으면 목록 자체에 탐색 가치가 있다고 보고 색인한다.
- sitemap에서만 빼면 크롤러가 내부 링크로 찾아와 색인할 수 있어 `robots`도 함께 지정한다.
- `follow`는 켜 두어 크롤러가 이 페이지의 링크로 글까지 찾아가게 한다.
- 화면은 그대로 보여준다. `README`를 채우면 동기화 뒤 다시 색인 대상이 된다. 기준을 맞추려고 내용 없는 글로 채우지 않는다.

---

## Layout

```
Breadcrumb (fos-blog > categories > ... > current)
CategoryDetailSubHero (윗문구 + h1 + 보조 문구, 분류 색 적용)
README 섹션 (있을 때만, ReadmeFrame으로 감쌈)
01. 하위 폴더 grid (있을 때만, SubfolderCard)
02. 이 폴더의 글 (폴더 직속 글 + cross-post 글이 있을 때만, 1→2→3열 PostCard)
```

---

## Related Files

- `src/app/(blog)/category/[...path]/page.tsx`
- `src/components/Breadcrumb.tsx`
- `src/components/CategoryDetailSubHero.tsx`
- `src/components/CategoriesSection.tsx`
- `src/components/ReadmeFrame.tsx`
- `src/components/SubfolderCard.tsx`
- `src/components/PostCard.tsx`
- `src/components/MarkdownRenderer.tsx`
- `src/components/JsonLd.tsx`
- `src/lib/subline.ts` — `SublinePart` 공유 타입
- `src/lib/time.ts` — `formatYYYYMMDD`, `formatRelativeKo`
- `src/lib/category-meta.ts` — `getCategoryColor`
- `src/lib/category-index-policy.ts` — sitemap과 메타데이터가 공유하는 색인 판정
- `src/infra/db/repositories/FolderRepository.ts`
- `src/infra/db/repositories/PostRepository.ts` — `getCrossCategoryPosts`
- `src/infra/db/constants.ts` — `categoryIcons`, `DEFAULT_CATEGORY_ICON`
- `src/lib/path-utils.ts` — `computeFolderPaths`, `normalizeCategoryPathSegments`
- `src/app/globals.css` — `.readme-body code`
