import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  turbopack: {
    // Pin Turbopack's workspace root to this `web/` package.
    // Without this, Next infers the parent /Users/jchen/package-lock.json as the
    // workspace root, then fails to resolve `tailwindcss` from web/node_modules.
    // `next dev` / `next build` are always invoked from this directory, so cwd is reliable.
    root: path.resolve(process.cwd()),
  },
};

export default nextConfig;
