import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { preload } from "react-dom";
import { Toaster } from "sonner";
import "./globals.css";
import { env } from "@/env";
import { ThemeProvider } from "@/components/ThemeProvider";
import { PRELOAD_FONTS } from "./fonts/preload";

// 공개 metadata는 (blog)에서만 적용한다. 미등록 관리자 경로의 루트 404도 색인하지 않는다.
export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  robots: { index: false, follow: false },
  alternates: null,
  openGraph: { images: [] },
  twitter: { images: [] },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  for (const href of PRELOAD_FONTS) {
    preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  }

  return (
    <html lang="ko" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ThemeProvider>{children}</ThemeProvider>
        <Toaster
          position="bottom-center"
          theme="system"
          style={{ "--border-radius": "0" } as CSSProperties}
          toastOptions={{
            classNames: {
              toast: "bg-bg! text-ink! border! border-line!",
              success: "text-link!",
              error: "text-red!",
            },
          }}
        />
      </body>
    </html>
  );
}
