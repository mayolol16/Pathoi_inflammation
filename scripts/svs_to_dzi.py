#!/usr/bin/env python3
"""Convert an Aperio .svs into a Deep Zoom (DZI) tile pyramid for OpenSeadragon.
Pure-Python (tiffslide + Pillow); no libvips/openslide system libs needed.
Usage: svs_to_dzi.py in.svs out_dir name [--tile 512] [--q 75] [--workers 8]
Output: out_dir/name.dzi and out_dir/name_files/<level>/<col>_<row>.jpg
"""
import argparse, math, os, sys
from multiprocessing import Pool
from PIL import Image
import tiffslide

A = None
_slide = None


def init(a):
    global A, _slide
    A = a
    _slide = tiffslide.TiffSlide(a["src"])


def do_row(job):
    level, row = job
    a = A
    maxl, T = a["maxl"], a["tile"]
    ds = 2 ** (maxl - level)
    lw, lh = max(1, math.ceil(a["w"] / ds)), max(1, math.ceil(a["h"] / ds))
    cols = math.ceil(lw / T)
    # best slide level with downsample <= ds
    sl = max(i for i, d in enumerate(_slide.level_downsamples) if d <= ds + 1e-6)
    sd = _slide.level_downsamples[sl]
    outdir = os.path.join(a["files"], str(level))
    os.makedirs(outdir, exist_ok=True)
    y0, th = row * T, min(T, lh - row * T)
    for col in range(cols):
        x0, tw = col * T, min(T, lw - col * T)
        # region in level-0 coords
        rw, rh = max(1, round(tw * ds / sd)), max(1, round(th * ds / sd))
        img = _slide.read_region((int(x0 * ds), int(y0 * ds)), sl, (rw, rh))
        bg = Image.new("RGB", img.size, (255, 255, 255))
        bg.paste(img, mask=img.split()[3] if img.mode == "RGBA" else None)
        if bg.size != (tw, th):
            bg = bg.resize((tw, th), Image.LANCZOS)
        bg.save(os.path.join(outdir, f"{col}_{row}.jpg"), quality=a["q"], optimize=False)
    return level, row


def main():
    p = argparse.ArgumentParser()
    p.add_argument("src"); p.add_argument("out"); p.add_argument("name")
    p.add_argument("--tile", type=int, default=512)
    p.add_argument("--q", type=int, default=75)
    p.add_argument("--workers", type=int, default=os.cpu_count() or 4)
    p.add_argument("--min-level", type=int, default=0)
    args = p.parse_args()
    s = tiffslide.TiffSlide(args.src)
    w, h = s.dimensions
    maxl = math.ceil(math.log2(max(w, h)))
    files = os.path.join(args.out, f"{args.name}_files")
    os.makedirs(files, exist_ok=True)
    with open(os.path.join(args.out, f"{args.name}.dzi"), "w") as f:
        f.write(f'<?xml version="1.0" encoding="UTF-8"?>\n<Image xmlns="http://schemas.microsoft.com/deepzoom/2008" '
                f'Format="jpg" Overlap="0" TileSize="{args.tile}"><Size Width="{w}" Height="{h}"/></Image>\n')
    a = dict(src=args.src, files=files, tile=args.tile, q=args.q, w=w, h=h, maxl=maxl)
    jobs = []
    for level in range(maxl, args.min_level - 1, -1):
        ds = 2 ** (maxl - level)
        lh = max(1, math.ceil(h / ds))
        jobs += [(level, r) for r in range(math.ceil(lh / args.tile))]
    print(f"{w}x{h}, levels {args.min_level}..{maxl}, {len(jobs)} tile rows", flush=True)
    with Pool(args.workers, initializer=init, initargs=(a,)) as pool:
        for i, _ in enumerate(pool.imap_unordered(do_row, jobs), 1):
            if i % 50 == 0 or i == len(jobs):
                print(f"{i}/{len(jobs)} rows", flush=True)


if __name__ == "__main__":
    main()
