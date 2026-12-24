import type { NextConfig } from "next";
import "./src/env"; // 빌드 시 환경변수 검증

const nextConfig: NextConfig = {
  output: 'standalone',
  async headers() {
    const privateHeaders = ['/admin/:path*', '/api/auth/:path*', '/api/study/:path*'].map((source) => ({
      source,
      headers: [
        { key: 'Cache-Control', value: 'private, no-store' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      ],
    }));
    // 파일 이름에 내용 해시가 있어 바뀌면 주소도 바뀐다. 이름을 만드는 곳은 scripts/build-web-fonts.py 다.
    const fontHeaders = {
      source: '/fonts/web/:path*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    };
    return [...privateHeaders, fontHeaders];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'raw.githubusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'github.com',
      },
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
      },
    ],
  },
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
};

export default nextConfig;
