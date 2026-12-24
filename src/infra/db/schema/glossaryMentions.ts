import { index, int, mysqlTable, timestamp, unique, varchar } from "drizzle-orm/mysql-core";
import { glossaryTerms } from "./glossaryTerms";

// 용어가 등장한 글과 카테고리 README 의 목록. 용어에서 페이지로 거꾸로 찾는다 (ADR-032).
// 용어 정의가 바뀌면 모두 다시 계산하고, 글이나 README 만 바뀌면 그 페이지의 행만 교체한다.
// 페이지 URL 은 저장하지 않고 조회할 때 pageType 과 pagePath 로 만든다.
export const glossaryMentions = mysqlTable(
  "glossary_mentions",
  {
    id: int("id").primaryKey().autoincrement(),
    termId: varchar("term_id", { length: 128 })
      .notNull()
      .references(() => glossaryTerms.id, { onDelete: "cascade" }),
    pageType: varchar("page_type", { length: 32 }).notNull(), // 'post' | 'category-readme'
    pagePath: varchar("page_path", { length: 500 }).notNull(), // 글이나 README 의 저장소 경로
    pageTitle: varchar("page_title", { length: 500 }).notNull(), // 색인할 때의 제목
    pageUpdatedAt: timestamp("page_updated_at"), // 최근 수정 순 정렬 기준
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    // 한 페이지는 용어마다 한 번만 저장한다.
    unique("glossary_mentions_term_page_unique").on(
      table.termId,
      table.pageType,
      table.pagePath,
    ),
    index("glossary_mentions_term_updated_idx").on(
      table.termId,
      table.pageUpdatedAt,
    ),
  ],
);

export type GlossaryMention = typeof glossaryMentions.$inferSelect;
export type NewGlossaryMention = typeof glossaryMentions.$inferInsert;
