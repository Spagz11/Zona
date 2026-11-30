# Generates the home-screen icons as pixel art (32x32 upscaled).
import zlib, struct, random, sys, os

random.seed(7)
N = 32
bg = (13, 15, 12)
img = [[bg for _ in range(N)] for _ in range(N)]
# subtle vignette/noise background
for y in range(N):
    for x in range(N):
        d = ((x - 15.5) ** 2 + (y - 15.5) ** 2) ** 0.5 / 22
        v = max(0, 1 - d)
        n = random.randint(-2, 2)
        img[y][x] = (int(14 + 18 * v) + n, int(17 + 22 * v) + n, int(13 + 14 * v) + n)
# spruce silhouettes along the bottom
def tree(cx, base, h, col):
    for i in range(h):
        y = base - i
        half = max(0, (h - i) // 2 - (1 if i % 3 == 0 else 0))
        for x in range(cx - half, cx + half + 1):
            if 0 <= x < N and 0 <= y < N:
                img[y][x] = col
for cx, h in [(3, 9), (8, 12), (13, 8), (20, 10), (25, 13), (30, 9)]:
    tree(cx, 31, h, (22, 33, 23))
# blocky Z
Z = [
    "XXXXXXXXXXXXXX",
    "XXXXXXXXXXXXXX",
    "          XXX ",
    "         XXX  ",
    "        XXX   ",
    "       XXX    ",
    "      XXX     ",
    "     XXX      ",
    "    XXX       ",
    "   XXX        ",
    "XXXXXXXXXXXXXX",
    "XXXXXXXXXXXXXX",
]
ox, oy = 9, 6
for j, row in enumerate(Z):
    for i, c in enumerate(row):
        if c == 'X':
            # shadow
            if 0 <= oy + j + 1 < N and 0 <= ox + i + 1 < N and Z[j + 1][i] != 'X' if j + 1 < len(Z) else True:
                pass
            r = random.randint(-8, 8)
            img[oy + j][ox + i] = (184 + r, 196 + r, 122 + r // 2)
for j, row in enumerate(Z):
    for i, c in enumerate(row):
        if c == 'X':
            y, x = oy + j + 1, ox + i + 1
            below = Z[j + 1][i + 1] if j + 1 < len(Z) and i + 1 < len(row) else ' '
            if below != 'X' and y < N and x < N:
                img[y][x] = (8, 9, 7)

def write_png(path, size):
    raw = b''
    for y in range(size):
        raw += b'\x00'
        row = img[y * N // size]
        raw += b''.join(bytes(max(0, min(255, c)) for c in row[x * N // size]) for x in range(size))
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    open(path, 'wb').write(png)

out = sys.argv[1]
for sz in (180, 192, 512):
    write_png(os.path.join(out, f'icon-{sz}.png'), sz)
