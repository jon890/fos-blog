import type { Metadata } from "next";
import { describe, expect, it, vi } from "vitest";
import { PAGES, SITE } from "@/lib/site";
import { TOPICS } from "@/lib/category-meta";

const repositories = vi.hoisted(() => ({
  folder: { getFolderContents: vi.fn(), getReadmeMentionSources: vi.fn(async () => []) },
  post: {
    getCrossCategoryPosts: vi.fn(),
    getPostsBySeries: vi.fn(),
    getAllPostsForList: vi.fn(async () => []),
    getContentsByPaths: vi.fn(async () => []),
  },
  glossary: { countTerms: vi.fn(async () => 1) },
}));
const feed = vi.hoisted(() => ({ getRecentForFeedLite: vi.fn(async () => []) }));

vi.mock("server-only", () => ({}));
// 메타데이터에는 필요 없고 불러오는 데 몇 초가 걸린다
vi.mock("@/components/MarkdownRenderer", () => ({ MarkdownRenderer: () => null }));
vi.mock("@/infra/db/repositories", () => ({ getRepositories: () => repositories }));
vi.mock("@/services", () => ({ createDefaultRSSService: () => feed, createGlossaryService: vi.fn() }));

import { metadata as about } from "./(blog)/about/page";
import { metadata as categories } from "./(blog)/categories/page";
import { generateMetadata as categoryMetadata } from "./(blog)/category/[...path]/page";
import { metadata as contact } from "./(blog)/contact/page";
import { generateMetadata as glossaryMetadata } from "./(blog)/glossary/page";
import { metadata as latest } from "./(blog)/posts/latest/page";
import { metadata as popular } from "./(blog)/posts/popular/page";
import { metadata as privacy } from "./(blog)/privacy/page";
import { metadata as series } from "./(blog)/series/page";
import { GET as getRss } from "./rss.xml/route";

const url = "https://blog.fosworld.co.kr";

const pages: [string, Metadata | (() => Promise<Metadata>), { title: string; description: string }, string][] = [
  ["주제 목록", categories, PAGES.topics, "/categories"],
  ["시리즈 목록", series, PAGES.series, "/series"],
  ["용어 사전", glossaryMetadata, PAGES.glossary, "/glossary"],
  ["소개", about, PAGES.about, "/about"],
  ["연락처", contact, PAGES.contact, "/contact"],
  ["개인정보처리방침", privacy, PAGES.privacy, "/privacy"],
];

describe("화면별 메타데이터", () => {
  it.each(pages)("%s 화면의 검색 결과와 공유 문구가 같고 주소는 그대로다", async (_, source, copy, path) => {
    const metadata = typeof source === "function" ? await source() : source;
    expect(metadata.title).toBe(copy.title);
    expect(metadata.description).toBe(copy.description);
    expect(metadata.openGraph).toMatchObject({
      title: `${copy.title} | ${SITE.name}`,
      description: copy.description,
      url: `${url}${path}`,
    });
    expect(metadata.alternates?.canonical).toBe(`${url}${path}`);
  });

  it("용어 사전은 용어가 있으면 색인하고, 하나도 없으면 색인에서 뺀다", async () => {
    expect((await glossaryMetadata()).robots).toBeUndefined();
    repositories.glossary.countTerms.mockResolvedValueOnce(0);
    expect((await glossaryMetadata()).robots).toEqual({ index: false, follow: true });
  });

  it("용어 수 조회가 실패하면 색인에서 빼지 않고 오류를 던진다", async () => {
    repositories.glossary.countTerms.mockRejectedValueOnce(new Error("db down"));
    await expect(glossaryMetadata()).rejects.toThrow("db down");
  });

  it("최신 글과 인기 글은 색인에서 빠진 채로 있고 canonical 은 홈이 아니라 자기 주소를 가리킨다", () => {
    const robots = { index: false, follow: true };
    expect(latest).toEqual({ ...PAGES.latest, robots, alternates: { canonical: `${url}/posts/latest` } });
    expect(popular).toEqual({ ...PAGES.popular, robots, alternates: { canonical: `${url}/posts/popular` } });
  });

  it.each([
    [["database"], TOPICS.database.name, TOPICS.database.description],
    [["ai"], TOPICS.AI.name, TOPICS.AI.description],
    [["database", "mysql"], "mysql", "database > mysql 폴더의 모든 글을 확인하세요."],
    [["network"], "network", "network 폴더의 모든 글을 확인하세요."],
  ])("주제 화면 %j 의 제목은 %s 다", async (path, title, description) => {
    repositories.folder.getFolderContents.mockResolvedValue({ folders: [], posts: [{ path: "a" }], readme: null });
    repositories.post.getCrossCategoryPosts.mockResolvedValue([]);
    const metadata = await categoryMetadata({ params: Promise.resolve({ path }) });
    expect(metadata.title).toBe(title);
    expect(metadata.description).toBe(description);
    expect(metadata.openGraph).toMatchObject({ title: `${title} | ${SITE.name}`, description });
  });

  it("RSS 의 제목과 설명이 사이트 문구와 같고 주소는 그대로다", async () => {
    const xml = await (await getRss()).text();
    expect(xml).toContain(`<title>${SITE.name}</title>`);
    expect(xml).toContain(`<description>${SITE.description}</description>`);
    expect(xml).toContain(`<link>${url}</link>`);
    expect(xml).toContain(`href="${url}/rss.xml"`);
  });
});
