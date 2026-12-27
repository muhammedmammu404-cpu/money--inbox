"""Builds the web preview from the app's own pages and sample data. Usage: make.py OUT_DIR < ledger.json"""
import json, pathlib, shutil, sys, time
root = pathlib.Path(__file__).resolve().parent.parent
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
assets = root / 'app/src/main/assets'
for f in ('app.js', 'wallet3d.js', 'style.css', 'figtree.woff2', 'playfair-700.woff2', 'playfair-900.woff2'): shutil.copy(assets / f, out / f)
page = (assets / 'index.html').read_text().replace('<script src="app.js">', '<script src="phone.js"></script>\n<script src="app.js">')
(out / 'index.html').write_text(page)
data = json.load(sys.stdin)
(out / 'phone.js').write_text((root / 'preview/phone.js').read_text().replace('__DATA__', json.dumps(data, ensure_ascii=False)).replace('__NOW__', str(int(time.time() * 1000))))
