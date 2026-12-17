#!/usr/bin/env python3
"""Attach servingSize for cookbook recipes that list per-serving macros.

Sets servingSize only when the recipe text supports the yield (explicit
per-unit notes, discrete assembled items, or an explicit serving count with
weighable ingredients). Does not invent a serving count.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RECIPES_PATH = ROOT / "data" / "recipes.js"
REPORT_PATH = Path("/opt/cursor/artifacts/serving-size-report.json")

HEADER = "window.COOKBOOK_RECIPES = "


def load_recipes() -> list[dict]:
    text = RECIPES_PATH.read_text()
    m = re.search(r"window\.COOKBOOK_RECIPES\s*=\s*(\[.*\])\s*;?\s*$", text, re.S)
    if not m:
        raise SystemExit("Could not parse COOKBOOK_RECIPES")
    return json.loads(m.group(1))


def save_recipes(recipes: list[dict]) -> None:
    RECIPES_PATH.write_text(HEADER + json.dumps(recipes, indent=2, ensure_ascii=False) + ";\n")


def all_text(r: dict) -> str:
    return "\n".join(
        [r.get("description") or ""]
        + list(r.get("ingredients") or [])
        + list(r.get("steps") or [])
    )


def has_macros(r: dict) -> bool:
    m = r.get("macros") or {}
    return any(m.get(k) is not None for k in ("calories", "protein", "carbs", "fat"))


def fmt_g(g: float) -> str:
    if abs(g - round(g)) < 0.05:
        return str(int(round(g)))
    return f"{g:.1f}".rstrip("0").rstrip(".")


def oz_from_g(g: float) -> str:
    return f"{g / 28.3495:.1f}".rstrip("0").rstrip(".")


def g_with_oz(g: float) -> str:
    return f"{fmt_g(g)}g ({oz_from_g(g)}oz)"


def parse_leading_grams(line: str) -> float | None:
    m = re.match(r"^\s*(\d+(?:\.\d+)?)\s*(?:-\s*\d+(?:\.\d+)?)?\s*g\b", line, re.I)
    if m:
        return float(m.group(1))
    m = re.match(r"^\s*(\d+(?:\.\d+)?)\s*kg\b", line, re.I)
    if m:
        return float(m.group(1)) * 1000
    return None


def serving_count(text: str) -> int | None:
    # Avoid "1 serving of taco spice" style false positives by requiring
    # divide/distribute/makes/serves/equal servings/N servings total patterns.
    patterns = [
        r"(?:distribute|divide|divided|portion(?:ed)?)\s+(?:the\s+[\w\s&'/-]{0,50}?)?(?:evenly\s+)?(?:into|among)\s+(\d+)\s*(?:equal\s+)?(?:servings?|portions?)",
        r"(?:distribut(?:e|ed)|divide|divided)\s+(?:[\w\s&'/-]{0,40}?)(?:evenly\s+)?into\s+(\d+)\s*(?:equal\s+)?(?:servings?|portions?)",
        r"into\s+(\d+)\s*(?:equal\s+)?(?:servings?|portions?)",
        r"(?:makes?|yields?)\s+(\d+)\s*(?:servings?|portions?|people|muffins?|cookies?|bars?|pancakes?|pieces?)?",
        r"serves?\s+(\d+)\b",
        r"\bfor\s+(\d+)\s+servings?\b",
        r"\((\s*for\s+)?(\d+)\s+servings?\)",
        r"\b(\d+)\s+equal\s+servings?\b",
        r"\b(\d+)\s+total\s+servings?\b",
        r"evenly\s+distribute(?:\s+\w+)?\s+into\s+(\d+)\s*(?:equal\s+)?servings?",
        # Meal-prep containers / boxes as serving yield
        r"(?:into|across|among)\s+(\d+)\s+(?:meal\s*prep\s+)?(?:containers?|boxes?|meals?)\b",
        r"(?:serve|serving|portion(?:ed)?)\s+(?:into|across)\s+(\d+)\s+(?:meal\s*prep\s+)?(?:containers?|boxes?)\b",
        r"distribute(?:\s+\w+)?\s+evenly\s+(?:across|into)\s+(\d+)\s+servings?",
        r"divide\s+evenly\s+into\s+(\d+)\s+(?:containers?|boxes?|servings?|portions?)",
        # "Uncooked Macaroni (For 2 Servings)" / "Penne for 2 servings"
        r"\bfor\s+(\d+)\s+servings?\b",
    ]
    # "Double the measurements for 6 total servings" → listed batch is half of that.
    m = re.search(
        r"double the measurements for (\d+) total servings",
        text,
        re.I,
    )
    if m:
        total = int(m.group(1))
        if total % 2 == 0 and 2 <= total <= 20:
            return total // 2

    for p in patterns:
        for m in re.finditer(p, text, re.I):
            for g in m.groups():
                if g is None or not str(g).isdigit():
                    continue
                n = int(g)
                if 1 <= n <= 20:
                    return n
    return None


def burger_count(text: str, ingredients: list[str]) -> int | None:
    blob = "\n".join(ingredients) + "\n" + text
    m = re.search(r"\b(\d+)\s*x\s+(?:brioche\s+)?burger\s+buns?\b", blob, re.I)
    if m:
        return int(m.group(1))
    m = re.search(r"\b(\d+)\s+(?:brioche\s+)?burger\s+buns?\b", blob, re.I)
    if m:
        n = int(m.group(1))
        if 1 <= n <= 8:
            return n
    m = re.search(r"\b(\d+)\s+brioche\s+buns?\b", blob, re.I)
    if m:
        n = int(m.group(1))
        if 1 <= n <= 8:
            return n
    # Cornflakes total with per-burger amount → burger yield
    m = re.search(
        r"(\d+(?:\.\d+)?)\s*g\s*(?:\([^)]*\))?\s*crushed\s+cornflakes\s*\((\d+(?:\.\d+)?)\s*g\s*(?:\([^)]*\))?\s*per\s+burger\)",
        blob,
        re.I,
    )
    if m:
        total, per = float(m.group(1)), float(m.group(2))
        if per > 0:
            n = int(round(total / per))
            if 1 <= n <= 8:
                return n
    # "Chicken Breasts cut into halves (4 pieces)"
    m = re.search(r"chicken\s+breasts?\s+cut\s+into\s+halves\s*\((\d+)\s+pieces?\)", blob, re.I)
    if m:
        return int(m.group(1))
    return None


def primary_protein(ingredients: list[str]) -> tuple[float, str] | None:
    protein_words = re.compile(
        r"\b(chicken|beef|steak|turkey|lamb|salmon|fish|cod|prawn|shrimp|tofu|"
        r"mince|minced|ground\s+beef|topside|sirloin|thighs?|breast|fillets?)\b",
        re.I,
    )
    best = None
    for line in ingredients:
        if not protein_words.search(line):
            continue
        if re.search(
            r"\b(powder|stock|broth|seasoning|spice|sauce|paste|bouillon|mayo|yogurt)\b",
            line,
            re.I,
        ):
            continue
        g = parse_leading_grams(line)
        if g is None or g < 80:
            continue
        if re.search(r"chicken", line, re.I):
            name = "chicken"
        elif re.search(r"beef|steak|sirloin|topside", line, re.I):
            name = "beef"
        elif re.search(r"turkey", line, re.I):
            name = "turkey"
        elif re.search(r"lamb", line, re.I):
            name = "lamb"
        elif re.search(r"salmon|fish|cod", line, re.I):
            name = "fish"
        elif re.search(r"prawn|shrimp", line, re.I):
            name = "prawns"
        elif re.search(r"tofu", line, re.I):
            name = "tofu"
        else:
            name = "protein"
        state = "raw" if re.search(r"\braw\b", line, re.I) else ("cooked" if re.search(r"\bcooked\b", line, re.I) else "")
        label = f"{state} {name}".strip()
        if best is None or g > best[0]:
            best = (g, label)
    return best


def starch_batch(ingredients: list[str]) -> tuple[float, float | None, str] | None:
    """Return (dry_g, cooked_g_or_None, kind) for primary pasta/rice batch."""
    best = None
    for line in ingredients:
        # Skip pure "per serving" side lines without batch total context later
        m = re.search(
            r"(\d+(?:\.\d+)?)\s*g\s*(?:\([^)]*\))?\s*"
            r"(uncooked|raw)?\s*"
            r"(penne|macaroni|pasta|noodles|basmati\s+rice|jasmine\s+rice|mexican\s+rice|rice|quinoa)\b",
            line,
            re.I,
        )
        if not m:
            continue
        dry = float(m.group(1))
        kind = m.group(3).lower()
        cooked = None
        m2 = re.search(
            r"/\s*(\d+(?:\.\d+)?)\s*g\s*(?:\([^)]*\))?\s*cooked",
            line,
            re.I,
        )
        if m2:
            cooked = float(m2.group(1))
        m3 = re.search(
            r"(?:approx\.?\s*|roughly\s*)?(\d+(?:\.\d+)?)\s*g\s*(?:\([^)]*\))?\s*cooked\s*weight",
            line,
            re.I,
        )
        if m3:
            cooked = float(m3.group(1))
        # Prefer larger dry amounts (batch totals)
        if best is None or dry > best[0]:
            best = (dry, cooked, kind)
    return best


def parenthetical_per_serving_g(line: str) -> tuple[float, str | None] | None:
    """From '440g Cooked Rice (110g (3.8oz) Per Serving)' → 110g."""
    m = re.search(
        r"\((\d+(?:\.\d+)?)\s*g\s*(?:\(([^)]*)\))?\s*per\s+serving\)",
        line,
        re.I,
    )
    if m:
        return float(m.group(1)), m.group(2)
    m = re.search(
        r"-\s*(\d+(?:\.\d+)?)\s*g\s*(?:\(([^)]*)\))?\s*per\s+serving",
        line,
        re.I,
    )
    if m:
        return float(m.group(1)), m.group(2)
    return None


def extract_side_per_serving(text: str, ingredients: list[str]) -> str | None:
    """Stated food amount for one serving (rice/pasta/etc.), not coating crumbs."""
    # Prefer parenthetical per-serving on a batch line
    for line in ingredients:
        inner = parenthetical_per_serving_g(line)
        if not inner:
            continue
        g, oz = inner
        kind = "portion"
        if re.search(r"rice", line, re.I):
            kind = "cooked rice" if re.search(r"cooked", line, re.I) else "rice"
        elif re.search(r"pasta|penne|macaroni|noodle", line, re.I):
            kind = "cooked pasta" if re.search(r"cooked", line, re.I) else "pasta"
        oz_bit = f" ({oz})" if oz else ""
        return f"{fmt_g(g)}g{oz_bit} {kind} per serving"

    patterns = [
        r"(?:serve\s+with[:\s]+)?(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?)\s*g\s*(?:\(([^)]*)\))?\s*(?:of\s+)?(cooked\s+(?:white\s+|basmati\s+|jasmine\s+|mexican\s+)?rice|cooked\s+pasta|cooked\s+noodles|cooked\s+basmati\s+rice)[^\n]{0,20}?per\s+serving",
        r"(\d+(?:\.\d+)?)\s*g\s*(?:\(([^)]*)\))?\s*cooked\s+(white\s+|basmati\s+|jasmine\s+|mexican\s+)?rice\s+per\s+serving",
        r"serve\s+with\s+(\d+(?:\.\d+)?)\s*g\s*(?:\(([^)]*)\))?\s*(?:of\s+)?cooked\s+(?:basmati\s+|jasmine\s+|white\s+)?rice\s*\(?\s*per\s+serving",
    ]
    for pat in patterns:
        m = re.search(pat, text, re.I)
        if not m:
            continue
        amt = m.group(1).replace(" ", "")
        oz = m.group(2) if m.lastindex and m.lastindex >= 2 else None
        label = "cooked rice"
        if m.lastindex and m.lastindex >= 3 and m.group(3):
            label = m.group(3).strip()
        elif "pasta" in m.group(0).lower():
            label = "cooked pasta"
        oz_bit = f" ({oz})" if oz else ""
        return f"{amt}g{oz_bit} {label} per serving"

    # Chicken per taco (real serving unit)
    m = re.search(
        r"roughly\s+(\d+(?:\.\d+)?)\s*g\s*(?:\(([^)]*)\))?\s*chicken\s+per\s+taco",
        text,
        re.I,
    )
    if m:
        oz = f" / {m.group(2)}" if m.group(2) else ""
        return f"1 taco (≈{fmt_g(float(m.group(1)))}g{oz} chicken)"

    m = re.search(
        r"(\d+(?:\.\d+)?)\s*g\s*(?:\(([^)]*)\))?\s*cooked(?:\s+weight)?\s*per\s+wrap",
        text,
        re.I,
    )
    if m:
        oz = f" / {m.group(2)}" if m.group(2) else ""
        return f"1 wrap (≈{fmt_g(float(m.group(1)))}g{oz} cooked filling)"

    return None


def wrap_count(ingredients: list[str]) -> int | None:
    blob = "\n".join(ingredients)
    m = re.search(
        r"\b(\d+)\s*-\s*(\d+)\s+(?:low\s+(?:calorie|carb)\s+)?(?:tortilla\s+)?wraps?\b",
        blob,
        re.I,
    )
    if m:
        return int(m.group(2))
    m = re.search(
        r"\b(\d+)\s+(?:low\s+(?:calorie|carb)\s+)?(?:tortilla\s+)?wraps?\b",
        blob,
        re.I,
    )
    if m:
        return int(m.group(1))
    m = re.search(r"\b(\d+)\s+lebanese\s+flatbreads?\b", blob, re.I)
    if m:
        return int(m.group(1))
    return None


def discrete_assembled_unit(r: dict) -> str | None:
    title = (r.get("title") or "").lower()
    ings = "\n".join(r.get("ingredients") or []).lower()
    steps = "\n".join(r.get("steps") or []).lower()

    if "taco" in title:
        return "1 taco"
    if any(w in title for w in ("quesadilla", "pizza-dilla", "pizzadilla")):
        return "1 quesadilla" if "quesadilla" in title else "1 pizza-dilla"
    if "burrito" in title and "bowl" not in title:
        return "1 burrito"
    if any(w in title for w in ("wrap",)) and "burrito" not in title and "bowl" not in title:
        return "1 wrap"
    if "sandwich" in title:
        return "1 sandwich"
    if any(w in title for w in ("burger", "slider")):
        return "1 burger"
    if any(w in title for w in ("smoothie", "shake", "refresher")):
        return "1 glass (full blended batch)"
    if any(w in title for w in ("muffin", "cookie", "brownie")):
        m = re.search(r"(?:makes?|yields?|into)\s+(\d+)\s*(?:muffins?|cookies?|brownies?|pieces?)?", all_text(r), re.I)
        if m:
            return f"1 piece (recipe makes {m.group(1)})"
    # Flatbread / single wrap listed as "1 Low Carb Wrap"
    if re.search(r"\b1\s+(?:low\s+(?:calorie|carb)\s+)?(?:tortilla\s+)?wrap\b", ings) and any(
        w in title for w in ("wrap", "quesadilla", "burrito", "pizza")
    ):
        if "pizza" in title and "pizza-dilla" not in title:
            return "1 pizza"
        return None
    if re.search(r"assemble your burgers?", steps) and "burger" in title:
        return "1 burger"
    return None


def build_equal_portion(r: dict, n: int, side: str | None) -> str:
    parts = [f"1 of {n} equal portions"]
    detail = []
    prot = primary_protein(list(r.get("ingredients") or []))
    if prot:
        g, label = prot
        detail.append(f"≈{g_with_oz(g / n)} {label}")
    starch = starch_batch(list(r.get("ingredients") or []))
    if starch:
        dry, cooked, kind = starch
        # If side already states the per-serving starch, skip duplicating
        if not (side and kind.split()[-1] in side.lower()):
            if cooked:
                detail.append(f"≈{g_with_oz(cooked / n)} cooked {kind}")
            elif dry >= 80:
                detail.append(f"≈{g_with_oz(dry / n)} dry {kind}")
    if detail:
        base = f"{parts[0]} ({', '.join(detail)})"
    else:
        base = parts[0]
    if side and side.lower() not in base.lower():
        return f"{base}; {side}"
    return base


def infer_serving_size(r: dict) -> tuple[str | None, str]:
    if not has_macros(r):
        return None, "no_macros"

    text = all_text(r)
    ings = list(r.get("ingredients") or [])
    n = serving_count(text)
    side = extract_side_per_serving(text, ings)
    unit = discrete_assembled_unit(r)
    prot = primary_protein(ings)

    # Explicit taco/wrap unit amounts
    if side and re.match(r"^1 (taco|wrap)\b", side, re.I):
        return side, "explicit_unit"

    # Discrete assembled items
    if unit in ("1 taco", "1 wrap", "1 burrito", "1 sandwich", "1 burger", "1 quesadilla", "1 pizza-dilla", "1 pizza"):
        wn = wrap_count(ings) if unit in ("1 wrap", "1 burrito") else None
        bn = burger_count(text, ings) if unit == "1 burger" else None
        if unit == "1 wrap" and wn and prot:
            g, label = prot
            return f"{unit} (≈{g_with_oz(g / wn)} {label})", "discrete_wrap_batch"
        if unit == "1 burger" and bn and prot:
            g, label = prot
            return f"{unit} (≈{g_with_oz(g / bn)} {label})", "discrete_burger_batch"
        if unit == "1 burger" and bn:
            return f"{unit} (1 of {bn} burgers)", "discrete_burger_count"
        if unit in ("1 sandwich", "1 burger", "1 quesadilla", "1 pizza-dilla", "1 burrito", "1 pizza") and prot:
            g, label = prot
            if n and g / n >= 60:
                return f"{unit} (≈{g_with_oz(g / n)} {label})", "discrete_with_count"
            if g <= 350:
                # Single-serve recipe batch
                return f"{unit} (≈{g_with_oz(g)} {label})", "discrete_single_batch"
            if wn and g / wn >= 60:
                return f"{unit} (≈{g_with_oz(g / wn)} {label})", "discrete_wrap_batch"
        if side and "per serving" in side.lower():
            return f"{unit}; {side}", "discrete_plus_side"
        return unit, "discrete_only"

    if unit and unit.startswith("1 glass"):
        return unit, "discrete_drink"
    if unit and unit.startswith("1 piece"):
        return unit, "discrete_baked"

    # Equal portions from explicit N
    if n:
        return build_equal_portion(r, n, side), "from_serving_count"

    # Side amount alone (macros are per that serving with that side)
    if side and "per serving" in side.lower():
        return side, "explicit_side_only"

    return None, "unresolved_no_yield"


def main() -> None:
    recipes = load_recipes()
    # Reset then re-apply from current file content (re-load clean from git? we mutate in place)
    # Ensure we start from recipes without relying on previous bad servingSize — clear first
    for r in recipes:
        r.pop("servingSize", None)

    fixed = []
    flagged = []
    by_reason: dict[str, int] = {}

    for r in recipes:
        size, reason = infer_serving_size(r)
        by_reason[reason] = by_reason.get(reason, 0) + 1
        if reason == "no_macros":
            continue
        if size:
            r["servingSize"] = size
            fixed.append(
                {
                    "id": r["id"],
                    "title": r["title"],
                    "bookId": r["bookId"],
                    "servingSize": size,
                    "reason": reason,
                }
            )
        else:
            flagged.append(
                {
                    "id": r["id"],
                    "title": r["title"],
                    "bookId": r["bookId"],
                    "macros": r.get("macros"),
                }
            )

    save_recipes(recipes)
    report = {
        "total": len(recipes),
        "with_macros": sum(1 for r in recipes if has_macros(r)),
        "fixed": len(fixed),
        "flagged": len(flagged),
        "by_reason": by_reason,
        "fixed": fixed,
        "flagged": flagged,
    }
    # fix key collision
    report = {
        "total": len(recipes),
        "with_macros": sum(1 for r in recipes if has_macros(r)),
        "fixed_count": len(fixed),
        "flagged_count": len(flagged),
        "by_reason": by_reason,
        "fixed": fixed,
        "flagged": flagged,
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(
        json.dumps(
            {
                "total": report["total"],
                "with_macros": report["with_macros"],
                "fixed": report["fixed_count"],
                "flagged": report["flagged_count"],
                "by_reason": by_reason,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
