import { describe, expect, it } from "vitest";
import { getTestDatabaseUrl } from "./test-utils";

describe("격리 DB 설정", () => {
  it("기본 단위 테스트는 DB 연결을 사용하지 않는다", () => {
    expect(getTestDatabaseUrl({})).toBeNull();
  });

  it("명시적 DB 검증에는 TEST_DATABASE_URL이 필요하다", () => {
    expect(() => getTestDatabaseUrl({ RUN_DB_TESTS: "1" })).toThrow("TEST_DATABASE_URL");
  });

  it.each([
    "not-a-url",
    "postgres://localhost/fos_blog_test_fixture",
    "mysql://db.example.com/fos_blog_test_fixture",
    "mysql://127.0.0.1/fos_blog",
    "mysql://127.0.0.1/fos_blog_test_",
    "mysql://127.0.0.1/fos_blog_test_fixture?host=db.example.com",
    "mysql://127.0.0.1/fos_blog_test_fixture?socketPath=/tmp/mysql.sock",
    "mysql://127.0.0.1/fos_blog_test_fixture#fragment",
  ])("격리 조건을 벗어난 URL 거절: %s", (url) => {
    expect(() => getTestDatabaseUrl({ RUN_DB_TESTS: "1", TEST_DATABASE_URL: url })).toThrow("TEST_DATABASE_URL");
  });

  it.each(["localhost", "127.0.0.1", "[::1]"])("loopback 호스트 허용: %s", (host) => {
    const url = `mysql://fixture:password@${host}:3306/fos_blog_test_fixture`;
    expect(getTestDatabaseUrl({ RUN_DB_TESTS: "1", TEST_DATABASE_URL: url })).toBe(url);
  });
});
