import constants from "next/constants.js";
import prepareCardImages from "./scripts/prepare-card-images.cjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/admin/creator/api": ["./public/deck-icons/*.webp", "./public/classicon/*.png"]
  },
  logging: { incomingRequests: { ignore: [/^\/auth\/confirm(?:[/?]|$)/i] } }
};

export default function config(phase) {
  if (phase === constants.PHASE_PRODUCTION_BUILD || phase === constants.PHASE_DEVELOPMENT_SERVER) {
    prepareCardImages();
  }
  return nextConfig;
}
