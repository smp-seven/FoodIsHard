#!/usr/bin/env python3
"""Set FoodIsHard's version everywhere it's written, so they always match.

    python3 tools/bump_version.py 0.33.12

Why so many places: the online app keeps an offline copy of its files, and it checks that the
stylesheet, the app code and the pet code all carry the same version before it trusts that copy
(a copy with some old files mixed in is thrown away and fetched again). So these must agree:
config.yaml, ui.js (APP_VERSION), sw.js (VERSION), style.css (--fih-build) and pet.js (FIH_PET_BUILD).
The whatsnew.json entry and the changelog are still written by hand.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATIC = ROOT / "foodishard" / "app" / "static"
PLACES = [
    (ROOT / "foodishard" / "config.yaml", r'version: "[\d.]+"', 'version: "{v}"'),
    (STATIC / "ui.js", r'const APP_VERSION = "[\d.]+"', 'const APP_VERSION = "{v}"'),
    (STATIC / "sw.js", r'const VERSION = "foodishard-[\d.]+"', 'const VERSION = "foodishard-{v}"'),
    (STATIC / "style.css", r'--fih-build: "[\d.]+"', '--fih-build: "{v}"'),
    (STATIC / "pet.js", r'globalThis\.FIH_PET_BUILD = "[\d.]+"', 'globalThis.FIH_PET_BUILD = "{v}"'),
]


def main():
    if len(sys.argv) != 2 or not re.fullmatch(r"\d+\.\d+\.\d+", sys.argv[1]):
        sys.exit("usage: python3 tools/bump_version.py 1.2.3")
    v = sys.argv[1]
    for path, pattern, repl in PLACES:
        text = path.read_text()
        new, n = re.subn(pattern, repl.format(v=v), text, count=1)
        if n != 1:
            sys.exit(f"couldn't find the version in {path.relative_to(ROOT)}")
        path.write_text(new)
        print(f"{path.relative_to(ROOT)}: {v}")


if __name__ == "__main__":
    main()
