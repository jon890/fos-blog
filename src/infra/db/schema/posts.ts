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

// 포스트 테이블
export const posts = mysqlTable(
  "posts",
  {
    id: int("id").primaryKey().autoincrement(),
    title: varchar("title", { length: 500 }).notNull(),
    path: varchar("path", { length: 500 }).notNull().unique(), // MySQL 인덱스 키 제한으로 500자로 제한
    slug: varchar("slug", { length: 500 }).notNull(),
    category: varchar("category", { length: 255 }).notNull(),
    categories: json("categories").$type<string[]>().notNull().default([]),
    subcategory: varchar("subcategory", { length: 255 }),
    folders: json("folders").$type<string[]>().default([]), // n-depth 폴더 경로 배열
    tags: json("tags").$type<string[]>().notNull().default([]),
    series: varchar("series", { length: 255 }),
    seriesOrder: int("series_order"),
    content: mediumtext("content"), // text 는 64KB 가 한계라 긴 글을 저장하지 못한다
    description: text("description"),
    thumbnailUrl: varchar("thumbnail_url", { length: 2048 }),
    sha: varchar("sha", { length: 64 }), // GitHub file SHA for change detection
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [
    index("category_idx").on(table.category),
    index("slug_idx").on(table.slug),
    index("posts_updated_at_id_idx").on(
      sql`${table.updatedAt} DESC`,
      sql`${table.id} DESC`,
    ),
    index("series_idx").on(table.series),
    // 검색용 FULLTEXT 인덱스 posts_search_ft_idx (title, content, description) 는 Drizzle 이 표현하지 못해
    // drizzle/ 의 커스텀 마이그레이션으로 만든다. docs/data-schema.md 의 "글 본문과 검색 인덱스" 참고.
  ],
);

export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
export type UpdatePost = Partial<typeof posts.$inferInsert>;
