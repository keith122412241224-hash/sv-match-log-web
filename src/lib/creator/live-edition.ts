import { getEnvironments } from "@/lib/data";
import { selectLiveEnvironment } from "@/lib/environment-selection";
import { publicationFor } from "@/lib/environment-review/workflow";
import { CreatorError, requireCreatorPage } from "./server";
import { reviewSource } from "./review-source";
import type { Edition } from "./live-output";

async function readEdition(client: Awaited<ReturnType<typeof requireCreatorPage>>["client"]) {
  const environments = await getEnvironments("strict");
  if (!environments) throw new CreatorError("対象環境を取得できませんでした。再読み込みしてください。", 503);
  const current = selectLiveEnvironment(environments);
  if (!current) throw new CreatorError("受付中の環境がありません。受付開始後に再読み込みしてください。", 404);
  const { id: environment, expiresAt } = current;
  const edition = await publicationFor(client, environment);
  if (expiresAt !== null && Date.now() >= expiresAt) {
    throw new CreatorError("対象環境が切り替わりました。再読み込みしてください。", 409);
  }
  if (!edition) throw new CreatorError("現在の環境に確定版がありません。総合環境評価の確定後に表示されます。", 404);
  if (edition.payload.snapshot.environmentId !== environment) {
    throw new CreatorError("対象環境と確定版が一致しません。総合環境評価をご確認ください。", 409);
  }
  return { source: reviewSource(edition), expiresAt };
}

export async function confirmedReview(client: Awaited<ReturnType<typeof requireCreatorPage>>["client"]) {
  return (await readEdition(client)).source;
}

// Authorize before reading. Never swap to another edition during a broadcast.
export async function loadEdition(): Promise<Edition> {
  const { client } = await requireCreatorPage();
  try {
    return await readEdition(client);
  } catch (error) {
    return { source: null, error: error instanceof CreatorError ? error.message : "確定版を読み込めませんでした。再読み込みしてください。" };
  }
}
