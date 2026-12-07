"""Скачивает шрифты Google Fonts, оставляет только нужные символы
(латиница, кириллица с казахскими буквами, ₸, стрелки) и сохраняет их как base64 в fonts.css."""
import base64, io, re, urllib.request, pathlib
from fontTools import subset
from fontTools.ttLib import TTFont

URL = ("https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;900"
       "&family=Inter+Tight:wght@400;500;600&family=IBM+Plex+Mono:wght@400;600&display=swap")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"
KEEP = {"latin", "latin-ext", "cyrillic", "cyrillic-ext"}
CHARS = (list(range(0x20, 0x7F)) + list(range(0xA0, 0x100)) + list(range(0x400, 0x460)) + list(range(0x490, 0x500))
         + [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x201E, 0x2022, 0x2026, 0x2039, 0x203A, 0x20B8,
            0x2190, 0x2191, 0x2192, 0x2193, 0x2197, 0x2713, 0x2715, 0x2726, 0x25CF, 0x2665])

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30).read()

def shrink(data):
    font = TTFont(io.BytesIO(data))
    opts = subset.Options(); opts.flavor = "woff2"; opts.layout_features = ["*"]
    sub = subset.Subsetter(opts); sub.populate(unicodes=CHARS); sub.subset(font)
    buf = io.BytesIO(); font.flavor = "woff2"; font.save(buf); return buf.getvalue()

css = get(URL).decode()
blocks = re.findall(r"/\* ([\w-]+) \*/\s*(@font-face \{.*?\})", css, re.S)
cache, out = {}, []
for subset_name, block in blocks:
    if subset_name not in KEEP:
        continue
    url = re.search(r"url\((https://[^)]+)\)", block).group(1)
    if url not in cache:
        cache[url] = base64.b64encode(shrink(get(url))).decode()
    out.append(block.replace(url, "data:font/woff2;base64," + cache[url]))

dst = pathlib.Path(__file__).with_name("fonts.css")
dst.write_text("\n".join(out), encoding="utf-8")
print(f"{len(out)} @font-face, {len(cache)} files, {dst.stat().st_size // 1024} KB")
