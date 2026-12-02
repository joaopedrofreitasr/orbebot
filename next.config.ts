import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Indicador do modo dev no topo: embaixo ele cobre a barra de navegação do celular.
  devIndicators: { position: "top-right" },
  cacheComponents: true,
  partialPrefetching: true,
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
