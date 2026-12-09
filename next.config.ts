import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Imágenes subidas desde el panel (Supabase Storage)
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
  },
  poweredByHeader: false,
  // App "Mi plan" (planificación de alumnos): página estática en public/mi-plan/
  async rewrites() {
    return [{ source: "/mi-plan", destination: "/mi-plan/index.html" }];
  },
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
