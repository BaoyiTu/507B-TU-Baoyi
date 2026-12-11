"""去掉游离的碎块、裁掉透明边、导出统一尺寸的透明 WebP。"""
import sys, os
from collections import deque
from PIL import Image, ImageFilter

def largest_component_mask(alpha_small, thresh=40):
    w, h = alpha_small.size
    px = alpha_small.load()
    seen = bytearray(w * h)
    best, best_n = None, 0
    for sy in range(h):
        for sx in range(w):
            idx = sy * w + sx
            if seen[idx] or px[sx, sy] < thresh:
                continue
            comp = []
            dq = deque([(sx, sy)])
            seen[idx] = 1
            while dq:
                x, y = dq.popleft()
                comp.append((x, y))
                for nx, ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        ni = ny * w + nx
                        if not seen[ni] and px[nx, ny] >= thresh:
                            seen[ni] = 1
                            dq.append((nx, ny))
            if len(comp) > best_n:
                best_n, best = len(comp), comp
    mask = Image.new("L", (w, h), 0)
    mp = mask.load()
    for x, y in best or []:
        mp[x, y] = 255
    return mask, best_n

def process(src, dst, max_side=900):
    im = Image.open(src).convert("RGBA")
    alpha = im.getchannel("A")
    small = alpha.copy()
    small.thumbnail((640, 640))
    mask, n = largest_component_mask(small)
    if n == 0:
        mask = Image.new("L", small.size, 255)
    mask = mask.resize(im.size, Image.BILINEAR).filter(ImageFilter.GaussianBlur(0.6))
    alpha = Image.composite(alpha, Image.new("L", im.size, 0), mask)
    im.putalpha(alpha)
    bbox = alpha.getbbox()
    if not bbox:
        return False
    pad = int(max(bbox[2]-bbox[0], bbox[3]-bbox[1]) * 0.03)
    bbox = (max(0, bbox[0]-pad), max(0, bbox[1]-pad), min(im.width, bbox[2]+pad), min(im.height, bbox[3]+pad))
    im = im.crop(bbox)
    im.thumbnail((max_side, max_side), Image.LANCZOS)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, "WEBP", quality=88, method=6)
    print(f"{os.path.basename(dst):28s} {im.size[0]}x{im.size[1]}  {os.path.getsize(dst)//1024}KB")
    return True

if __name__ == "__main__":
    process(sys.argv[1], sys.argv[2])
