import type { NextConfig } from "next";

const emptyBrowserModule = "./lib/empty-browser-module.ts";

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: {
    resolveAlias: {
      fs: { browser: emptyBrowserModule },
      path: { browser: emptyBrowserModule },
      crypto: { browser: emptyBrowserModule },
      process: { browser: emptyBrowserModule },
    },
  },
};

export default config;
