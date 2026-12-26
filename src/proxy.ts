import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/middleware/rateLimit";
import { rejectMalformedServerAction } from "@/middleware/serverAction";

export function proxy(request: NextRequest) {
  const limitResponse = rateLimit(request);
  if (limitResponse) return limitResponse;

  // 모양이 틀린 서버 액션 요청은 Next 에 넘기지 않고 거절한다.
  const rejectResponse = rejectMalformedServerAction(request);
  if (rejectResponse) return rejectResponse;

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/posts/:path*",
    "/((?!_next/static|_next/image|_next/data|api/|favicon|logo|fonts/|sitemap\\.xml|robots\\.txt|ads\\.txt|manifest\\.json|.*\\.(?:png|jpg|jpeg|svg|ico|webp|gif|css|js|map)$).*)",
  ],
};
