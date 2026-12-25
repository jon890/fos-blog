import { permanentRedirect } from "next/navigation";
import { decodePathSegment } from "@/lib/path-utils";

/** 옛 목록 카드의 대체 그림 주소. 이미 공개된 주소라 같은 폴더의 공유 이미지로 보낸다. */
export async function GET(_request: Request, { params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const folder = decodePathSegment(category).split("/").map(encodeURIComponent).join("/");
  permanentRedirect(`/api/og/category/${folder}`);
}
