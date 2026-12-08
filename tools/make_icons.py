"""Erzeugt die App-Icons (vorläufig: blaue Hantel auf Schwarz) ohne Zusatzpakete.

Start:  python3 tools/make_icons.py      schreibt icons/apple-touch-icon.png, icon-512.png, icon-192.png, favicon-32.png

Das endgültige Icon ist noch offen; diese Datei lässt sich dann ersetzen.
"""

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKGROUND = (0, 0, 0)
ACCENT = (0x5E, 0xB5, 0xFF)

# Hantel in Einheiten des Quadrats (0…1): (x0, y0, x1, y1, Eckradius)
SHAPES = [
    (0.30, 0.465, 0.70, 0.535, 0.02),  # Stange
    (0.235, 0.29, 0.325, 0.71, 0.03),  # innere Scheiben
    (0.675, 0.29, 0.765, 0.71, 0.03),
    (0.165, 0.37, 0.235, 0.63, 0.025),  # äußere Scheiben
    (0.765, 0.37, 0.835, 0.63, 0.025),
]


def inside(x, y):
    for x0, y0, x1, y1, r in SHAPES:
        if x0 <= x <= x1 and y0 <= y <= y1:
            cx = min(max(x, x0 + r), x1 - r)
            cy = min(max(y, y0 + r), y1 - r)
            if (x - cx) ** 2 + (y - cy) ** 2 <= r * r:
                return True
    return False


def render(size, samples=3):
    rows = []
    for py in range(size):
        row = bytearray([0])  # Filter „None“
        for px in range(size):
            hits = 0
            for sy in range(samples):
                for sx in range(samples):
                    if inside((px + (sx + 0.5) / samples) / size, (py + (sy + 0.5) / samples) / size):
                        hits += 1
            a = hits / (samples * samples)
            row += bytes(round(BACKGROUND[i] * (1 - a) + ACCENT[i] * a) for i in range(3))
        rows.append(bytes(row))
    return b"".join(rows)


def png(size):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)  # 8 bit RGB
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(render(size), 9)) + chunk(b"IEND", b"")


if __name__ == "__main__":
    out = ROOT / "icons"
    out.mkdir(exist_ok=True)
    for name, size in [("apple-touch-icon.png", 180), ("icon-512.png", 512), ("icon-192.png", 192), ("favicon-32.png", 32)]:
        (out / name).write_bytes(png(size))
        print(f"{name}: {size} × {size}")
