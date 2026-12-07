"""Собирает один самодостаточный index.html: разметка + шрифты + весь JS (three, gsap, lenis) внутри файла.
Запуск: python build.py   (нужны node_modules: npm install)"""
import pathlib, subprocess

SRC = pathlib.Path(__file__).parent
OUT = SRC.parent / "index.html"

subprocess.run("npx esbuild app.js --bundle --format=iife --minify --target=es2020 --legal-comments=none --outfile=bundle.js",
               cwd=SRC, shell=True, check=True)

page = (SRC / "page.html").read_text(encoding="utf-8")
fonts = (SRC / "fonts.css").read_text(encoding="utf-8")
js = (SRC / "bundle.js").read_text(encoding="utf-8").replace("</script", "<\\/script")

assert page.count("/*FONTS*/") == 1
html = page.replace("/*FONTS*/", fonts) + "\n<script>\n" + js + "\n</script>\n</body>\n</html>\n"
OUT.write_text(html, encoding="utf-8", newline="\n")
print(f"index.html: {OUT.stat().st_size // 1024} KB")

# тот же файл раздаёт сервер Spring Boot (backend/src/main/resources/static)
STATIC = SRC.parent / "backend" / "src" / "main" / "resources" / "static"
if STATIC.exists():
    (STATIC / "index.html").write_text(html, encoding="utf-8", newline="\n")
    print("copied to backend/static/index.html")
