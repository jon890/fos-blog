import {
  mysqlTable,
  varchar,
  text,
  mediumtext,
  int,
  timestamp,
  index,
  boolean,
  json,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

// 포스트 테이블. fos-study 저장소에서 동기화한 마크다운 글의 메타데이터와 본문을 담는다.
// 사용자에게 보이는 글 조회는 isActive = true 로 제한한다. 동기화와 내부 존재 확인은 비활성 글도 조회한다.
export const posts = mysqlTable(
  "posts",
  {
    id: int("id").primaryKey().autoincrement(),
    title: varchar("title", { length: 500 }).notNull(),
    path: varchar("path", { length: 500 }).notNull().unique(), // GitHub 파일 경로이자 고유 식별 기준. slug 가 아니라 이 값으로 기존 글을 찾아 갱신한다. MySQL 인덱스 키 제한으로 500자로 제한
    slug: varchar("slug", { length: 500 }).notNull(),
    // 경로의 첫 폴더인 주 카테고리. 정렬과 하위 호환을 위해 단일 값으로 유지한다.
    category: varchar("category", { length: 255 }).notNull(),
    // 경로 카테고리와 frontmatter categories 를 합쳐 중복을 없앤 값 (ADR-030).
    // frontmatter 값은 `AI/RAG` 같은 하위 폴더 경로도 허용한다. 카테고리 페이지는 이 값을 소문자로 맞춘 JSON_CONTAINS 로
    // 다른 폴더에 있는 글을 찾는다. 대표 URL 이 소문자이기 때문이다 (docs/pages/category-detail.md 의 "대표 URL"). 글 수가 적어 인덱스 없이 전체를 읽는다.
    categories: json("categories").$type<string[]>().notNull().default([]),
    // 경로의 둘째 폴더. 폴더 계층을 나타내며 여러 카테고리에 속하는 것과는 관계없다.
    subcategory: varchar("subcategory", { length: 255 }),
    folders: json("folders").$type<string[]>().default([]), // n-depth 폴더 경로 배열
    // frontmatter tags. 소문자로 바꾸고 중복을 없앤다 (ADR-023).
    tags: json("tags").$type<string[]>().notNull().default([]),
    // frontmatter 의 시리즈 이름과 순서. seriesOrder 가 없거나 틀리면 둘 다 NULL 로 두고 경고를 남긴다 (ADR-025).
    series: varchar("series", { length: 255 }),
    seriesOrder: int("series_order"),
    content: mediumtext("content"), // text 는 64KB 가 한계라 긴 글을 저장하지 못한다
    // 발췌 설명. frontmatter description 이 있으면 그 값(자르지 않음), 없으면 본문의 산문에서 뽑은 200자 평문이다.
    // 규칙은 docs/features/content-sync/design.md 의 "글 요약 텍스트" 참고.
    description: text("description"),
    // frontmatter thumbnail 의 상대 경로를 동기화할 때 바꾼 GitHub raw 절대 URL. 없거나 틀린 값은 NULL (ADR-033).
    thumbnailUrl: varchar("thumbnail_url", { length: 2048 }),
    sha: varchar("sha", { length: 64 }), // GitHub file SHA for change detection
    isActive: boolean("is_active").notNull().default(true),
    // GitHub 커밋 날짜를 우선하고 글을 갱신해도 유지한다. 커밋을 최대 100개만 조회하므로 전체 이력의 최초 날짜는 아닐 수 있다.
    // 글을 옮기면 옛 경로의 행에서 이어받는다.
    // 두 시각은 DB 기본값에 맡기지 않고 앱이 넣는다. 이유는 docs/data-schema.md 의 "시각 저장" 참고.
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [
    index("category_idx").on(table.category),
    index("slug_idx").on(table.slug),
    // 최신 글 cursor 페이징용 (ADR-002). 컬럼의 .desc() 체인은 SQL 방향이 안정적으로 나오지 않아 sql 템플릿으로 적는다.
    index("posts_updated_at_id_idx").on(
      sql`${table.updatedAt} DESC`,
      sql`${table.id} DESC`,
    ),
    // 시리즈 글 조회용 (ADR-025).
    index("series_idx").on(table.series),
    // 검색용 FULLTEXT 인덱스 posts_search_ft_idx (title, content, description) 는 Drizzle 이 표현하지 못해
    // drizzle/ 의 커스텀 마이그레이션으로 만든다. 만들고 다시 만들 때의 규칙은
    // docs/features/post-search/design.md 의 "검색 인덱스" 참고.
  ],
);

export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
export type UpdatePost = Partial<typeof posts.$inferInsert>;
