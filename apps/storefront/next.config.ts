import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "export",\n  trailingSlash: true,
  transpilePackages: ["@zeemarkt/catalog-data"],
};

export default nextConfig;
