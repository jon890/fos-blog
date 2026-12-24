import { describe, expect, it } from "vitest";
import AppleIcon from "@/app/apple-icon";
import Icon from "@/app/icon";

/** PNG 머리말에 적힌 폭과 높이 */
async function pngSize(response: Response) {
  const png = Buffer.from(await response.arrayBuffer());
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

describe("아이콘", () => {
  it("브라우저 탭은 32px, 홈 화면은 180px PNG 다", async () => {
    expect(await pngSize(Icon())).toEqual([32, 32]);
    expect(await pngSize(AppleIcon())).toEqual([180, 180]);
  });
});
