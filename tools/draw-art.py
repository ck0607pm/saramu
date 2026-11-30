"""Draw the original, deterministic pixel atlas and title illustration (requires Pillow)."""
from pathlib import Path
import math
import random

from PIL import Image, ImageDraw, PngImagePlugin

OUT = Path(__file__).resolve().parents[1] / "assets"
OUT.mkdir(exist_ok=True)
ATLAS = Image.new("RGBA", (256, 224))
PALETTES = [
    ("#281f32", "#33263b", "#4d344e", "#715064", "#df9b5b"),  # library
    ("#202a42", "#2b3752", "#3e5073", "#5b7294", "#9ed3e8"),  # observatory
    ("#192f34", "#233d42", "#345659", "#56746e", "#a2e7ad"),  # elements
    ("#312035", "#3c2842", "#583852", "#80536b", "#e796b9"),  # altar
    ("#362934", "#44313b", "#664450", "#93605b", "#ffd096"),  # tower
    ("#192e2f", "#233b38", "#35524a", "#557360", "#a8f0ab"),  # grove
]
COLORS = ["#a3f4d9", "#ff9863", "#7edaf7", "#b5e17c", "#ffda84", "#dfa789", "#9cefaa"]
DIRECTIONS = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]


def tile():
    art = Image.new("RGBA", (16, 16))
    return art, ImageDraw.Draw(art)


def put(art, x, y):
    ATLAS.paste(art, (x * 16, y * 16))


def png(image, name, description):
    info = PngImagePlugin.PngInfo()
    info.add_text("Description", description)
    image.save(OUT / name, optimize=True, pnginfo=info)


for row, (base, seam, rock, light, accent) in enumerate(PALETTES):
    for col in range(8):
        rng = random.Random(row * 31 + col)
        art, d = tile()
        if col < 4 or col == 6:
            d.rectangle((0, 0, 15, 15), fill=base)
            d.line((0, 15, 15, 15), fill="#181622")
            d.line((15, 2, 15, 14), fill="#181622")
            d.line((1, 1, 14, 1), fill=seam)
            for _ in range(9 if col else 5):
                x, y = rng.randrange(2, 14), rng.randrange(3, 14)
                d.line((x, y, x + rng.randrange(1, 3), y), fill=seam)
            if col in (2, 3):
                d.line([(1, 10), (4, 10), (6, 8), (9, 8), (9, 6), (12, 3)], fill="#1b1827", width=1)
            if col == 6:
                d.polygon([(8, 2), (13, 8), (8, 13), (2, 8)], outline=rock)
                d.point((8, 8), fill=light)
        elif col in (4, 7):
            d.rectangle((0, 0, 15, 15), fill=seam)
            if col == 4:
                for y in (0, 5, 10):
                    d.line((0, y, 15, y), fill=rock)
                    d.line((0, y + 4, 15, y + 4), fill=base)
                    x = 5 if y == 5 else 11
                    d.line((x, y + 1, x, y + 4), fill=base)
                d.line((2, 2, 8, 2), fill=rock)
            else:
                d.rectangle((0, 0, 15, 3), fill=rock)
                d.line((0, 3, 15, 3), fill=light)
                d.rectangle((1, 6, 14, 12), outline=base)
                d.line((0, 14, 15, 14), fill="#191421")
                d.line((2, 6, 11, 6), fill=rock)
        else:
            d.rectangle((0, 0, 15, 15), fill="#181522")
            d.rectangle((1, 0, 14, 12), fill=rock)
            d.line((2, 1, 13, 1), fill=light)
            d.rectangle((2, 4, 13, 11), fill=base)
            d.line((1, 13, 14, 13), fill=seam)
            if row == 0:
                for x, h, color in [(3, 6, "#a06e64"), (5, 5, "#805473"), (7, 7, accent), (10, 5, "#747080"), (12, 6, "#a96e70")]:
                    d.line((x, 11 - h, x, 11), fill=color)
            elif row == 1:
                d.ellipse((4, 2, 11, 9), outline=accent)
                d.line((2, 9, 13, 9), fill=light)
                d.point((8, 5), fill="#fff3c1")
            elif row in (2, 5):
                d.polygon([(5, 10), (4, 5), (7, 1), (11, 3), (12, 9), (9, 11)], fill=light)
                d.line((7, 2, 9, 7), fill=accent)
            else:
                d.polygon([(7, 3), (11, 6), (8, 10), (4, 7)], fill=light)
                d.point((8, 6), fill=accent)
        put(art, col, row)

for frame in range(4):
    for index, (dx, dy) in enumerate(DIRECTIONS):
        art, d = tile()
        top = [3, 2, 2, 4][frame]
        d.ellipse((1, 11, 14, 15), fill="#141c27")
        d.polygon([(1, 9), (3, top + 2), (6, top), (10, top), (13, top + 3),
                   (15, 10), (14, 13), (11, 14), (3, 14), (1, 12)], fill="#152938")
        main = ["#5dd4a7", "#66e7b7", "#b4ffe2", "#f4c3c8"][frame]
        d.polygon([(2, 9), (4, top + 2), (6, top + 1), (10, top + 1), (13, top + 4),
                   (14, 11), (12, 13), (4, 13), (2, 12)], fill=main)
        d.line([(3, 11), (5, 12), (12, 12)], fill="#329c92")
        d.line([(4, top + 4), (6, top + 2), (9, top + 2)], fill="#dcffe6")
        eye_x, eye_y = 7 + dx * 3, 8 + dy + (frame == 3)
        d.rectangle((eye_x - 2, eye_y, eye_x - 1, eye_y + 2), fill="#172635")
        d.rectangle((eye_x + 2, eye_y, eye_x + 3, eye_y + 2), fill="#172635")
        d.point((eye_x, eye_y + 3), fill="#267e78")
        put(art, index, 6 + frame)

for phase in range(2):
    for col, (dark, main, light) in enumerate([
        ("#532e42", "#da765a", "#ffe2a2"), ("#50364b", "#ec9970", "#fff1a8"),
        ("#392b57", "#b770b4", "#ffd5f3"), ("#51303a", "#cb746a", "#ffe3b2"),
    ]):
        art, d = tile()
        d.ellipse((1, 11, 14, 15), fill="#161725")
        if col == 0:
            for x in (2 + phase, 5, 10, 13 - phase):
                d.line((8, 8, x, 13), fill=main, width=2)
            d.ellipse((3, 5, 12, 11), fill=dark, outline=main)
            d.rectangle((5, 7, 10, 8), fill=light)
        elif col == 1:
            y = 2 + phase
            d.polygon([(8, y), (13, y + 4), (12, y + 8), (8, y + 11), (4, y + 8), (3, y + 4)], fill=dark)
            d.polygon([(8, y + 1), (12, y + 5), (8, y + 9), (4, y + 5)], fill=main)
            d.polygon([(8, y + 3), (10, y + 5), (8, y + 7), (6, y + 5)], fill=light)
        elif col == 2:
            d.polygon([(2, 7 - phase), (7, 4), (9, 4), (14, 7 - phase), (14, 12), (10, 10),
                       (8, 13), (5, 10), (2, 12)], fill=dark, outline=main)
            d.point((6, 7), fill=light)
            d.point((10, 7), fill=light)
        else:
            d.rectangle((2, 4, 13, 12), fill=dark)
            d.rectangle((4, 2, 11, 13), fill=main)
            d.rectangle((5, 5, 11, 9), fill=dark)
            d.line((6, 6, 10, 6), fill=light, width=2)
            d.point((3, 12 - phase), fill=light)
        put(art, col, 10 + phase)

for col, color in enumerate(COLORS):
    art, d = tile()
    if col == 6:
        d.rectangle((6, 2, 9, 13), fill=color)
        d.rectangle((2, 6, 13, 9), fill=color)
        d.rectangle((7, 5, 8, 10), fill="#e9ffe4")
    else:
        shapes = [[(2, 11), (5, 5), (9, 3), (14, 5), (13, 10), (8, 12)],
                  [(3, 12), (4, 7), (8, 8), (11, 1), (13, 6), (14, 12), (10, 14), (6, 14)],
                  [(8, 1), (13, 8), (12, 12), (9, 14), (5, 13), (3, 9)],
                  [(2, 13), (6, 5), (13, 2), (12, 7), (8, 12)],
                  [(2, 13), (6, 7), (13, 2), (11, 8), (7, 11)],
                  [(2, 9), (6, 3), (12, 4), (14, 10), (10, 13), (5, 13)]]
        d.polygon(shapes[col], fill=color, outline="#282034")
        d.line((6, 8, 10, 5), fill="#fff1ce")
    put(art, col, 12)

for col, color in enumerate(["#ffdb9b", "#ecc08d", "#ac85eb", "#9ae5ac", "#a3dfdf", "#ffd69a"], 0):
    art, d = tile()
    if col == 0:
        d.ellipse((2, 11, 14, 15), fill="#30212b")
        d.ellipse((3, 2, 12, 13), fill="#984f54")
        d.ellipse((4, 1, 11, 12), fill=color)
        d.polygon([(5, 5), (7, 2), (9, 2), (7, 5), (7, 7), (5, 8)], fill="#fff3c6")
        d.line((7, 11, 10, 11), fill="#e3966d")
    elif col == 1:
        d.ellipse((1, 10, 14, 15), fill="#31232e")
        d.polygon([(3, 8), (4, 12), (11, 12), (13, 7), (10, 9), (8, 6), (6, 10)], fill=color)
        d.line((5, 12, 10, 12), fill="#995965")
    elif col == 5:
        d.polygon([(8, 1), (13, 6), (11, 12), (8, 14), (4, 12), (3, 6)], fill="#a36d4d")
        d.polygon([(8, 2), (12, 6), (10, 11), (7, 13), (4, 10), (4, 6)], fill=color)
        d.line((8, 4, 6, 8), fill="#fff2ba", width=2)
    else:
        d.ellipse((0, 4, 15, 12), fill="#171423")
        d.ellipse((1, 4, 14, 11), outline=color)
        d.line((3, 11, 11, 11), fill="#eee0ff" if col == 2 else "#e2ffe6")
        d.point((4, 2), fill=color)
        d.point((13, 13), fill=color)
    put(art, col, 13)

art, d = tile()
d.ellipse((2, 2, 13, 13), fill="#473040")
d.ellipse((3, 2, 12, 12), fill="#ba7958", outline="#ffce82")
d.ellipse((5, 4, 10, 10), fill="#e4a969")
d.line((7, 5, 7, 9), fill="#fff1b9")
put(art, 6, 13)

png(ATLAS, "dungeon.png", "Original Saramu tiles, sprites and icons drawn by tools/draw-art.py")

# The cover uses the same palette and sprite language as the playable dungeon.
w, h = 364, 296
cover = Image.new("RGB", (w, h))
d = ImageDraw.Draw(cover)
rng = random.Random(73)


def poly(points, color, outline=None):
    d.polygon(points, fill=color, outline=outline)


for y in range(h):
    for x in range(w):
        center = max(0, 1 - math.hypot((x - 182) / 194, (y - 164) / 170))
        amber = max(0, 1 - math.hypot((x - 183) / 89, (y - 144) / 116))
        noise = rng.choices((0, 1, 2, -1), (12, 4, 1, 3))[0]
        d.point((x, y), (int(15 + center * 34 + amber * 21) + noise,
                         int(13 + center * 13 + amber * 10) + noise,
                         int(24 + center * 26 + amber * 8) + noise))

# Receding brickwork, the dark vault, and its stepped carved rim.
for y in range(16, 178, 11):
    for x in range(-20 + (y % 2) * 10, w, 25):
        tone = int(max(0, 21 - abs(x - 182) / 10) * (0.5 + y / 400))
        d.line((x, y, x + rng.randrange(18, 25), y), fill=(22 + tone, 17 + tone // 2, 30 + tone))
        d.line((x + 21, y + 2, x + 21, y + 8), fill=(23 + tone, 17 + tone // 2, 32 + tone))
for off, color in [(0, "#1c1426"), (6, "#3b2437"), (9, "#603b48"), (11, "#825348"), (13, "#4d3040"),
                   (18, "#2e2032"), (24, "#49303e"), (27, "#a36a52"), (28, "#683e48")]:
    poly([(82 + off, 175), (82 + off, 91), (93 + off, 68), (116 + off, 44 + off // 2),
          (148 + off // 2, 29 + off), (182, 23 + off), (215 - off // 2, 29 + off),
          (248 - off, 44 + off // 2), (271 - off, 68), (282 - off, 91), (282 - off, 175)], color)
poly([(112, 176), (112, 98), (121, 78), (145, 60), (183, 52), (218, 60), (242, 78),
      (252, 98), (252, 176)], "#1f182d")
for i in range(35):
    x, y = rng.randrange(115, 251), rng.randrange(68, 169)
    color = rng.choice(["#55405b", "#835c65", "#a47875"])
    d.point((x, y), fill=color)
d.ellipse((140, 75, 224, 155), outline="#3d2946", width=2)
d.ellipse((147, 82, 217, 149), outline="#584053")
poly([(182, 79), (213, 115), (182, 151), (151, 115)], "#282037", "#634337")
d.line((182, 86, 182, 129), fill="#654457")
d.line((160, 107, 204, 107), fill="#654457")
d.line((181, 98, 181, 121), fill="#9b7168")
d.line((173, 108, 189, 108), fill="#9b7168")

# Floor tiles project toward the viewer. The paths have intentionally coarse edges.
poly([(101, 155), (260, 155), (362, 277), (363, 295), (0, 295), (0, 273)], "#241b2c")
for row, yy in enumerate(range(157, 296, 9)):
    for i in range(-7, 8):
        ratio = .51 + (yy - 151) / 109
        x = int(182 + i * 22 * ratio + (row % 2) * 10 * ratio)
        if abs(x - 182) > 85 + (yy - 155) * .86:
            continue
        right = int(x + 22 * ratio - 2)
        light = max(0, 1 - math.hypot((x - 183) / 163, (yy - 185) / 140))
        scale = rng.randrange(0, 9)
        tint = (int(36 + light * 20 + scale), int(26 + light * 8 + scale / 2), int(45 + light * 10 + scale))
        poly([(x, yy), (right, yy), (right + i, yy + 7), (x + i, yy + 7)], tint)
        d.line((x + 2, yy + 1, right - 2, yy + 1), fill=tuple(c + 6 for c in tint))

def pillar(x, y, height, width):
    d.rectangle((x - width, y + height - 9, x + width + 2, y + height + 3), fill="#201729")
    d.rectangle((x - width + 2, y, x + width - 1, y + height - 5), fill="#39273c")
    d.rectangle((x - width + 4, y + 2, x + width - 8, y + height - 5), fill="#584052")
    d.line((x - width + 5, y + 10, x - width + 5, y + height - 12), fill="#735063")
    for yy in (y, y + 3, y + height - 10, y + height - 5):
        d.rectangle((x - width, yy, x + width, yy + 2), fill="#6d4653")


for args in [(110, 89, 77, 8), (255, 89, 77, 8), (70, 105, 99, 11), (295, 105, 99, 11),
             (23, 121, 111, 14), (341, 121, 111, 14)]:
    pillar(*args)

for x, y in [(110, 102), (255, 102), (70, 126), (295, 126), (23, 146), (341, 146)]:
    for r, color in [(14, "#442932"), (11, "#633937"), (8, "#8e5240")]:
        d.ellipse((x - r, y - r, x + r, y + r), fill=color)
    poly([(x - 6, y + 3), (x - 4, y - 4), (x, y - 3), (x + 3, y - 10), (x + 7, y), (x + 4, y + 6)],
         "#ed955a")
    poly([(x - 3, y + 4), (x, y - 4), (x + 3, y + 3)], "#ffe2a0")
    d.rectangle((x - 5, y + 6, x + 5, y + 9), fill="#563441")

d.ellipse((122, 155, 243, 199), fill="#261b2d")
d.ellipse((125, 153, 241, 193), outline="#754a57")
d.ellipse((136, 155, 231, 186), outline="#a36c62")
d.ellipse((145, 151, 223, 176), fill="#5a3d4b", outline="#b18775")
d.rectangle((159, 157, 208, 166), fill="#785362")
d.line((158, 164, 206, 164), fill="#d19a79")

# The same sprites at a larger scale emphasize the egg and the player.
def stamp(col, row, x, y, scale):
    sprite = ATLAS.crop((col * 16, row * 16, col * 16 + 16, row * 16 + 16))
    sprite = sprite.resize((16 * scale, 16 * scale), Image.Resampling.NEAREST)
    cover.paste(sprite, (x, y), sprite)


stamp(0, 13, 158, 119, 3)
for coords in [(121, 163), (239, 157), (142, 122), (224, 129), (216, 103), (156, 110), (183, 131)]:
    x, y = coords
    d.line((x - 2, y, x + 2, y), fill="#f1ad78")
    d.line((x, y - 2, x, y + 2), fill="#f1ad78")
d.ellipse((154, 225, 214, 243), fill="#18232b")
stamp(6, 6, 160, 198, 3)

# Corner rubble and crystal clusters form the near foreground.
for x, y in [(18, 266), (55, 240), (310, 252), (346, 266), (94, 280), (278, 281)]:
    d.ellipse((x - 17, y - 1, x + 18, y + 10), fill="#171823")
    for n in range(rng.randrange(3, 6)):
        xx = x + rng.randrange(-13, 15)
        tall = rng.randrange(7, 22)
        poly([(xx - 3, y + 4), (xx - 5, y - tall + 4), (xx, y - tall),
              (xx + 5, y - tall + 3), (xx + 4, y + 4)], rng.choice(["#49776e", "#364e60", "#654778"]))
        d.line((xx, y - tall + 1, xx + 2, y - 1), fill=rng.choice(["#9ce2b4", "#a389c0", "#668b9f"]))
for _ in range(100):
    x, y = rng.randrange(w), rng.randrange(32, h - 10)
    if rng.random() < .42 and abs(x - 183) < 148:
        d.point((x, y), fill=rng.choice(["#996858", "#cf926f", "#69506a", "#a78b71"]))
png(cover, "cover.png", "Original Saramu pixel-art chamber drawn by tools/draw-art.py")
