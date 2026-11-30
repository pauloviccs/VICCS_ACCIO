"""Gera o conjunto completo de icones do Accio RP Launcher a partir de logohigh_4x.jpg."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[2]
SOURCE_LOGO = ROOT / ".agent" / "assets" / "IDV_Logo" / "logohigh_4x.jpg"
TAURI_ICONS = ROOT / "launcher" / "src-tauri" / "icons"
PUBLIC_DIR = ROOT / "launcher" / "public"


def create_rounded_emblem(source: Image.Image, size: int) -> Image.Image:
    """Recorta e enquadra o brasao oficial em formato quadrado com cantos suaves para Windows/Web."""
    square = ImageOps.fit(source.convert("RGBA"), (size, size), method=Image.Resampling.LANCZOS)
    radius = max(4, int(size * 0.16))
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(square, (0, 0), mask)
    return out


def main() -> None:
    if not SOURCE_LOGO.exists():
        raise FileNotFoundError(f"Logo oficial nao encontrado: {SOURCE_LOGO}")

    TAURI_ICONS.mkdir(parents=True, exist_ok=True)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)

    source = Image.open(SOURCE_LOGO)

    png_targets = {
        "32x32.png": 32,
        "128x128.png": 128,
        "128x128@2x.png": 256,
        "icon.png": 512,
        "Square30x30Logo.png": 30,
        "Square44x44Logo.png": 44,
        "Square71x71Logo.png": 71,
        "Square89x89Logo.png": 89,
        "Square107x107Logo.png": 107,
        "Square142x142Logo.png": 142,
        "Square150x150Logo.png": 150,
        "Square284x284Logo.png": 284,
        "Square310x310Logo.png": 310,
        "StoreLogo.png": 50,
    }

    for filename, px in png_targets.items():
        img = create_rounded_emblem(source, px)
        img.save(TAURI_ICONS / filename, format="PNG")

    ico_base = create_rounded_emblem(source, 256)
    ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    ico_base.save(TAURI_ICONS / "icon.ico", format="ICO", sizes=ico_sizes)
    ico_base.save(PUBLIC_DIR / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    create_rounded_emblem(source, 128).save(PUBLIC_DIR / "favicon.png", format="PNG")

    print(f"Icones gerados com sucesso em {TAURI_ICONS} e {PUBLIC_DIR}")


if __name__ == "__main__":
    main()

