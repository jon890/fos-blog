import { OG_HEIGHT, OG_WIDTH } from "@/lib/og";
import { renderSiteImage } from "@/lib/og/site-image";
import { SITE } from "@/lib/site";

export const runtime = "nodejs";
export const revalidate = 60;
export const size = { width: OG_WIDTH, height: OG_HEIGHT };
export const contentType = "image/png";
export const alt = SITE.title;

// 그리지 못하면 잡지 않고 던진다. 앞서 만든 이미지가 있으면 그대로 나간다.
export default function HomeOgImage() {
  return renderSiteImage();
}
