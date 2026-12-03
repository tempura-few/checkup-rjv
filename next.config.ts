import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // ปิด cacheComponents/partialPrefetching: ชนกับ ClientOnly (server/client ต่างกันโดยออกแบบ)
  // ทำให้ client bootstrap ไม่ทำงาน — ไม่จำเป็นสำหรับ prototype ตัวนี้
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
