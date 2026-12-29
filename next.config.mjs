import constants from "next/constants.js";
import prepareCardImages from "./scripts/prepare-card-images.cjs";
import prepareRecipeArt from "./scripts/prepare-recipe-art.cjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  logging: { incomingRequests: { ignore: [/^\/auth\/confirm(?:[/?]|$)/i] } }
};

export default async function config(phase) {
  if (phase === constants.PHASE_PRODUCTION_BUILD || phase === constants.PHASE_DEVELOPMENT_SERVER) {
    prepareCardImages();
    await prepareRecipeArt();
  }
  return nextConfig;
}
