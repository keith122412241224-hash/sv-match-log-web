import { getEnvironments } from "@/lib/data";
import { selectInitialEnvironmentId } from "@/lib/environment-selection";
import { publicationFor } from "@/lib/environment-review/workflow";
import { CreatorError, requireCreatorPage } from "./server";
import { reviewSource } from "./review-source";
import type { Edition } from "./live-output";

export async function confirmedReview(client: Awaited<ReturnType<typeof requireCreatorPage>>["client"]) {
  const environment = selectInitialEnvironmentId(await getEnvironments());
  if (!environment) throw new CreatorError("対象環境を取得できませんでした。", 503);
  const edition = await publicationFor(client, environment);
  if (!edition) throw new CreatorError("現在の環境に確定版がありません。総合環境評価の確定後に表示されます。", 404);
  if (edition.payload.snapshot.environmentId !== environment) {
    throw new CreatorError("対象環境と確定版が一致しません。総合環境評価をご確認ください。", 409);
  }
  return reviewSource(edition);
}

// Authorize before reading. Keep the edition fixed for the life of this page,
// including when the OBS browser source becomes visible again.
export async function loadEdition(): Promise<Edition> {
  const { client } = await requireCreatorPage();
  try {
    return { source: await confirmedReview(client) };
  } catch (error) {
    return { source: null, error: error instanceof CreatorError ? error.message : "確定版を読み込めませんでした。再読み込みしてください。" };
  }
}
