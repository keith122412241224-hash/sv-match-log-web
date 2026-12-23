"""Refresh the Japanese card search index from local Deck Portal list responses.

python scripts/build-card-index.py /path/to/snapshot --as-of YYYY-MM-DD
Supply first.json (all classes/costs, no format, no tokens) and token{offset}.json
(same filters with tokens included, at offsets 0, 30, ...). Use one snapshot,
with its verification date in JST. Do not commit source responses.
"""
import argparse
from datetime import date
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

OUTPUT = Path(__file__).resolve().parents[1] / "src/data/card-index.json"
# The API detail type differs from the filter IDs. Both amulet variants share a filter.
KIND = {1: 1, 4: 2, 2: 3, 3: 3}
RUBY = re.compile(r"<ruby\b[^>]*>([^<>]+)<rt>([^<>]+)</rt></ruby>")
TAG = re.compile(r"<color=Keyword>([^<>]+)</color>")
FORMAT = re.compile(r"<(?:color=Keyword|/color|/?s?ev|ridx=\d+|/ridx)>")
EFFECT_NAMES = {1: "クレスト", 2: "結晶", 3: "アクセラレート", 4: "信仰"}
PAGE = 30


def check(ok, message):
    if not ok:
        raise ValueError(message)


def integer(value, low=0, high=999):
    check(type(value) is int and low <= value <= high, f"Expected integer in {low}..{high}")
    return value


def flag(value):
    check(type(value) is bool, "Expected boolean")
    return value


def label(value):
    check(isinstance(value, str) and 0 < len(value.strip()) <= 160
          and value.isprintable() and not re.search(r"[<>]", value), "Invalid display string")
    return value


def page(path):
    response = json.loads(path.read_text(encoding="utf-8"))
    data = response["data"]
    check(response["data_headers"]["result_code"] == 1 and data["result_error_code"] in (None, 0),
          f"Portal reported an error in {path.name}")
    integer(data["count"], 1, 100_000)
    check(isinstance(data["sort_card_id_list"], list), f"Missing IDs in {path.name}")
    return data


def ability_text(stage):
    raw = stage["skill_text"]
    check(isinstance(raw, str), "Missing ability text")
    # Retain the numbered choices and evolution conditions inside the tags.
    # A rule starts a new paragraph, while ordinary line breaks stay in place.
    text = FORMAT.sub("", raw.replace("\r\n", "\n"))
    text = re.sub(r"\n?<hr>\n?", "\n\n", text).strip()
    check(not re.search(r"[<>]", text) and all(ch in "\n\u3000" or ch.isprintable() for ch in text),
          "Unrecognized formatting in ability text")
    check(not raw or text, "Ability text lost during normalization")
    return text


def abilities(common, evo):
    text = ability_text(common)
    evolved = None if evo == [] else ability_text(evo)
    return {"ability": text, "evolvedAbility": evolved if evolved != text else None}


def starter_variant(c):
    if not flag(c["is_starter_ability_changed"]):
        return None
    other = c["starter_card"]
    check(other["name"] == c["name"] and other["type"] == c["type"] and other["class"] == c["class"],
          "Mismatched starter card")
    return {"cost": integer(other["cost"]), "atk": integer(other["atk"]), "life": integer(other["life"]),
            **abilities(other, other["evo"])}


def project(data, card_id, packs, tribes, skills):
    detail = data["card_details"][str(card_id)]
    c = detail["common"]
    check(integer(c["card_id"], 1, 2**53 - 1) == card_id, "Card ID mismatch")
    name, ruby = label(c["name"]), c["name_ruby"]
    check(RUBY.sub(r"\1", ruby) == name, f"Name and reading mismatch for {card_id}")
    reading = label(RUBY.sub(r"\2", ruby))
    pack = integer(c["card_set_id"], 1, 999999)
    token = flag(c["is_token"])
    check(str(pack) in packs and (pack == 90000) == token, f"Unknown pack for {card_id}")
    check(isinstance(c["tribes"], list), f"Missing tribes for {card_id}")
    traits = [label(tribes[str(t)]) for t in c["tribes"] if integer(t) != 0]
    # Keep keyword matching independent of the display text and starter variant.
    stages = [c] if detail["evo"] == [] else [c, detail["evo"]]
    # The Portal stores crest, crystallize, accelerate and faith separately.
    # Only follow IDs that are explicitly associated with this printing.
    effect_ids = data["cards"].get(str(card_id), {}).get("specific_effect_card_ids", [])
    check(isinstance(effect_ids, list) and len(effect_ids) == len(set(effect_ids)),
          f"Invalid effect IDs for {card_id}")
    effects = []
    for effect_id in effect_ids:
        key = str(integer(effect_id, 1, 2**53 - 1))
        effect = data["specific_effect_card_info"][key]
        title = EFFECT_NAMES[integer(effect["specific_effect_type"], 1, 4)]
        text = ability_text(effect)
        check(text, f"Missing effect text for {card_id}")
        effects.append({"name": title, "cost": integer(effect["cost"]), "ability": text})
        stages.append(effect)
    words = (w for stage in stages for w in TAG.findall(stage["skill_text"]) if w in skills)
    keywords = list(dict.fromkeys(words))
    for effect in effects:
        if effect["name"] not in keywords:
            keywords.append(effect["name"])
    plain = re.sub(r"<[^>]*>", "", "\n".join(s["skill_text"] for s in stages))
    for title in ("クレスト", "結晶"):
        check(f"『{title}：" not in plain or any(e["name"] == title for e in effects),
              f"Missing {title} for {card_id}")
    for term in skills:
        if term in plain and not any(term in keyword for keyword in keywords):
            keywords.append(term)
    return {
        "id": card_id, "name": name, "reading": reading, "leader": integer(c["class"], 0, 7),
        "cost": integer(c["cost"]), "kind": KIND[integer(c["type"], 1, 4)],
        "rarity": integer(c["rarity"], 1, 4), "pack": pack,
        "atk": integer(c["atk"]), "life": integer(c["life"]),
        "rotation": flag(c["is_include_rotation"]), "token": token, "tribes": traits,
        "keywords": keywords, **abilities(c, detail["evo"]), "starter": starter_variant(c),
        **({"effects": effects} if effects else {}),
    }


def build(source, as_of):
    first = page(source / "first.json")
    packs = {k: label(v) for k, v in sorted(first["card_set_names"].items())}
    check(all(re.fullmatch(r"[1-9][0-9]{0,5}", k) for k in packs), "Invalid pack ID")
    packs["90000"] = "トークン"
    skills = {label(v) for v in first["skill_names"].values() if v}
    skills.update(("スペルブースト", "回復", "破壊", "消滅", "引く", "手札に戻す", "捨てる", "ダメージ"))
    skills = sorted(skills, key=lambda word: (-len(word), word))
    total = page(source / "token0.json")["count"]
    cards, seen = [], set()
    for offset in range(0, total, PAGE):
        data = page(source / f"token{offset}.json")
        ids = data["sort_card_id_list"]
        check(data["count"] == total and len(ids) == min(PAGE, total - offset),
              f"Incorrect page size or changed total at offset {offset}")
        check(all(data[k] == first[k] for k in ("card_set_names", "tribe_names", "skill_names")),
              f"Changed dictionaries at offset {offset}")
        for card_id in ids:
            integer(card_id, 1, 2**53 - 1)
            check(card_id not in seen, f"Duplicate card ID {card_id}")
            seen.add(card_id)
            cards.append(project(data, card_id, packs, first["tribe_names"], skills))
    standard = [card["id"] for card in cards if not card["token"]]
    check(len(standard) == first["count"] and standard[:PAGE] == first["sort_card_id_list"],
          "Non-token count or first-page IDs differ from the standard listing")
    return {"asOf": as_of.isoformat(), "packs": packs, "cards": cards}


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--as-of", required=True, type=date.fromisoformat)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    index = build(args.source, args.as_of)
    output = args.output
    output.parent.mkdir(parents=True, exist_ok=True)
    # Keep each record on one line for review. Publish only after all checks pass.
    cards = index.pop("cards")
    payload = compact(index)[:-1] + ',"cards":[' + ",\n".join(map(compact, cards)) + "]}"
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=output.parent, delete=False) as tmp:
        tmp.write(payload + "\n")
    staged = Path(tmp.name)
    staged.chmod(0o644)
    staged.replace(output)
    print(f"{len(cards)} cards including {sum(c['token'] for c in cards)} tokens")


if __name__ == "__main__":
    main()
