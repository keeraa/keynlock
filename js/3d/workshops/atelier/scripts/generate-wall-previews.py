"""Build the Atelier wall textures from the repository's paintings (Pillow required)."""

import io
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageCms, ImageOps


atelier = Path(__file__).resolve().parents[1]
originals = atelier.parents[3] / "assets" / "restoration"
previews = atelier / "src" / "assets" / "wall-previews"
previews.mkdir(parents=True, exist_ok=True)
catalog = subprocess.check_output(
    [
        "node", "--input-type=module", "-e",
        "import { fileURLToPath } from 'node:url';"
        "import { paintings } from './src/atelier-config.js';"
        "import { PAINTINGS_BASE } from './src/painting-catalog.js';"
        "console.log(JSON.stringify(paintings.map(art => [art.id,"
        "art.image.startsWith(PAINTINGS_BASE) ? decodeURIComponent(art.image.slice(PAINTINGS_BASE.length))"
        " : fileURLToPath(art.image)])));",
    ],
    cwd=atelier,
    text=True,
)
srgb = ImageCms.createProfile("sRGB")
for artwork, source in json.loads(catalog):
    with Image.open(originals / source) as image:
        picture = ImageOps.exif_transpose(image)
        profile = picture.info.get("icc_profile")
        if profile:
            try:
                picture = ImageCms.profileToProfile(picture, io.BytesIO(profile), srgb, outputMode="RGB")
            except ImageCms.PyCMSError:
                picture = picture.convert("RGB")
        picture.thumbnail((480, 480), Image.Resampling.LANCZOS)
        picture.convert("RGB").save(previews / f"{artwork}.webp", quality=87, method=6)
