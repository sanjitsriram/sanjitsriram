"""Snap a traced pixel-art figure back onto its pixel grid.

  1. Render the SVG with Chrome (transparent or white background both work):
       chrome --headless=new --default-background-color=00000000 --window-size=1177,1336
              --screenshot=me2-render.png me2-original.svg
  2. python pixelize.py me2-render.png me2-pixels.json

Finds the grid pitch and offset itself, removes a plain background, merges near-identical
shades, and finds the eyes (dark blocks surrounded by skin) so they can blink.
"""
import json
import sys
from collections import Counter, deque
from math import dist
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA')
W, H = im.size
px = im.load()

# 1. background: flood-fill near-white from the edges to transparent (the black outline stops it)
q = deque((x, y) for x in range(W) for y in (0, H - 1))
q.extend((x, y) for y in range(H) for x in (0, W - 1))
seen = set()
while q:
    x, y = q.popleft()
    if (x, y) in seen or not (0 <= x < W and 0 <= y < H):
        continue
    seen.add((x, y))
    r, g, b, a = px[x, y]
    if a < 20 or min(r, g, b) > 238:
        px[x, y] = (0, 0, 0, 0)
        q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
x0, y0, x1, y1 = im.getbbox()


def get(x, y):
    x, y = round(x), round(y)
    return px[x, y] if 0 <= x < W and 0 <= y < H else (0, 0, 0, 0)


# 2. grid: the pitch and offset where colour inside each cell varies least
def spread(p, ox, oy):
    s = n = 0
    y = oy + p / 2
    while y < y1:
        x = ox + p / 2
        while x < x1:
            if x > x0 and y > y0:
                a, b, c = get(x - p * .3, y - p * .3), get(x + p * .3, y + p * .3), get(x + p * .3, y - p * .3)
                if a[3] > 20 or b[3] > 20:
                    s += sum(abs(a[i] - b[i]) + abs(a[i] - c[i]) for i in range(3)); n += 1
            x += p * 3
        y += p * 3
    return s / max(n, 1)


best = min(((spread(p / 100, ox, oy), p / 100, ox, oy)
            for p in range(900, 1110, 5) for ox in range(0, 11) for oy in range(0, 11)))
_, P, OX, OY = best
print(f'grid pitch {P:.2f}px offset {OX},{OY}')

# 3. sample each cell by majority vote of 9 points
c0, c1 = int((x0 - OX) // P) - 1, int((x1 - OX) // P) + 1
r0, r1 = int((y0 - OY) // P) - 1, int((y1 - OY) // P) + 1
cells = []
for r in range(r0, r1 + 1):
    row = []
    for c in range(c0, c1 + 1):
        votes = Counter()
        for fx in (.3, .5, .7):
            for fy in (.3, .5, .7):
                pr, pg, pb, pa = get(OX + (c + fx) * P, OY + (r + fy) * P)
                votes[None if pa < 128 else (pr, pg, pb)] += 1
        row.append(votes.most_common(1)[0][0])
    cells.append(row)

# 4. palette: merge shades closer than 22
count = Counter(c for row in cells for c in row if c)
pal, idx_of = [], {}
for col, _ in count.most_common():
    hit = next((i for i, v in enumerate(pal) if dist(v, col) < 22), None)
    if hit is None:
        pal.append(col); hit = len(pal) - 1
    idx_of[col] = hit
grid = [[idx_of[c] if c else -1 for c in row] for row in cells]
while all(v < 0 for v in grid[0]): grid.pop(0)
while all(v < 0 for v in grid[-1]): grid.pop()
while all(row[0] < 0 for row in grid): [row.pop(0) for row in grid]
while all(row[-1] < 0 for row in grid): [row.pop() for row in grid]
h, w = len(grid), len(grid[0])

# 5. no brand marks: purple on the shoes (bottom 12%) becomes the nearest shoe colour around it
purple = [i for i, (r, g, b) in enumerate(pal) if b > g + 25 and r > g + 10]
for y in range(int(h * .88), h):
    for x in range(w):
        if grid[y][x] in purple:
            around = Counter(grid[v][u] for u in range(x - 3, x + 4) for v in range(y - 2, y + 3)
                             if 0 <= u < w and 0 <= v < h and grid[v][u] >= 0 and grid[v][u] not in purple)
            if around:
                grid[y][x] = around.most_common(1)[0][0]

# 6. eyes: dark blocks whose whole border is skin (or white shine)
skin = pal.index(min(pal, key=lambda v: dist(v, (250, 200, 160))))
dark = pal.index(min(pal, key=sum))
white = pal.index(min(pal, key=lambda v: dist(v, (250, 249, 250))))
seen, eyes = set(), []
for y in range(h):
    for x in range(w):
        if grid[y][x] != dark or (x, y) in seen:
            continue
        stack, comp, border = [(x, y)], [], set()
        seen.add((x, y))
        while stack:
            a, b = stack.pop(); comp.append((a, b))
            for u, v in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                if 0 <= u < w and 0 <= v < h:
                    if grid[v][u] == dark:
                        if (u, v) not in seen:
                            seen.add((u, v)); stack.append((u, v))
                    else:
                        border.add(grid[v][u])
        if 6 <= len(comp) <= 40 and border <= {skin, white}:
            eyes += [list(p) for p in comp]

json.dump({
    'w': w, 'h': h, 'skin': skin,
    'pal': ['#%02x%02x%02x' % c for c in pal],
    'grid': [''.join('.' if v < 0 else chr(48 + v) for v in row) for row in grid],
    'eyes': eyes,
}, open(out, 'w'), indent=0)
print(w, 'x', h, 'cells,', len(pal), 'colours,', len(eyes), 'eye cells')
