import { permanentRedirect } from "next/navigation";

export default function DeckGuideIndex() {
  permanentRedirect("/?view=tier#public-tier-heading");
}
