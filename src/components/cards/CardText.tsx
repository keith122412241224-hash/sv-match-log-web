import { splitCardNames } from "@/lib/card-mentions";
import { CardMention } from "./CardMention";

// Only plain editorial copy is passed here. Never rewrite existing links,
// deck labels, video embeds, image alt attributes or stored article data.
export function CardText({ children }: { children: string }) {
  return splitCardNames(children).map((part, i) => typeof part === "string"
    ? part : <CardMention key={i} label={part.label} ids={part.ids} />);
}
