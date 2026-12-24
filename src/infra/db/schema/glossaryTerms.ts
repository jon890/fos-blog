import { boolean, json, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

export type GlossaryReference = {
  label: string;
  url: string;
};

// fos-study/glossary.json 에서 동기화한 용어 정의 (ADR-032)
// id, 대표 용어, 모든 별칭은 파일 전체에서 중복될 수 없다.
// 원본이 없거나 검증에 실패하면 기존 행을 보존한다. 유효한 `terms: []` 만 전체 삭제로 본다.
export const glossaryTerms = mysqlTable("glossary_terms", {
  id: varchar("id", { length: 128 }).primaryKey(), // 용어 식별자이자 /glossary 의 URL 앵커
  term: varchar("term", { length: 255 }).notNull().unique(),
  fullName: varchar("full_name", { length: 500 }), // 약어의 전체 이름
  aliases: json("aliases").$type<string[]>().notNull().default([]), // 같은 개념으로 찾을 별칭
  summary: text("summary").notNull(), // 툴팁용 짧은 설명
  description: text("description").notNull(), // /glossary 용 Markdown 설명
  caseSensitive: boolean("case_sensitive").notNull().default(false), // 영문을 찾을 때 대소문자를 구분할지
  // 검증된 외부 참고 링크
  references: json("references")
    .$type<GlossaryReference[]>()
    .notNull()
    .default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

export type GlossaryTerm = typeof glossaryTerms.$inferSelect;
export type NewGlossaryTerm = typeof glossaryTerms.$inferInsert;
