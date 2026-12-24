import {
  boolean,
  customType,
  datetime,
  foreignKey,
  index,
  int,
  json,
  mysqlTable,
  primaryKey,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

// 학습자료 테이블이다. 저장 규칙은 docs/features/study-library/design.md, 필드 길이와 입력 검증은 docs/api/study-library.md 참고.
// 모든 FK 는 RESTRICT 다. 삭제 기능을 제공하지 않아 자료, 개인 상태, 이력을 함께 지우는 경로를 만들지 않는다.

// 대소문자만 다른 YouTube ID 를 UNIQUE 제약에서도 구분하려고 binary 로 비교한다.
const binaryKey = customType<{
  data: string;
  driverData: string;
  config: { length: number };
  configRequired: true;
}>({
  dataType: ({ length }) =>
    `varchar(${length}) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin`,
});
const binaryHash = customType<{ data: string; driverData: string }>({
  dataType: () => "char(64) CHARACTER SET ascii COLLATE ascii_bin",
});
// 모든 시각은 UTC 로 저장한다.
const studyDate = (name: string) => datetime(name, { mode: "date", fsp: 3 });
const unsignedInt = (name: string) => int(name, { unsigned: true });

// 수집 소스. enabled 를 꺼도 이미 모은 자료와 이력은 남는다.
export const studySources = mysqlTable("study_sources", {
  sourceKey: binaryKey("source_key", { length: 128 }).primaryKey(),
  title: varchar("title", { length: 500 }).notNull(),
  category: varchar("category", { length: 16 }).notNull(),
  url: varchar("url", { length: 2048 }),
  feedUrl: varchar("feed_url", { length: 2048 }),
  adapter: varchar("adapter", { length: 16 }).notNull(),
  enabled: boolean("enabled").notNull(),
  version: unsignedInt("version").notNull(),
  updatedAt: studyDate("updated_at").notNull(),
});

// 소스마다 recent 와 archive 두 행을 소스를 만들 때 version 0 으로 함께 만든다.
export const studySourceCursors = mysqlTable(
  "study_source_cursors",
  {
    sourceKey: binaryKey("source_key", { length: 128 }).notNull(),
    mode: varchar("mode", { length: 8 }).notNull(),
    cursor: json("cursor").$type<Record<string, unknown> | null>(),
    version: unsignedInt("version").notNull(),
    updatedAt: studyDate("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.sourceKey, table.mode] }),
    foreignKey({
      name: "study_cursors_source_fk",
      columns: [table.sourceKey],
      foreignColumns: [studySources.sourceKey],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
  ],
);

export const studyMaterials = mysqlTable(
  "study_materials",
  {
    id: unsignedInt("id").primaryKey().autoincrement(),
    contentKey: binaryKey("content_key", { length: 191 }).notNull(),
    canonicalUrl: varchar("canonical_url", { length: 2048 }).notNull(),
    url: varchar("url", { length: 2048 }).notNull(),
    title: varchar("title", { length: 500 }).notNull(),
    published: varchar("published", { length: 128 }).notNull(), // 원문에 적힌 발행일 문자열. 없으면 빈 문자열
    publishedAt: studyDate("published_at"), // 해석하지 못하면 NULL. 수집 시각으로 대신하지 않는다
    excerpt: text("excerpt"), // API 가 2000자로 제한한다
    kind: varchar("kind", { length: 16 }).notNull(),
    // 이 값이 더 최신인 수집만 메타와 태그를 바꾼다. 가져오기로 만든 자료는 서버의 가져오기 시각이다.
    collectedAt: studyDate("collected_at").notNull(),
    createdAt: studyDate("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("study_materials_content_key_unique").on(table.contentKey),
    index("study_materials_published_at_id_idx").on(table.publishedAt, table.id),
  ],
);

export const studyMaterialSources = mysqlTable(
  "study_material_sources",
  {
    materialId: unsignedInt("material_id").notNull(),
    sourceKey: binaryKey("source_key", { length: 128 }).notNull(),
    collectedAt: studyDate("collected_at").notNull(), // 이 소스에서 수집한 가장 늦은 시각
  },
  (table) => [
    primaryKey({ columns: [table.materialId, table.sourceKey] }),
    foreignKey({
      name: "study_material_sources_material_fk",
      columns: [table.materialId],
      foreignColumns: [studyMaterials.id],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
    foreignKey({
      name: "study_material_sources_source_fk",
      columns: [table.sourceKey],
      foreignColumns: [studySources.sourceKey],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
    index("study_material_sources_source_material_idx").on(
      table.sourceKey,
      table.materialId,
    ),
  ],
);

export const studyMaterialTags = mysqlTable(
  "study_material_tags",
  {
    materialId: unsignedInt("material_id").notNull(),
    tag: varchar("tag", { length: 50 }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.materialId, table.tag] }),
    foreignKey({
      name: "study_material_tags_material_fk",
      columns: [table.materialId],
      foreignColumns: [studyMaterials.id],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
  ],
);

// 개인 상태. 한 번도 고치지 않은 자료는 행이 없고 API 가 기본값을 준다. 처음 고치면 version 1 이다.
export const studyMaterialStates = mysqlTable(
  "study_material_states",
  {
    ownerKey: binaryKey("owner_key", { length: 128 }).notNull(),
    materialId: unsignedInt("material_id").notNull(),
    starred: boolean("starred").notNull(),
    read: boolean("read").notNull(),
    note: text("note").notNull(),
    version: unsignedInt("version").notNull(),
    updatedAt: studyDate("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerKey, table.materialId] }),
    foreignKey({
      name: "study_material_states_material_fk",
      columns: [table.materialId],
      foreignColumns: [studyMaterials.id],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
  ],
);

export const studyRecommendationRuns = mysqlTable(
  "study_recommendation_runs",
  {
    id: unsignedInt("id").primaryKey().autoincrement(),
    reportId: binaryKey("report_id", { length: 128 }).notNull(),
    generatedAt: studyDate("generated_at").notNull(),
    committedAt: studyDate("committed_at").notNull(),
    requestHash: binaryHash("request_hash").notNull(),
    historyVersion: unsignedInt("history_version").notNull(), // 이 실행을 저장했을 때의 이력 버전
    origin: varchar("origin", { length: 8 }).notNull(), // 'live' | 'import'
  },
  (table) => [
    uniqueIndex("study_recommendation_runs_report_id_unique").on(table.reportId),
  ],
);

// 소유자마다 한 행. 추천과 가져오기의 모든 저장이 이 행을 잠근다. 처음 쓸 때 Repository 가 만든다.
export const studyRecommendationControl = mysqlTable(
  "study_recommendation_control",
  {
    ownerKey: binaryKey("owner_key", { length: 128 }).primaryKey(),
    historyVersion: unsignedInt("history_version").notNull(),
    latestRunId: unsignedInt("latest_run_id"),
  },
  (table) => [
    foreignKey({
      name: "study_control_latest_run_fk",
      columns: [table.latestRunId],
      foreignColumns: [studyRecommendationRuns.id],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
  ],
);

export const studyRecommendationTopics = mysqlTable(
  "study_recommendation_topics",
  {
    id: unsignedInt("id").primaryKey().autoincrement(),
    runId: unsignedInt("run_id").notNull(),
    position: unsignedInt("position").notNull(),
    topicKey: binaryKey("topic_key", { length: 128 }).notNull(),
    title: varchar("title", { length: 300 }).notNull(),
    careerQuestion: varchar("career_question", { length: 300 }),
  },
  (table) => [
    uniqueIndex("study_recommendation_topics_id_run_unique").on(
      table.id,
      table.runId,
    ),
    uniqueIndex("study_recommendation_topics_run_key_unique").on(
      table.runId,
      table.topicKey,
    ),
    uniqueIndex("study_recommendation_topics_run_position_unique").on(
      table.runId,
      table.position,
    ),
    foreignKey({
      name: "study_topics_run_fk",
      columns: [table.runId],
      foreignColumns: [studyRecommendationRuns.id],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
  ],
);

// 추천한 자료. title 과 canonicalUrl 은 추천 당시 값이라 자료가 바뀌어도 고치지 않는다.
// summary, reason, careerValue 의 NULL 은 과거 이력을 가져올 때만 허용하고 새 추천에서는 필수다.
export const studyRecommendationItems = mysqlTable(
  "study_recommendation_items",
  {
    id: unsignedInt("id").primaryKey().autoincrement(),
    runId: unsignedInt("run_id").notNull(),
    topicId: unsignedInt("topic_id").notNull(),
    position: unsignedInt("position").notNull(),
    materialId: unsignedInt("material_id").notNull(),
    title: varchar("title", { length: 500 }).notNull(),
    canonicalUrl: varchar("canonical_url", { length: 2048 }).notNull(),
    summary: varchar("summary", { length: 300 }),
    reason: varchar("reason", { length: 300 }),
    careerValue: varchar("career_value", { length: 32 }),
  },
  (table) => [
    // 주제와 항목이 같은 실행에 속하는지 함께 검사한다.
    foreignKey({
      name: "study_recommendation_items_topic_run_fk",
      columns: [table.topicId, table.runId],
      foreignColumns: [studyRecommendationTopics.id, studyRecommendationTopics.runId],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
    foreignKey({
      name: "study_items_run_fk",
      columns: [table.runId],
      foreignColumns: [studyRecommendationRuns.id],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
    foreignKey({
      name: "study_items_material_fk",
      columns: [table.materialId],
      foreignColumns: [studyMaterials.id],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
    uniqueIndex("study_recommendation_items_run_material_unique").on(
      table.runId,
      table.materialId,
    ),
    uniqueIndex("study_recommendation_items_topic_position_unique").on(
      table.topicId,
      table.position,
    ),
  ],
);

// 새 추천의 중복을 막는 누적 집합. 과거 리포트에 같은 자료가 반복된 이력과는 따로 둔다.
export const studyRecommendedMaterials = mysqlTable(
  "study_recommended_materials",
  {
    ownerKey: binaryKey("owner_key", { length: 128 }).notNull(),
    materialId: unsignedInt("material_id").notNull(),
    firstRunId: unsignedInt("first_run_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerKey, table.materialId] }),
    foreignKey({
      name: "study_recommended_material_fk",
      columns: [table.materialId],
      foreignColumns: [studyMaterials.id],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
    foreignKey({
      name: "study_recommended_first_run_fk",
      columns: [table.firstRunId],
      foreignColumns: [studyRecommendationRuns.id],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
  ],
);

export const studyPublications = mysqlTable(
  "study_publications",
  {
    id: unsignedInt("id").primaryKey().autoincrement(),
    runId: unsignedInt("run_id").notNull(),
    channel: binaryKey("channel", { length: 128 }).notNull(),
    publishedAt: studyDate("published_at").notNull(),
    externalId: binaryKey("external_id", { length: 128 }).notNull(),
    url: varchar("url", { length: 2048 }),
    requestHash: binaryHash("request_hash").notNull(),
  },
  (table) => [
    uniqueIndex("study_publications_run_channel_external_unique").on(
      table.runId,
      table.channel,
      table.externalId,
    ),
    foreignKey({
      name: "study_publications_run_fk",
      columns: [table.runId],
      foreignColumns: [studyRecommendationRuns.id],
    })
      .onDelete("restrict")
      .onUpdate("restrict"),
  ],
);

// 같은 요청을 다시 받았을 때 돌려줄 응답. 만료하거나 지우지 않는다.
export const studyRequestReceipts = mysqlTable(
  "study_request_receipts",
  {
    operation: varchar("operation", { length: 16 }).notNull(), // 'ingestion' | 'publication' | 'import'
    requestKey: binaryKey("request_key", { length: 128 }).notNull(),
    requestHash: binaryHash("request_hash").notNull(),
    response: json("response").$type<Record<string, unknown>>().notNull(),
    createdAt: studyDate("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.operation, table.requestKey] })],
);

export type StudySource = typeof studySources.$inferSelect;
export type NewStudySource = typeof studySources.$inferInsert;
export type StudySourceCursor = typeof studySourceCursors.$inferSelect;
export type NewStudySourceCursor = typeof studySourceCursors.$inferInsert;
export type StudyMaterial = typeof studyMaterials.$inferSelect;
export type NewStudyMaterial = typeof studyMaterials.$inferInsert;
export type StudyMaterialSource = typeof studyMaterialSources.$inferSelect;
export type NewStudyMaterialSource = typeof studyMaterialSources.$inferInsert;
export type StudyMaterialTag = typeof studyMaterialTags.$inferSelect;
export type NewStudyMaterialTag = typeof studyMaterialTags.$inferInsert;
export type StudyMaterialState = typeof studyMaterialStates.$inferSelect;
export type NewStudyMaterialState = typeof studyMaterialStates.$inferInsert;
export type StudyRecommendationControl = typeof studyRecommendationControl.$inferSelect;
export type NewStudyRecommendationControl = typeof studyRecommendationControl.$inferInsert;
export type StudyRecommendationRun = typeof studyRecommendationRuns.$inferSelect;
export type NewStudyRecommendationRun = typeof studyRecommendationRuns.$inferInsert;
export type StudyRecommendationTopic = typeof studyRecommendationTopics.$inferSelect;
export type NewStudyRecommendationTopic = typeof studyRecommendationTopics.$inferInsert;
export type StudyRecommendationItem = typeof studyRecommendationItems.$inferSelect;
export type NewStudyRecommendationItem = typeof studyRecommendationItems.$inferInsert;
export type StudyRecommendedMaterial = typeof studyRecommendedMaterials.$inferSelect;
export type NewStudyRecommendedMaterial = typeof studyRecommendedMaterials.$inferInsert;
export type StudyPublication = typeof studyPublications.$inferSelect;
export type NewStudyPublication = typeof studyPublications.$inferInsert;
export type StudyRequestReceipt = typeof studyRequestReceipts.$inferSelect;
export type NewStudyRequestReceipt = typeof studyRequestReceipts.$inferInsert;
