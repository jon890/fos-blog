import { renderIcon } from "@/lib/og/icon-image";

export const runtime = "nodejs";

export const size = {
  width: 32,
  height: 32,
};
export const contentType = "image/png";

export default function Icon() {
  return renderIcon(size.width);
}
