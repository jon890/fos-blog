#!/usr/bin/env node
// 배포된 블로그가 검색 엔진과 생성형 답변에 읽힐 수 있는지 실제 응답으로 잰다.
//
// 사용법:
//   node check_site.mts --site https://blog.example.com [--moved <파일.json>] [--json <저장할 파일>] [--limit <페이지 수>] [--all]
//
//   --moved  {"옛 글 경로": "지금 글 경로"} 표. 옛 주소가 지금 주소로 영구 이동하는지 본다
//   --json   결과를 파일로도 남긴다. 다음 측정과 견줄 때 쓴다
//   --limit  sitemap 의 앞에서부터 이만큼만 연다. 시험할 때 쓴다
//   --all    같은 문제를 줄이지 않고 모두 낸다. 기본은 항목마다 다섯 줄이다
//
// sitemap 의 모든 주소를 네 개씩 연다. 방문 수를 늘리지 않는다(방문은 브라우저의 스크립트가 센다).
// 항목과 이유가 같은 문제를 묶어 `FAIL <항목> <건수> <이유>` 와 주소를 내고, 끝에 `SUMMARY` 한 줄을 낸다.
//
// 종료 코드: 0 고칠 것 없음, 1 고칠 것 있음, 2 사용법 오류이거나 사이트를 읽지 못함

import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const CONCURRENCY = 4;
/** 같은 문제에서 보여 줄 주소의 수. */
const SHOWN_URLS = 5;
const TIMEOUT_MS = 20_000;
/** 자바스크립트 없이 받은 HTML 의 본문이 이보다 짧으면 크롤러가 내용을 읽지 못한 것으로 본다. */
const MIN_BODY_CHARS = 200;
/** 검색과 답변의 출처로 쓰는 봇. 학습만 하는 봇(GPTBot, ClaudeBot, Google-Extended)은 막아도 노출이 줄지 않아 넣지 않는다. */
const SEARCH_BOTS = ["Googlebot", "bingbot", "Yeti", "OAI-SearchBot", "Claude-SearchBot", "PerplexityBot"];

export interface Problem {
  check: string;
  url: string;
  why: string;
}

export interface Page {
  url: string;
  status: number;
  location: string | null;
  title: string;
  description: string;
  canonical: string | null;
  noindex: boolean;
  h1Count: number;
  bodyChars: number;
  jsonLd: Record<string, unknown>[];
}

/** robots.txt 의 규칙으로 봇이 경로를 읽을 수 있는지 본다. 가장 긴 규칙이 이기고, 길이가 같으면 허용이 이긴다. */
export function isAllowed(robots: string, bot: string, path: string): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let readingAgents = false;
  for (const line of robots.split("\n")) {
    const [, key, value] = /^\s*([A-Za-z-]+)\s*:\s*([^#]*)/.exec(line) ?? [];
    if (!key) continue;
    const name = key.toLowerCase();
    if (name === "user-agent") {
      if (!readingAgents) groups.push({ agents: [], rules: [] });
      groups.at(-1)?.agents.push(value.trim().toLowerCase());
      readingAgents = true;
    } else if (name === "allow" || name === "disallow") {
      readingAgents = false;
      if (value.trim()) groups.at(-1)?.rules.push({ allow: name === "allow", path: value.trim() });
    }
  }
  const own = groups.filter(({ agents }) => agents.includes(bot.toLowerCase()));
  const rules = (own.length > 0 ? own : groups.filter(({ agents }) => agents.includes("*"))).flatMap(
    (group) => group.rules,
  );
  const matches = (rule: string) =>
    new RegExp(
      `^${rule
        .replace(/[.+?^{}()|[\]\\]/g, "\\$&")
        .replaceAll("*", ".*")
        .replace(/\$$/, "$")}`,
    ).test(path);
  const best = rules
    .filter((rule) => matches(rule.path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return best?.allow ?? true;
}

function decode(text: string): string {
  return text
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function attribute(tag: string, name: string): string | null {
  const found = new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag);
  return found ? decode(found[1]) : null;
}

function metaContent(html: string, name: string): string | null {
  const tag = (html.match(/<meta\b[^>]*>/gi) ?? []).find((meta) => attribute(meta, "name")?.toLowerCase() === name);
  return tag ? attribute(tag, "content") : null;
}

/** 머리와 꼬리는 모든 화면에 같아 본문으로 세지 않는다. */
export function bodyText(html: string): string {
  const main = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(html)?.[1] ?? html;
  return decode(main.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** robotsHeader 는 응답의 `X-Robots-Tag` 다. 메타 태그가 없어도 이 헤더만으로 색인이 막힌다. */
export function readPage(url: string, status: number, location: string | null, html: string, robotsHeader = ""): Page {
  const canonical = (html.match(/<link\b[^>]*>/gi) ?? []).find((link) => attribute(link, "rel") === "canonical");
  const jsonLd = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(
    ([, text]) => {
      try {
        const value: unknown = JSON.parse(text);
        return (Array.isArray(value) ? value : [value]) as Record<string, unknown>[];
      } catch {
        return [{ "@type": "깨진 JSON" }];
      }
    },
  );
  return {
    url,
    status,
    location,
    title: decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "").trim(),
    description: (metaContent(html, "description") ?? "").trim(),
    canonical: canonical ? attribute(canonical, "href") : null,
    noindex: /\b(noindex|none)\b/i.test(`${metaContent(html, "robots") ?? ""} ${robotsHeader}`),
    h1Count: (html.match(/<h1\b/gi) ?? []).length,
    bodyChars: bodyText(html).length,
    jsonLd,
  };
}

function sameUrl(a: string, b: string): boolean {
  const normal = (url: string) => {
    const { origin, pathname } = new URL(url);
    return `${origin}${decodeURIComponent(pathname).replace(/\/$/, "")}`;
  };
  return normal(a) === normal(b);
}

const REQUIRED_ARTICLE = ["headline", "datePublished", "dateModified", "author", "image"];

/** sitemap 에 든 화면 하나의 문제. sitemap 은 색인해 달라는 목록이라 여기 든 화면은 모두 색인될 수 있어야 한다. */
export function pageProblems(page: Page): Problem[] {
  const found: Problem[] = [];
  const add = (check: string, why: string) => found.push({ check, url: page.url, why });
  if (page.status !== 200) {
    add("status", `sitemap 의 주소가 ${page.status} 로 답한다`);
    return found;
  }
  if (page.noindex) add("noindex", "sitemap 에 있는데 noindex 다");
  if (!page.canonical) add("canonical", "canonical 이 없다");
  else if (!sameUrl(page.canonical, page.url)) add("canonical", `다른 주소를 가리킨다: ${page.canonical}`);
  if (!page.title) add("title", "제목이 없다");
  if (!page.description) add("description", "설명이 없다");
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(page.description)) add("description", "설명에 메일 주소가 보인다");
  if (page.h1Count !== 1) add("h1", `h1 이 ${page.h1Count}개다`);
  if (page.bodyChars < MIN_BODY_CHARS) add("body", `자바스크립트 없이 읽히는 본문이 ${page.bodyChars}자다`);
  if (page.jsonLd.some((item) => item["@type"] === "깨진 JSON")) add("json-ld", "읽지 못하는 구조화 데이터가 있다");
  if (new URL(page.url).pathname.startsWith("/posts/")) {
    const article = page.jsonLd.find((item) => /Article|BlogPosting/.test(String(item["@type"])));
    if (!article) add("json-ld", "글인데 Article 이 없다");
    else {
      const isEmpty = (value: unknown) => value == null || value === "" || (Array.isArray(value) && value.length === 0);
      const missing = REQUIRED_ARTICLE.filter((key) => isEmpty(article[key]));
      if (missing.length > 0) add("json-ld", `Article 에 빈 칸이 있다: ${missing.join(", ")}`);
    }
  }
  return found;
}

/** 제목이나 설명이 똑같은 화면들. 검색 결과에서 서로 구별되지 않는다. */
export function duplicateProblems(pages: Page[]): Problem[] {
  return (["title", "description"] as const).flatMap((key) => {
    const byValue = Map.groupBy(
      pages.filter((page) => page.status === 200 && page[key]),
      (page) => page[key],
    );
    return [...byValue.values()]
      .filter((group) => group.length > 1)
      .map((group) => ({
        check: `중복 ${key}`,
        url: group[0].url,
        why: `같은 값인 화면 ${group.length}개: ${group
          .slice(1, 4)
          .map(({ url }) => url)
          .join(" ")}`,
      }));
  });
}

/** robots.txt 가 검색 봇에게 막은 주소. 색인해 달라는 주소와 화면을 그리는 파일을 넘긴다. */
export function blockedProblems(robots: string, urls: string[]): Problem[] {
  return urls.flatMap((url) => {
    const { pathname, search } = new URL(url);
    const blocked = SEARCH_BOTS.filter((bot) => !isAllowed(robots, bot, `${pathname}${search}`));
    return blocked.length > 0 ? [{ check: "robots", url, why: `robots.txt 가 막는다: ${blocked.join(", ")}` }] : [];
  });
}

async function get(url: string, userAgent = "Mozilla/5.0 (compatible; search-visibility-check)") {
  const response = await fetch(url, {
    redirect: "manual",
    headers: { "user-agent": userAgent, accept: "text/html,*/*" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return {
    status: response.status,
    location: response.headers.get("location"),
    robotsHeader: response.headers.get("x-robots-tag") ?? "",
    text: await response.text(),
  };
}

async function eachLimited<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await work(items[index]);
      }
    }),
  );
  return results;
}

async function checkMoved(site: string, moved: Record<string, string>): Promise<Problem[]> {
  const address = (path: string) => `${site}/posts/${path.split("/").map(encodeURIComponent).join("/")}`;
  const results = await eachLimited(Object.entries(moved), async ([from, to]) => {
    const { status, location } = await get(address(from));
    const permanent = status === 301 || status === 308;
    if (permanent && location && sameUrl(new URL(location, site).href, address(to))) return null;
    return {
      check: "옛 주소",
      url: address(from),
      why: `${status} ${location ?? ""} 로 답한다. ${to} 로 영구 이동해야 한다`,
    };
  });
  return results.filter((problem) => problem !== null);
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      site: { type: "string" },
      moved: { type: "string" },
      json: { type: "string" },
      limit: { type: "string" },
      all: { type: "boolean" },
    },
  });
  if (!values.site) {
    console.error(
      "사용법: node check_site.mts --site https://blog.example.com [--moved 파일] [--json 파일] [--limit 수] [--all]",
    );
    return 2;
  }
  const site = new URL(values.site).origin;
  const problems: Problem[] = [];

  const robots = await get(`${site}/robots.txt`);
  const sitemap = await get(`${site}/sitemap.xml`);
  if (robots.status !== 200 || sitemap.status !== 200) {
    console.error(`robots.txt ${robots.status}, sitemap.xml ${sitemap.status}. 사이트를 읽지 못했다.`);
    return 2;
  }
  if (!/^\s*sitemap\s*:/im.test(robots.text))
    problems.push({ check: "robots", url: `${site}/robots.txt`, why: "sitemap 주소가 없다" });

  const urls = [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => decode(url.trim()));
  if (urls.length === 0) {
    console.error("sitemap.xml 에 주소가 없다.");
    return 2;
  }
  problems.push(...blockedProblems(robots.text, [`${site}/_next/static/a.js`, ...urls]));
  const targets = values.limit ? urls.slice(0, Number(values.limit)) : urls;
  const pages = await eachLimited(targets, async (url) => {
    const { status, location, text, robotsHeader } = await get(url);
    return readPage(url, status, location, text, robotsHeader);
  });
  problems.push(...pages.flatMap(pageProblems), ...duplicateProblems(pages));

  // 봇 이름으로 받아도 같은 본문이 오는지 글 하나로 본다. 실제 봇의 IP 가 막히는지는 서버 로그로만 안다.
  const sample = pages.find((page) => page.status === 200 && page.url.includes("/posts/"));
  for (const bot of sample ? SEARCH_BOTS : []) {
    const { status, text } = await get(sample!.url, `Mozilla/5.0 (compatible; ${bot}/1.0)`);
    const chars = bodyText(text).length;
    if (status !== 200 || chars < sample!.bodyChars * 0.9)
      problems.push({ check: "봇 응답", url: sample!.url, why: `${bot} 이름으로 받으면 ${status}, 본문 ${chars}자다` });
  }
  if (values.moved)
    problems.push(
      ...(await checkMoved(site, JSON.parse(readFileSync(values.moved, "utf8")) as Record<string, string>)),
    );

  for (const group of Map.groupBy(problems, ({ check, why }) => `${check} ${why}`).values()) {
    const shown = values.all ? group : group.slice(0, SHOWN_URLS);
    console.log(`FAIL ${group[0].check} ${group.length}건 ${group[0].why}`);
    for (const { url } of shown) console.log(`  ${decodeURI(url)}`);
    if (group.length > shown.length) console.log(`  그 밖에 ${group.length - shown.length}건. --all 로 모두 본다`);
  }
  const posts = pages.filter((page) => new URL(page.url).pathname.startsWith("/posts/")).length;
  console.log(
    `SUMMARY 주소 ${urls.length}개 가운데 ${pages.length}개 확인(글 ${posts}개), 고칠 것 ${problems.length}건`,
  );
  if (values.json)
    writeFileSync(
      values.json,
      `${JSON.stringify({ measuredAt: new Date().toISOString(), site, sitemap: urls.length, posts, problems }, null, 2)}\n`,
    );
  return problems.length > 0 ? 1 : 0;
}

if (import.meta.main) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 2;
    },
  );
}
