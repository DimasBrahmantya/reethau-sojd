import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfkit", "@resvg/resvg-js"],
  outputFileTracingIncludes: {
    "/api/export": ["./public/branding/**/*", "./public/fonts/**/*"],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "radix-ui", "@xyflow/react"],
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
};

export default nextConfig;
