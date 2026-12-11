import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  trailingSlash: true,
  transpilePackages: ["@zeemarkt/catalog-data", "@zeemarkt/media-agency"],
};

export default nextConfig;
