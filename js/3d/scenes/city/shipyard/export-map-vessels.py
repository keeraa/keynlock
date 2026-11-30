"""Repack the SIKISI vessel GLBs for the city map. Requires Pillow."""

import argparse
import io
import json
import struct
from pathlib import Path

LODS = {"schooner": 1, "cutter": 1, "tug": 1, "ferry": 2, "skiff": 2}
WEBP = "EXT_texture_webp"


def pad(data, char=b"\0"):
    return data + char * (-len(data) % 4)


def repack(data):
    from PIL import Image

    json_length, = struct.unpack_from("<I", data, 12)
    metadata = json.loads(data[20:20 + json_length])
    original = memoryview(data)[28 + json_length:]
    image_views = {image["bufferView"]: image for image in metadata["images"]}
    packed = bytearray()

    for index, view in enumerate(metadata["bufferViews"]):
        offset = view.get("byteOffset", 0)
        payload = original[offset:offset + view["byteLength"]]
        if index in image_views:
            with Image.open(io.BytesIO(payload)) as source:
                mode = "RGBA" if "A" in source.getbands() or "transparency" in source.info else "RGB"
                image = source.convert(mode)
            image.thumbnail((512, 512), Image.Resampling.LANCZOS)
            buffer = io.BytesIO()
            image.save(buffer, "WEBP", quality=84, method=6)
            payload = buffer.getvalue()
            image_views[index]["mimeType"] = "image/webp"
        view["byteOffset"] = len(packed)
        view["byteLength"] = len(payload)
        packed.extend(payload)
        packed.extend(bytes(-len(packed) % 4))

    for texture in metadata["textures"]:
        texture.setdefault("extensions", {})[WEBP] = {"source": texture.pop("source")}
    for key in ("extensionsUsed", "extensionsRequired"):
        metadata.setdefault(key, []).append(WEBP)
    metadata["buffers"][0]["byteLength"] = len(packed)
    document = pad(json.dumps(metadata, ensure_ascii=False, separators=(",", ":")).encode(), b" ")
    header = struct.pack("<4sII", b"glTF", 2, 28 + len(document) + len(packed))
    return header + struct.pack("<I4s", len(document), b"JSON") + document + struct.pack("<I4s", len(packed), b"BIN\0") + packed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path, help="Synchronized vendor/sikisi/model directory")
    args = parser.parse_args()
    output = Path(__file__).resolve().parents[1] / "assets" / "map" / "vessels"
    output.mkdir(parents=True, exist_ok=True)
    for name, lod in LODS.items():
        source = args.models / f"keynlock-vessel-{name}" / f"{name}-lod{lod}.glb"
        data = repack(source.read_bytes())
        (output / f"{name}.glb").write_bytes(data)
        print(f"{name}: {source.stat().st_size:,} → {len(data):,} bytes")


if __name__ == "__main__":
    main()
