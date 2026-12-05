import { permanentRedirect } from "next/navigation";

export default function TierPage() {
  permanentRedirect("/?view=tier#public-tier-heading");
}
