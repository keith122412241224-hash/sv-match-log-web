import { redirect } from "next/navigation";
import { requireCreatorPage } from "@/lib/creator/server";

export default async function LegacyPage() {
  await requireCreatorPage();
  redirect("/admin/creator?view=correlation");
}
