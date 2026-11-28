#!/usr/bin/env python3
"""Check the app's QR code generator (foodishard/app/static/qr.js) by scanning what it draws.

Draws QR codes for a range of texts with the app's own code, turns them into pictures, and reads them back with
OpenCV's QR reader, the same check a phone's camera makes. Needs node, the "sharp" package and opencv-python.
Run: python3 tools/check_qr.py
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import cv2

ROOT = Path(__file__).resolve().parent.parent
TESTS = [
    "HELLO",
    "https://app.foodishard.uk/#calkey=FIH-7QK2-M9XA-3PLD-8RTZ-WV4C-JN6E-Y2HB-5GSU-QF7K-D3MA-ZX8P-R6TN-WC",
    "https://staging.foodishard.uk/#calkey=FIH-0000-1111-2222-3333-4444-5555-6666-7777-8888-9999-AAAA-BBBB-CC",
    "x" * 60, "y" * 120, "z" * 200,
    "Pound £, accents é, and an emoji 🍲",
]

with tempfile.TemporaryDirectory() as tmp:
    script = f"""
const fs = require("fs"), vm = require("vm"), path = require("path");
vm.runInThisContext(fs.readFileSync({json.dumps(str(ROOT / "foodishard/app/static/qr.js"))}, "utf8"));
const sharp = require(path.join(require("child_process").execSync("npm root -g").toString().trim(), "sharp"));
(async () => {{
  const tests = {json.dumps(TESTS)};
  for (let i = 0; i < tests.length; i++) await sharp(Buffer.from(qrSvg(tests[i], 400))).flatten({{ background: "#fff" }}).png().toFile({json.dumps(tmp)} + "/" + i + ".png");
}})();
"""
    subprocess.run(["node", "-e", script], check=True)
    reader, bad = cv2.QRCodeDetector(), 0
    for i, text in enumerate(TESTS):
        got, _, _ = reader.detectAndDecode(cv2.imread(f"{tmp}/{i}.png"))
        if got != text:
            bad += 1
            print(f"MISREAD {i}: wanted {text[:40]!r}, got {got[:40]!r}")
    print(f"{len(TESTS) - bad}/{len(TESTS)} QR codes scanned correctly")
    sys.exit(1 if bad else 0)
