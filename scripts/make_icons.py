"""Generate the Scrcpy-GUI app icon and Windows .ico from the source artwork."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "icon.png"
BUILD = ROOT / "build"
ASSETS = ROOT / "src" / "renderer" / "src" / "assets"
SIZE = 1024


def lerp(a: int, b: int, t: float) -> int:
    return round(a + (b - a) * t)


def gradient(size: int, top: tuple[int, int, int], bottom: tuple[int, int, int]) -> Image.Image:
    img = Image.new("RGB", (size, size))
    draw = ImageDraw.Draw(img)
    for y in range(size):
        t = y / (size - 1)
        draw.line([(0, y), (size, y)], fill=(lerp(top[0], bottom[0], t), lerp(top[1], bottom[1], t), lerp(top[2], bottom[2], t)))
    return img


def main() -> None:
    BUILD.mkdir(parents=True, exist_ok=True)
    ASSETS.mkdir(parents=True, exist_ok=True)

    source = Image.open(SOURCE).convert("RGBA")
    bbox = source.getchannel("A").getbbox()
    if bbox:
        source = source.crop(bbox)

    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))

    # Soft vertical accent gradient
    base = gradient(SIZE, (91, 141, 255), (124, 108, 255)).convert("RGBA")

    # Radial highlight in the upper left for a soft, glassy feel
    glow = Image.new("L", (SIZE, SIZE), 0)
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-SIZE * 0.25, -SIZE * 0.35, SIZE * 0.8, SIZE * 0.65], fill=120)
    glow = glow.filter(ImageFilter.GaussianBlur(SIZE * 0.12))
    highlight = Image.new("RGBA", (SIZE, SIZE), (255, 255, 255, 0))
    highlight.putalpha(glow)
    base = Image.alpha_composite(base, highlight)

    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, SIZE - 1, SIZE - 1], radius=int(SIZE * 0.235), fill=255)
    canvas.paste(base, (0, 0), mask)

    # Character with a soft drop shadow
    target_w = int(SIZE * 0.82)
    ratio = target_w / source.width
    target_h = int(source.height * ratio)
    character = source.resize((target_w, target_h), Image.LANCZOS)
    cx = (SIZE - target_w) // 2
    cy = int(SIZE * 0.56) - target_h // 2

    shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    shadow.paste((24, 32, 64, 110), (cx, cy + int(SIZE * 0.015)), character)
    shadow = shadow.filter(ImageFilter.GaussianBlur(int(SIZE * 0.022)))
    canvas = Image.alpha_composite(canvas, shadow)
    canvas.alpha_composite(character, (cx, cy))

    # Gentle inner border
    border = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    ImageDraw.Draw(border).rounded_rectangle(
        [2, 2, SIZE - 3, SIZE - 3], radius=int(SIZE * 0.235), outline=(255, 255, 255, 46), width=max(2, SIZE // 300)
    )
    canvas = Image.alpha_composite(canvas, border)

    icon_1024 = canvas
    for size in (512, 256, 128, 64, 48, 32, 24, 16):
        icon_1024.resize((size, size), Image.LANCZOS).save(BUILD / f"icon-{size}.png")

    icon_512 = icon_1024.resize((512, 512), Image.LANCZOS)
    icon_512.save(BUILD / "icon.png")
    icon_512.save(ASSETS / "icon.png")
    character_h = 720
    character_w = int(source.width * (character_h / source.height))
    source.resize((character_w, character_h), Image.LANCZOS).save(ASSETS / "character.png")
    icon_1024.resize((256, 256), Image.LANCZOS).save(BUILD / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print(f"Wrote icons to {BUILD} and {ASSETS}")


if __name__ == "__main__":
    main()
