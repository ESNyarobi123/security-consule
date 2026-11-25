"""Launcher marks derived from the HIGHLINK console logo (HL on azure)."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"

NAVY_TOP = (11, 31, 58)
NAVY_BOT = (18, 58, 99)
SKY = (56, 189, 248)
AZURE = (0, 120, 212)
MINT = (156, 229, 205)
WHITE = (255, 255, 255)
INK = (16, 47, 51)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def vertical_gradient(size, top, bottom):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        color = lerp(top, bottom, y / (size - 1))
        for x in range(size):
            px[x, y] = color
    return img


def diagonal_gradient(size, start, end):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            px[x, y] = lerp(start, end, (x + y) / (2 * (size - 1)))
    return img


def paste_masked(base, source, mask, origin):
    full = Image.new("L", base.size, 0)
    full.paste(mask, origin)
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    layer.paste(source.convert("RGBA"), origin)
    layer.putalpha(full)
    return Image.alpha_composite(base.convert("RGBA"), layer)


def rounded_mask(size, radius):
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, size - 1, size - 1), radius=radius, fill=255
    )
    return mask


def shield_mask(size):
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    w = h = size
    pts = [
        (w * 0.10, h * 0.04),
        (w * 0.90, h * 0.04),
        (w * 0.96, h * 0.16),
        (w * 0.96, h * 0.50),
        (w * 0.50, h * 0.97),
        (w * 0.04, h * 0.50),
        (w * 0.04, h * 0.16),
    ]
    draw.polygon(pts, fill=255)
    return mask


def draw_hl(canvas, box, size_ratio=0.46, dy=0):
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype(FONT, int(box[2] * size_ratio))
    cx = box[0] + box[2] / 2
    cy = box[1] + box[3] / 2 + dy
    draw.text((cx, cy), "HL", font=font, fill=WHITE, anchor="mm")


def scan_corners(draw, box, color, arm, width):
    l, t, r, b = box
    lines = [
        [(l, t + arm), (l, t), (l + arm, t)],
        [(r - arm, t), (r, t), (r, t + arm)],
        [(l, b - arm), (l, b), (l + arm, b)],
        [(r - arm, b), (r, b), (r, b - arm)],
    ]
    for pts in lines:
        draw.line(pts, fill=color, width=width, joint="curve")


def people(draw, cx, cy, scale, color):
    head = int(26 * scale)
    gap = int(44 * scale)
    for dx in (-gap, gap):
        draw.ellipse(
            (cx + dx - head, cy - head, cx + dx + head, cy + head),
            fill=color,
        )
        draw.chord(
            (
                cx + dx - int(head * 1.45),
                cy + int(head * 0.25),
                cx + dx + int(head * 1.45),
                cy + int(head * 1.85),
            ),
            200,
            340,
            fill=color,
        )


def compose(kind, size=1024):
    base = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    tile = int(size * 0.62)
    grad = diagonal_gradient(tile, SKY, AZURE)
    if kind == "guard":
        mask = shield_mask(tile)
    else:
        mask = rounded_mask(tile, int(tile * 0.22))
    origin = ((size - tile) // 2, (size - tile) // 2 - int(size * 0.01))
    icon = paste_masked(base, grad, mask, origin)
    draw = ImageDraw.Draw(icon)
    box = (origin[0], origin[1], tile, tile)
    if kind == "guard":
        draw_hl(icon, box, 0.40, -int(tile * 0.04))
    elif kind == "gate":
        draw_hl(icon, box, 0.42, -int(tile * 0.02))
        inset = int(tile * 0.10)
        scan_corners(
            draw,
            (
                origin[0] + inset,
                origin[1] + inset,
                origin[0] + tile - inset,
                origin[1] + tile - inset,
            ),
            MINT,
            int(tile * 0.16),
            max(8, int(tile * 0.045)),
        )
    else:
        draw_hl(icon, box, 0.40, -int(tile * 0.08))
        people(
            draw,
            origin[0] + tile // 2,
            origin[1] + int(tile * 0.74),
            tile / 260,
            MINT,
        )
    return icon


def on_navy(mark, size=1024):
    base = vertical_gradient(size, NAVY_TOP, NAVY_BOT).convert("RGBA")
    return Image.alpha_composite(base, mark).convert("RGB")


def splash(mark, label):
    w, h = 1284, 2778
    img = vertical_gradient(max(w, h), NAVY_TOP, NAVY_BOT).crop((0, 0, w, h)).convert("RGBA")
    glyph = mark.resize((720, 720), Image.Resampling.LANCZOS)
    img.alpha_composite(glyph, ((w - 720) // 2, (h - 720) // 2 - 90))
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype(FONT, 46)
    draw.text((w / 2, h / 2 + 340), label, font=font, fill=MINT, anchor="mm")
    return img.convert("RGB")


def adaptive(mark):
    """Keep the mark inside the Android circle-safe center."""
    canvas = vertical_gradient(1024, NAVY_TOP, NAVY_BOT).convert("RGBA")
    glyph = mark.resize((760, 760), Image.Resampling.LANCZOS)
    canvas.alpha_composite(glyph, ((1024 - 760) // 2, (1024 - 760) // 2))
    return canvas.convert("RGB")


def main():
    apps = {
        "guard-app": ("guard", "GUARD"),
        "gate-verification-app": ("gate", "GATE"),
        "supervisor-app": ("supervisor", "SUPERVISOR"),
    }
    for folder, (kind, label) in apps.items():
        out = ROOT / folder / "assets"
        out.mkdir(parents=True, exist_ok=True)
        mark = compose(kind)
        on_navy(mark).save(out / "icon.png", optimize=True)
        adaptive(mark).save(out / "adaptive-icon.png", optimize=True)
        splash(mark, label).save(out / "splash.png", optimize=True)
        print(folder, "ok")


if __name__ == "__main__":
    main()
