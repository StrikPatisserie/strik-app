import type { NextConfig } from "next";
import {randomUUID} from 'node:crypto';

// Public release marker, frozen into this build. The fallback also supports
// deployments where provider system variables are disabled.
const productionRelease=process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || (process.env.NODE_ENV==='production'?randomUUID():'development');

const packingAssets = ["./public/STRIK_LOGO_2021_BW.png", "./app/oliebollenshop/verdeeliconen.png"];
const nextConfig: NextConfig = {
  env:{NEXT_PUBLIC_STRIK_RELEASE:productionRelease},
  serverExternalPackages: ["@napi-rs/canvas", "pdf-parse", "pdfjs-dist", "heic-decode"],
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  outputFileTracingIncludes: {
    "/api/oliebollenshop/manage": packingAssets,
    "/api/oliebollenshop/avondoverzicht": packingAssets,
    "/api/bakkerij-logistiek/oliebollen": packingAssets,
    "/api/kerstmatrix/import": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", "./node_modules/@napi-rs/canvas-linux-x64-gnu/**/*"],
    "/api/management-weekrapport/cash-it": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", "./node_modules/@napi-rs/canvas-linux-x64-gnu/**/*"],
    "/api/recepturen/import": [
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
    ],
  },
};

export default nextConfig;
