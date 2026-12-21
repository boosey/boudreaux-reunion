import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Family-tree files are uploaded to a server action on the import page.
    serverActions: { bodySizeLimit: "4mb" },
  },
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
