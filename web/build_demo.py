"""Bangun versi statis (tanpa PHP) ke ../docs untuk GitHub Pages.
Jalankan:  python web/build_demo.py   (setelah `npm run build` di web/ui bila katalog berubah)
"""
import shutil, pathlib, re
root = pathlib.Path(__file__).resolve().parent
out = root.parent / "docs"
pub = root / "public"
if out.exists():
    shutil.rmtree(out)
out.mkdir()
for f in ("index.html", "toko.html", "style.css", "app.js"):
    shutil.copy(pub / f, out / f)
shutil.copytree(pub / "katalog", out / "katalog")
if (pub.joinpath("foto").exists()):
    shutil.copytree(pub / "foto", out / "foto")
shutil.copy(root / "demo" / "static-api.js", out / "static-api.js")
(out / ".nojekyll").write_text("")

def inject(path, tag, before):
    t = path.read_text(encoding="utf-8")
    assert before in t, (path, before)
    path.write_text(t.replace(before, tag + "\n" + before, 1), encoding="utf-8")

inject(out / "index.html", '<script src="static-api.js"></script>', '<script src="app.js"')
inject(out / "toko.html", '<script src="static-api.js"></script>', '<script src="kontak.local.js"')
k = out / "katalog" / "index.html"
t = k.read_text(encoding="utf-8")
m = re.search(r'<script type="module"', t)
assert m
k.write_text(t[:m.start()] + '<script src="../static-api.js"></script>\n' + t[m.start():], encoding="utf-8")
print("OK ->", out)
