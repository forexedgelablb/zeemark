import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "export",
  trailingSlash: true,
  transpilePackages: ["@zeemarkt/catalog-data", "@zeemarkt/media-agency"],
};

export default nextConfig;
