"""SCENE 00 철조망: Codex 원본(wire_raw.png)을 위아래 여백만 잘라 public/images/s00/wire.webp 로 저장.
저장소 루트에서 실행: python3 docs/ref/images/assets/codex/s00/process.py"""
from pathlib import Path
from PIL import Image

here = Path(__file__).resolve().parent
im = Image.open(here / "wire_raw.png").convert("RGBA")
im = im.crop((0, 58, im.width, 156))          # 철사(가운데) 위아래 여백 제거, 아래 핏자국은 남긴다
im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
out = Path("public/images/s00/wire.webp")
out.parent.mkdir(parents=True, exist_ok=True)
im.save(out, "WEBP", quality=88, method=6)
print(out, im.size, out.stat().st_size)
