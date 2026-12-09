"""Erzeugt die App-Icons aus der Vorlage icons/icon-1024.png (1024 × 1024 px, ohne Transparenz).

Start (macOS):  python3 tools/make_icons.py
Schreibt icons/apple-touch-icon.png (180), icon-512.png, icon-192.png, favicon-32.png.
Verkleinert wird mit dem macOS-Werkzeug sips, es braucht keine Zusatzpakete.
Neues Icon: Vorlage icons/icon-1024.png ersetzen und dieses Skript erneut ausführen.
"""

import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "icons" / "icon-1024.png"
SIZES = {"apple-touch-icon.png": 180, "icon-512.png": 512, "icon-192.png": 192, "favicon-32.png": 32}

if __name__ == "__main__":
    for name, size in SIZES.items():
        target = ROOT / "icons" / name
        subprocess.run(["sips", "-s", "format", "png", "-z", str(size), str(size), str(SOURCE), "--out", str(target)],
                       check=True, capture_output=True)
        print(f"{name}: {size} × {size}")
