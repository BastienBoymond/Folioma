/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  transpilePackages: [
    "@folioma/shared-types",
    "@folioma/core",
    "@folioma/api-client",
    "@folioma/bank-sync",
  ],
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
