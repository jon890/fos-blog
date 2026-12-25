/** XML 1.0 에 쓸 수 없는 글자. 이스케이프해도 허용되지 않고, 하나만 있어도 문서 전체를 읽지 못한다. */
const INVALID_XML_CHARACTER_RE = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

export function escapeXml(unsafe: string): string {
  return unsafe.replace(INVALID_XML_CHARACTER_RE, "").replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      case "'":
        return "&apos;";
      case '"':
        return "&quot;";
      default:
        return c;
    }
  });
}
