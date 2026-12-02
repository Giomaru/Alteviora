"""Optimización reproducible, sin regenerar ni cambiar el contenido de las fotos."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageOps

assets = Path(__file__).resolve().parents[1] / 'public' / 'assets'
manifest = json.load(sys.stdin)
for item in manifest:
    name, source = item['name'], Path(item['source'])
    if not source.exists():
        raise FileNotFoundError(source)
    portrait = item.get('portrait', False)
    size = (720, 900) if portrait else (1536, 1024) if name == 'consulta' else (1200, 800)
    small = (360, 450) if portrait else (768, 512) if name == 'consulta' else (600, 400)
    with Image.open(source) as original:
        photo = ImageOps.exif_transpose(original).convert('RGB')
        photo = ImageOps.fit(photo, size, method=Image.Resampling.LANCZOS, centering=(.5, .3) if portrait else (.5, .5))
        photo.save(assets / f'{name}.webp', 'WEBP', quality=85, method=6)
        photo.resize(small, Image.Resampling.LANCZOS).save(assets / f'{name}-small.webp', 'WEBP', quality=82, method=6)
    print(f'{name}: {(assets / (name + ".webp")).stat().st_size:,} bytes')
