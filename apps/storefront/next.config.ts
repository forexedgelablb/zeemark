import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "export",
  transpilePackages: ["@zeemarkt/catalog-data"],
};

export default nextConfig;
