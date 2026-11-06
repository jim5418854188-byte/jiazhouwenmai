#!/usr/bin/env python3
"""
历史图片瘦身：把 public/images 下过大的 jpg 压到指定最长边 + JPEG 质量，
**保持文件名与扩展名不变**，因此 src/data/*.json 里的 139 处图片引用零改动。

用法（项目根目录）：
    python scripts/optimize-images.py --dry-run          # 只看收益，不改文件
    python scripts/optimize-images.py                    # 实际压缩（默认只处理 >1MB 的图）
    python scripts/optimize-images.py --threshold 300000 # 连 300KB 以上的一起处理
    python scripts/optimize-images.py --max-edge 2000 --quality 82

可回滚：public/images 已纳入 git，执行 `git checkout -- public/images/` 即可恢复原图。
依赖：Pillow（python -m pip install Pillow）
"""
import argparse
import os
import sys
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:
    sys.exit("缺少 Pillow，请先执行：python -m pip install Pillow")

ROOT = Path(__file__).resolve().parent.parent
IMG_DIR = ROOT / "public" / "images"


def human(n: int) -> str:
    return f"{n / 1024 / 1024:.2f}M" if n >= 1024 * 1024 else f"{n / 1024:.0f}K"


def optimize(path: Path, max_edge: int, quality: int, dry: bool):
    before = path.stat().st_size
    tmp = path.with_name(path.stem + ".__opt_tmp__.jpg")
    try:
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im)  # 先按 EXIF 摆正，避免压缩后图片旋转
            if im.mode != "RGB":
                im = im.convert("RGB")
            w, h = im.size
            scale = min(1.0, max_edge / max(w, h))
            nw, nh = (max(1, round(w * scale)), max(1, round(h * scale)))
            if scale < 1:
                im = im.resize((nw, nh), Image.LANCZOS)
            im.save(tmp, "JPEG", quality=quality, optimize=True, progressive=True)
        after = tmp.stat().st_size
        if after >= before * 0.95:
            return before, before, f"跳过（收益 <5%）{w}x{h}"
        if dry:
            return before, after, f"预览 {w}x{h} → {nw}x{nh}"
        os.replace(tmp, path)  # 原子覆盖，文件名不变
        return before, after, f"{w}x{h} → {nw}x{nh}"
    finally:
        if tmp.exists():
            tmp.unlink()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--threshold", type=int, default=1024 * 1024, help="只处理大于此字节数的图，默认 1MB")
    ap.add_argument("--max-edge", type=int, default=2000, help="最长边像素，默认 2000")
    ap.add_argument("--quality", type=int, default=82, help="JPEG 质量，默认 82")
    ap.add_argument("--dry-run", action="store_true", help="只预览收益，不写文件")
    args = ap.parse_args()

    if not IMG_DIR.is_dir():
        sys.exit(f"找不到图片目录：{IMG_DIR}")

    files = sorted(
        (p for p in IMG_DIR.glob("*.jpg") if p.stat().st_size > args.threshold),
        key=lambda p: -p.stat().st_size,
    )
    print(f"目录：{IMG_DIR}")
    print(f"待处理：{len(files)} 张（> {human(args.threshold)}），最长边 {args.max_edge}px / JPEG q{args.quality}")
    if args.dry_run:
        print("*** 预览模式，不会修改任何文件 ***")
    print("-" * 78)

    total_before = total_after = 0
    changed = 0
    for p in files:
        b, a, note = optimize(p, args.max_edge, args.quality, args.dry_run)
        total_before += b
        total_after += a
        if a < b * 0.95:
            changed += 1
        print(f"  {p.name:<38} {human(b):>7} → {human(a):>7}   {note}")

    print("-" * 78)
    print(f"合计：{human(total_before)} → {human(total_after)}，"
          f"节省 {human(total_before - total_after)}（{(1 - total_after / total_before) * 100:.1f}%）"
          f"，实际变更 {changed} 张")

    if not args.dry_run and changed:
        # 逐张校验仍可解码，避免写出坏图
        bad = []
        for p in files:
            try:
                with Image.open(p) as im:
                    im.verify()
            except Exception as e:
                bad.append(f"{p.name}: {e}")
        if bad:
            print("✗ 以下文件校验失败，请用 git checkout -- public/images/ 回滚：", file=sys.stderr)
            for x in bad:
                print("   " + x, file=sys.stderr)
            sys.exit(1)
        print("✓ 全部文件可正常解码；文件名未变，引用无需修改。")


if __name__ == "__main__":
    main()
