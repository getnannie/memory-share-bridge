"""Generate the PWA icons (192x192 and 512x512 PNG) using only the Python stdlib.

Design: full-bleed indigo square with a white "bridge" glyph (arch + deck)
kept inside the central safe zone so the same file works as a maskable icon.

Usage (from the repository root):
    python3 tools/generate_icons.py
"""

import math
import struct
import zlib
from pathlib import Path

BG = (59, 76, 202)  # #3b4cca
FG = (255, 255, 255)
SUPERSAMPLE = 4
OUT_DIR = Path(__file__).resolve().parent.parent / "icons"


def inside_glyph(x: float, y: float) -> bool:
    """x, y are normalised to 0..1. Glyph stays within the 0.2..0.8 safe zone."""
    cx, cy = 0.5, 0.60
    # Arch: upper half of a ring.
    r = math.hypot(x - cx, y - cy)
    if y <= cy and 0.17 <= r <= 0.25:
        return True
    # Deck: horizontal bar across the arch base.
    if 0.22 <= x <= 0.78 and 0.60 <= y <= 0.66:
        return True
    # Pillars down from the deck.
    if 0.60 <= y <= 0.74 and (0.25 <= x <= 0.33 or 0.67 <= x <= 0.75):
        return True
    return False


def render(size: int) -> bytes:
    rows = []
    n = SUPERSAMPLE
    for py in range(size):
        row = bytearray([0])  # PNG filter type 0
        for px in range(size):
            hits = 0
            for sy in range(n):
                for sx in range(n):
                    x = (px + (sx + 0.5) / n) / size
                    y = (py + (sy + 0.5) / n) / size
                    hits += inside_glyph(x, y)
            a = hits / (n * n)
            row.extend(round(BG[i] * (1 - a) + FG[i] * a) for i in range(3))
        rows.append(bytes(row))
    return b"".join(rows)


def png(size: int, raw: bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        body = tag + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)  # 8-bit RGB
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def main() -> None:
    OUT_DIR.mkdir(exist_ok=True)
    for size in (192, 512):
        path = OUT_DIR / f"icon-{size}.png"
        path.write_bytes(png(size, render(size)))
        print(f"wrote {path.relative_to(OUT_DIR.parent)}")


if __name__ == "__main__":
    main()
