import json, re, os

kit = r"C:\Users\HP\makefun\radar-kit\token-radar-01-kit"
snap = json.load(open(os.path.join(kit, "input", "snapshot.json"), encoding="utf-8"))
board = json.load(open(r"C:\Users\HP\makefun\radar-repo\out\board.json", encoding="utf-8"))
rows = board["rows"]
protos = {p["slug"] for p in snap["protocols"]}
watch = set(snap["watchlist"])

fails = []
n = len(rows)
if not (100 <= n <= 4000): fails.append(f"row count {n}")
slugs = [r["slug"] for r in rows]
if len(set(slugs)) != n: fails.append("duplicate slugs")
bad = [s for s in slugs if s not in protos]
if bad: fails.append(f"slugs not in snapshot: {bad[:5]}")
missing = watch - set(slugs)
if missing: fails.append(f"watchlist missing: {sorted(missing)[:5]}")
ranks = sorted(r["rank"] for r in rows)
if ranks != list(range(1, n + 1)): fails.append("ranks not 1..N")
for i in range(1, n):
    if rows[i]["implied_value_usd"] > rows[i-1]["implied_value_usd"]:
        fails.append(f"value rises at rank {i+1}")
        break
vals = {r["implied_value_usd"] for r in rows}
if n >= 2 and len(vals) == 1: fails.append("all values equal")
for r in rows:
    if not isinstance(r["implied_value_usd"], int) or r["implied_value_usd"] <= 0 or r["implied_value_usd"] > 100_000_000_000_000:
        fails.append(f"bad implied {r['slug']}"); break
    if not isinstance(r["rank"], int) or r["rank"] <= 0: fails.append(f"bad rank {r['slug']}"); break
    if not r.get("name"): fails.append(f"empty name {r['slug']}"); break
    fs = r.get("farm_steps")
    if not isinstance(fs, list) or not (3 <= len(fs) <= 12): fails.append(f"farm_steps count {r['slug']}"); break
    for s in fs:
        if not isinstance(s, str) or not (20 <= len(s.strip()) <= 600):
            fails.append(f"farm step len {r['slug']}: {len(s) if isinstance(s,str) else type(s)}"); break
    if "http://" in json.dumps(r) or "https://" in json.dumps(r): fails.append(f"url in row {r['slug']}"); break

# dashboard checks
dd = r"C:\Users\HP\makefun\radar-repo\dashboard"
files = []
for root, dirs, fs2 in os.walk(dd):
    for f in fs2:
        p = os.path.join(root, f)
        files.append((os.path.relpath(p, dd), os.path.getsize(p)))
names = [f for f, _ in files]
if "index.html" not in names: fails.append("no index.html")
if not any(f.endswith(".css") for f in names): fails.append("no css")
if not any(f.endswith(".js") for f in names): fails.append("no js")
total = sum(s for _, s in files)
for f, _ in files:
    if not re.match(r"^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$", f): fails.append(f"bad name {f}")
    if not re.match(r"^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$", os.path.basename(f)): fails.append(f"bad base {f}")
print("dashboard files:", sorted(files), "total:", total)
if total > 4 * 1024 * 1024: fails.append("dashboard > 4MiB")
if len(files) > 400: fails.append("dashboard > 400 files")

# no http(s) in html attributes, css, js imports
import html.parser
class P(html.parser.HTMLParser):
    def __init__(self): super().__init__(); self.hits = []
    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if v and ("http://" in v or "https://" in v): self.hits.append((tag, k, v[:80]))
for f in names:
    path = os.path.join(dd, f)
    txt = open(path, encoding="utf-8").read()
    if f.endswith(".html"):
        p = P(); p.feed(txt)
        for h in p.hits: fails.append(f"url attr {f} {h}")
    if f.endswith(".css") and re.search(r"url\(\s*['\"]?https?:", txt): fails.append(f"url() in css {f}")
    if f.endswith(".js"):
        for m in re.finditer(r"(import|export)[^;'\"]*from\s*['\"](https?:[^'\"]+)|require\(\s*['\"](https?:[^'\"]+)|import\(\s*['\"](https?:[^'\"]+)", txt):
            fails.append(f"url import {f}: {m.group(0)[:60]}")

# screenshots
sd = r"C:\Users\HP\makefun\radar-repo\screenshots"
from PIL import Image
for f in sorted(os.listdir(sd)):
    p = os.path.join(sd, f)
    size = os.path.getsize(p)
    im = Image.open(p)
    w, h = im.size
    ok = 300 * 1024 <= size <= 350 * 1024
    print(f"screenshot {f}: {size} bytes ({size/1024:.0f} KB) {w}x{h} {'OK' if ok else 'OUT OF 300-350KB'}")
    if size > 512 * 1024: fails.append(f"screenshot too big {f}")
    if max(w, h) > 1440: fails.append(f"screenshot long side {f}")
    if min(w, h) < 800: fails.append(f"screenshot short side {f}")
    if im.format not in ("PNG", "JPEG"): fails.append(f"screenshot format {f}")

# dossier
import subprocess
dj = json.load(open(r"C:\Users\HP\makefun\radar-repo\out\dossier.json", encoding="utf-8"))
dsize = os.path.getsize(r"C:\Users\HP\makefun\radar-repo\out\dossier.json")
print("dossier bytes:", dsize, "keys:", list(dj.keys())[:6])
if dsize > 1.5 * 1024 * 1024: fails.append("dossier > 1.5MiB")

# text cap: dashboard source total
src_ext = (".html", ".css", ".js", ".json", ".mjs", ".svg", ".md", ".txt")
src_total = sum(s for f, s in files if f.lower().endswith(src_ext))
print("dashboard source bytes:", src_total, "/ 65536")

# board size
bs = os.path.getsize(r"C:\Users\HP\makefun\radar-repo\out\board.json")
print("board.json bytes:", bs, "/ 8MiB")
if bs > 8 * 1024 * 1024: fails.append("board > 8MiB")

print()
if fails:
    print("FAILS:")
    for f in fails: print(" -", f)
else:
    print("ALL GATE CHECKS PASS")
