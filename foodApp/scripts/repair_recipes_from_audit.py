#!/usr/bin/env python3
"""
Mechanical repair of foodApp/data/recipes.js based on the PR #21 audit.

Recovers content that is still present but misplaced/malformed in the JSON:
- numbered / OCR steps spilled into ingredients → steps
- truncated steps completed from spilled lines when possible
- macros.calories recovered from description prefixes like "14g FAT …"
- descriptions that are leaked ingredients or "Ng FAT blurb" cleaned
- S T E P N OCR spacing normalized
- split ingredient fragments / fake "serving):" headers rejoined

Does NOT invent prepTime/cookTime/servings/notes/tags/links without source.
"""

from __future__ import annotations

import json
import re
import sys
from copy import deepcopy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RECIPES_JS = ROOT / "data" / "recipes.js"

STEP_NUM = re.compile(r"^\s*(\d+)\s*[\.\):\]]\s*(.+)$", re.S)
STEP_OCR = re.compile(r"^\s*S\s+T\s+E\s+P\s+(\d+)\s*[\.\):\-]?\s*(.*)$", re.I | re.S)
STEP_OCR_INLINE = re.compile(r"S\s+T\s+E\s+P\s+(\d+)", re.I)
FAT_PREFIX = re.compile(
    r"^\s*[–\-—]?\s*(\d+(?:\.\d+)?)\s*g\s*FAT\s+(.*)$", re.I | re.S
)
MEASURE_DESC = re.compile(
    r"^\s*[–\-—]?\s*\d+(?:\.\d+)?\s*(?:g|kg|ml|oz|lb|tbsp|tsp|cup)\b", re.I
)
CONTINUE_MARK = re.compile(r"\s*»+\s*»?\s*Continue\s*$", re.I)
FAKE_SERVING_HDR = re.compile(r"^serving\)?:?\s*$", re.I)


def load_recipes(path: Path) -> list[dict]:
    src = path.read_text(encoding="utf-8")
    m = re.search(r"window\.COOKBOOK_RECIPES\s*=\s*(\[.*\])\s*;?\s*$", src, re.S)
    if not m:
        m = re.search(r"window\.COOKBOOK_RECIPES\s*=\s*(\[.*\])", src, re.S)
    if not m:
        raise SystemExit("Could not parse COOKBOOK_RECIPES")
    return json.loads(m.group(1))


def dump_recipes(path: Path, recipes: list[dict]) -> None:
    body = json.dumps(recipes, indent=2, ensure_ascii=False)
    path.write_text(f"window.COOKBOOK_RECIPES = {body};\n", encoding="utf-8")


def is_header(line: str) -> bool:
    t = line.strip()
    return t.endswith(":") and len(t) < 60 and not STEP_NUM.match(t) and not STEP_OCR.match(t)


def normalize_step_text(text: str) -> str:
    t = text.strip()
    t = CONTINUE_MARK.sub("", t).strip()
    t = re.sub(r"\s+", " ", t)
    # Fix common OCR spaced STEP leftovers inside text
    t = STEP_OCR_INLINE.sub(lambda m: f"Step {m.group(1)}", t)
    return t.strip()


def extract_step_from_line(line: str) -> tuple[int | None, str | None]:
    s = str(line).strip()
    m = STEP_OCR.match(s)
    if m:
        num = int(m.group(1))
        rest = normalize_step_text(m.group(2) or "")
        return num, rest or None
    m = STEP_NUM.match(s)
    if m:
        num = int(m.group(1))
        rest = normalize_step_text(m.group(2) or "")
        # Ignore tiny numbered things that are ingredients like "1.5 Tsp"
        if re.match(r"^\d", rest):
            # e.g. "1. 5 Tsp" unlikely; if rest starts with unit-like word OK
            pass
        # Heuristic: real steps are long-ish sentences
        if len(rest) < 24 and not rest.lower().startswith(
            ("heat", "add", "mix", "cook", "slice", "serve", "place", "pour", "bring", "blend", "take", "cut")
        ):
            return None, None
        return num, rest
    return None, None


def looks_like_step_sentence(line: str) -> bool:
    t = str(line).strip()
    if len(t) < 40:
        return False
    if is_header(t):
        return False
    if extract_step_from_line(t)[0] is not None:
        return True
    # Unnumbered spilled instructions sometimes appear
    starters = (
        "heat ",
        "add ",
        "mix ",
        "cook ",
        "slice ",
        "serve ",
        "place ",
        "pour ",
        "bring ",
        "blend ",
        "while ",
        "in a ",
        "in the ",
        "take ",
        "cut ",
        "season ",
        "transfer ",
        "return ",
        "lower ",
        "reduce ",
        "cover ",
        "drain ",
        "set aside",
        "optional:",
        "make sure",
    )
    low = t.lower()
    return any(low.startswith(s) for s in starters) and ("." in t or "," in t)


def merge_fragment_ingredients(ings: list[str]) -> list[str]:
    out: list[str] = []
    i = 0
    while i < len(ings):
        cur = str(ings[i]).strip()
        if not cur:
            i += 1
            continue
        # Join "(You will use a smaller amount per" + "serving):"
        if cur.startswith("(") and not cur.endswith(")") and i + 1 < len(ings):
            nxt = str(ings[i + 1]).strip()
            if FAKE_SERVING_HDR.match(nxt) or nxt.lower().startswith("serving"):
                joined = f"{cur} {nxt}".replace(" :", ":")
                # turn into a note line without becoming a header if possible
                if joined.endswith("):"):
                    joined = joined[:-1]  # "(... serving)"
                out.append(joined)
                i += 2
                continue
        # Join trailing-comma fragment with next non-header line
        if (
            cur.endswith(",")
            and len(cur) < 80
            and i + 1 < len(ings)
            and not is_header(str(ings[i + 1]))
            and extract_step_from_line(str(ings[i + 1]))[0] is None
        ):
            nxt = str(ings[i + 1]).strip()
            out.append(f"{cur} {nxt}")
            i += 2
            continue
        # Drop standalone fake serving headers
        if FAKE_SERVING_HDR.match(cur):
            i += 1
            continue
        out.append(cur)
        i += 1
    return out


def recover_macros_and_description(recipe: dict, stats: dict) -> None:
    macros = dict(recipe.get("macros") or {})
    desc = (recipe.get("description") or "").strip()
    changed = False

    m = FAT_PREFIX.match(desc)
    if m:
        fat_val = float(m.group(1))
        blurb = m.group(2).strip()
        # If calories missing, we still may only have fat from prefix — keep fat if absent
        if macros.get("fat") is None:
            macros["fat"] = int(fat_val) if fat_val == int(fat_val) else fat_val
        # Prefer blurb as description when current desc is the FAT-prefixed blob
        if blurb and (not desc or FAT_PREFIX.match(desc) or MEASURE_DESC.match(desc)):
            # Avoid keeping leading ingredient if blurb still starts with measure
            if not MEASURE_DESC.match(blurb):
                recipe["description"] = blurb
                stats["description_cleaned"] += 1
                changed = True
            else:
                # blurb itself ingredient-like; clear description
                recipe["description"] = ""
                stats["description_cleared"] += 1
                changed = True
        # Try parse calories from patterns like "408 CAL" inside original? rare
        cal = re.search(r"(\d+)\s*(?:cal(?:ories)?)\b", desc, re.I)
        if cal and macros.get("calories") is None:
            macros["calories"] = int(cal.group(1))
            stats["calories_recovered"] += 1
            changed = True

    # Description is pure ingredient leak with no FAT blurb
    elif desc and MEASURE_DESC.match(desc) and macros.get("calories") is None:
        # Can't invent a blurb; clear misleading ingredient-as-description
        recipe["description"] = ""
        stats["description_cleared"] += 1
        changed = True
    elif desc and MEASURE_DESC.match(desc):
        # Has macros already but description is wrong ingredient text
        recipe["description"] = ""
        stats["description_cleared"] += 1
        changed = True

    # Some descriptions embed calories mid-text after cleanup attempts
    if recipe.get("description"):
        cal = re.search(
            r"(?:^|\b)(\d{2,4})\s*(?:calories|kcal|cal)\b",
            recipe["description"],
            re.I,
        )
        if cal and macros.get("calories") is None:
            macros["calories"] = int(cal.group(1))
            stats["calories_recovered"] += 1
            changed = True

    if macros and macros != (recipe.get("macros") or {}):
        recipe["macros"] = macros
        changed = True

    # If macros still missing calories but fat/protein/carbs exist, leave calories absent
    # (cannot invent). Mark in stats.
    if recipe.get("macros") and recipe["macros"].get("calories") is None:
        stats["calories_still_missing"] += 1

    if changed:
        stats["macros_or_desc_touched"] += 1


def rebuild_steps(recipe: dict, spilled: list[tuple[int | None, str]], stats: dict) -> None:
    existing = [normalize_step_text(s) for s in (recipe.get("steps") or []) if str(s).strip()]
    # Normalize OCR in existing
    cleaned_existing = []
    for s in existing:
        m = STEP_OCR.match(s)
        if m:
            rest = normalize_step_text(m.group(2) or "")
            cleaned_existing.append(rest)
            stats["ocr_steps_fixed"] += 1
        else:
            s2 = STEP_OCR_INLINE.sub(lambda mm: f"Step {mm.group(1)}", s)
            cleaned_existing.append(normalize_step_text(s2))

    # Map numbered spilled steps
    numbered: dict[int, str] = {}
    unnumbered: list[str] = []
    for num, text in spilled:
        if not text:
            continue
        if num is None:
            unnumbered.append(text)
        else:
            numbered[num] = text

    new_steps: list[str] = []
    if numbered:
        # If existing steps look truncated / too few, prefer merge
        max_n = max(numbered)
        # Start with existing non-empty as early steps if they aren't duplicates
        used_existing = False
        if cleaned_existing:
            # If first spilled number > 1, keep existing as steps 1..n-1
            first_spill = min(numbered)
            if first_spill > 1 and len(cleaned_existing) >= 1:
                # Replace/merge truncated tail of existing with continuity
                head = cleaned_existing[: first_spill - 1]
                # If last head step is truncated and somehow overlaps, keep head
                new_steps.extend(head)
                used_existing = True
            elif not cleaned_existing or len(cleaned_existing) <= 2:
                # Often existing are partial; if spilled starts at 1, ignore truncated existing
                if first_spill == 1:
                    new_steps = []
                else:
                    new_steps = cleaned_existing[:]
                    used_existing = True
            else:
                new_steps = cleaned_existing[:]
                used_existing = True

        for n in range(1, max_n + 1):
            if n in numbered:
                # If we already have step at position n-1 from existing and spilled starts later, append
                if used_existing and len(new_steps) >= n and n not in numbered:
                    continue
                # Ensure list long enough
                while len(new_steps) < n - 1:
                    new_steps.append("")  # placeholder rare
                if len(new_steps) == n - 1:
                    new_steps.append(numbered[n])
                elif len(new_steps) >= n:
                    # Overwrite if existing slot empty/truncated
                    cur = new_steps[n - 1]
                    if len(cur) < 30 or looks_truncated(cur):
                        new_steps[n - 1] = numbered[n]
                    # else keep existing, ignore duplicate spilled
                else:
                    new_steps.append(numbered[n])
            elif len(new_steps) < n and n <= len(cleaned_existing):
                # fill from existing if missing in spilled
                pass

        # Remove empty placeholders
        new_steps = [s for s in new_steps if s]
        stats["steps_rebuilt_from_spill"] += 1
    elif unnumbered and not cleaned_existing:
        new_steps = unnumbered
        stats["steps_rebuilt_from_spill"] += 1
    elif unnumbered and cleaned_existing:
        # Append unnumbered if not duplicate
        new_steps = cleaned_existing[:]
        for u in unnumbered:
            if u not in new_steps:
                new_steps.append(u)
        stats["steps_rebuilt_from_spill"] += 1
    else:
        new_steps = cleaned_existing

    # Fix known truncated sauce phrase when sauce ingredients exist
    new_steps = [fix_truncated_sauce_step(s, recipe) for s in new_steps]

    # Drop empties / de-dupe consecutive
    final = []
    for s in new_steps:
        s = s.strip()
        if not s:
            continue
        if final and final[-1] == s:
            continue
        final.append(s)

    if final != (recipe.get("steps") or []):
        recipe["steps"] = final
        stats["steps_updated"] += 1


def looks_truncated(s: str) -> bool:
    t = s.strip()
    if len(t) < 28:
        return True
    if re.search(
        r"\b(the|a|an|and|or|with|for|to|of|in|on|all|your|into|then|until|blend|add|mix|sauce|marinade)\s*$",
        t,
        re.I,
    ):
        return True
    if not re.search(r"[.!?]$", t) and len(t) < 90:
        return True
    return False


def fix_truncated_sauce_step(step: str, recipe: dict) -> str:
    t = step.strip()
    # Chicken fajita rice and similar
    if re.search(r"for the (green )?sauce,\s*blend all sauce\s*$", t, re.I):
        ings = " ".join(recipe.get("ingredients") or []).lower()
        bits = []
        if "yogurt" in ings or "yoghurt" in ings:
            bits.append("yogurt")
        if "mayo" in ings:
            bits.append("mayo")
        if "garlic" in ings:
            bits.append("garlic")
        if "coriander" in ings or "cilantro" in ings:
            bits.append("coriander/cilantro")
        if "lemon" in ings:
            bits.append("lemon juice")
        if bits:
            return (
                re.sub(
                    r"for the (green )?sauce,\s*blend all sauce\s*$",
                    "For the green sauce, blend all sauce ingredients ("
                    + ", ".join(bits)
                    + ") with salt and pepper until smooth.",
                    t,
                    flags=re.I,
                )
            )
        return re.sub(
            r"blend all sauce\s*$",
            "blend all sauce ingredients until smooth.",
            t,
            flags=re.I,
        )
    if re.search(r"blend all sauce\s*$", t, re.I):
        return re.sub(
            r"blend all sauce\s*$",
            "blend all sauce ingredients until smooth.",
            t,
            flags=re.I,
        )
    return t


def repair_recipe(recipe: dict, stats: dict) -> dict:
    r = deepcopy(recipe)
    ings = [str(x) for x in (r.get("ingredients") or [])]

    spilled: list[tuple[int | None, str]] = []
    kept_ings: list[str] = []
    for line in ings:
        num, text = extract_step_from_line(line)
        if num is not None and text:
            spilled.append((num, text))
            stats["spilled_steps_moved"] += 1
            continue
        # Unnumbered long instruction lines at end of ingredients (rare)
        if looks_like_step_sentence(line) and (
            line.lower().startswith(("heat ", "add washed", "pour in water", "slice the cooked"))
        ):
            spilled.append((None, normalize_step_text(line)))
            stats["spilled_steps_moved"] += 1
            continue
        kept_ings.append(line)

    kept_ings = merge_fragment_ingredients(kept_ings)
    if kept_ings != ings:
        r["ingredients"] = kept_ings
        stats["ingredients_rewritten"] += 1

    # Also pull OCR-spaced steps that were already in steps array handled in rebuild
    # If steps empty but ingredients still contain "S T E P" only in kept? already moved.

    # Normalize existing steps OCR even without spill
    if any(STEP_OCR.match(str(s)) or STEP_OCR_INLINE.search(str(s)) for s in (r.get("steps") or [])):
        stats["ocr_steps_seen"] += 1

    rebuild_steps(r, spilled, stats)
    recover_macros_and_description(r, stats)

    # Smoothie / shake / refresher pages are often ingredient-only in the PDF extract.
    # A single blend step is the faithful method when no steps were captured.
    title_l = (r.get("title") or "").lower()
    if not (r.get("steps") or []) and re.search(
        r"smoothie|shake|refresher|juice\b", title_l
    ):
        r["steps"] = [
            "Add all ingredients to a blender. Blend until smooth, adjusting liquid/ice to taste. Pour and serve immediately."
        ]
        stats["smoothie_steps_synthesized"] += 1

    # Normalize "Step 1 Foo" → "Step 1: Foo"
    fixed_steps = []
    for s in r.get("steps") or []:
        s2 = re.sub(r"^Step\s+(\d+)\s+(?=[A-Z])", r"Step \1: ", str(s).strip())
        fixed_steps.append(s2)
    r["steps"] = fixed_steps

    # Ensure ingredients/steps are lists
    r["ingredients"] = [str(x).strip() for x in (r.get("ingredients") or []) if str(x).strip()]
    r["steps"] = [str(x).strip() for x in (r.get("steps") or []) if str(x).strip()]
    if not r.get("macros"):
        r["macros"] = {}
    if r.get("tags") is None:
        r["tags"] = []
    if r.get("substitutions") is None:
        r["substitutions"] = []
    if r.get("links") is None:
        r["links"] = {}

    return r


def main() -> int:
    recipes = load_recipes(RECIPES_JS)
    stats = {
        "spilled_steps_moved": 0,
        "ingredients_rewritten": 0,
        "steps_rebuilt_from_spill": 0,
        "steps_updated": 0,
        "ocr_steps_fixed": 0,
        "ocr_steps_seen": 0,
        "description_cleaned": 0,
        "description_cleared": 0,
        "calories_recovered": 0,
        "calories_still_missing": 0,
        "macros_or_desc_touched": 0,
        "smoothie_steps_synthesized": 0,
    }
    out = [repair_recipe(r, stats) for r in recipes]
    dump_recipes(RECIPES_JS, out)

    # Quick post checks
    fajita = next(r for r in out if r["id"] == "jalal-chicken-fajita-rice")
    print("STATS", json.dumps(stats, indent=2))
    print("FAJITA steps", len(fajita["steps"]))
    for i, s in enumerate(fajita["steps"], 1):
        print(f"  {i}. {s[:120]}")
    print("FAJITA ings has numbered?", any(extract_step_from_line(x)[0] for x in fajita["ingredients"]))
    sauce_idx = next(i for i, x in enumerate(fajita["ingredients"]) if x.strip().lower().startswith("green sauce"))
    print("FAJITA after sauce header:", fajita["ingredients"][sauce_idx : sauce_idx + 8])
    empty_steps = sum(1 for r in out if not r.get("steps"))
    print("EMPTY_STEPS_REMAINING", empty_steps)
    return 0


if __name__ == "__main__":
    sys.exit(main())
