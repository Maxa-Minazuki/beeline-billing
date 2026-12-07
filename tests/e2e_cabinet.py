"""E2E-тест: кіру, кабинет, төлем, чек, диаграмма, баптаулар, қалпына келтіру, өшіру.

Іске қосу (Playwright + Edge керек: pip install playwright):
    python tests/e2e_cabinet.py http://localhost:8080 1440 900 desk
    python tests/e2e_cabinet.py http://localhost:8080 390 844 mob
    python tests/e2e_cabinet.py "file:///C:/.../index.html" 1440 900 offline
Скриншоттар: tests/out/<TAG>_*.png. Шығу коды 0 = бәрі өтті.
"""
import sys, os, asyncio, random
from playwright.async_api import async_playwright

sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
URL = sys.argv[1]; W, H, TAG = int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"); os.makedirs(OUT, exist_ok=True)
fails = []

def check(name, ok, info=""):
    print(("  ok  " if ok else "  FAIL") + f" {name}" + (f"  [{info}]" if info else ""))
    if not ok: fails.append(name)

async def main():
    async with async_playwright() as p:
        logs = []
        b = pg = None

        async def fresh():
            """Жаңа браузер, localStorage көшіріледі (сессия мен офлайн-деректер сақталады).
            Бағдарламалық GPU (swiftshader) бір браузерде ұзақ жұмыс істегенде құлайды,
            сондықтан тест үш бөлікке бөлінген."""
            nonlocal pg, b
            dump = "{}"
            if b:
                dump = await pg.evaluate("JSON.stringify(Object.assign({}, localStorage))")
                await b.close()
            b = await p.chromium.launch(channel="msedge", args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
            ctx = await b.new_context(viewport={"width": W, "height": H}, accept_downloads=True, has_touch=W < 700, is_mobile=W < 700)
            await ctx.add_init_script("(() => { const d = " + dump + "; for (const k in d) localStorage.setItem(k, d[k]); })()")
            pg = await ctx.new_page()
            pg.on("pageerror", lambda e: logs.append(f"PAGEERROR: {e}"))
            pg.on("console", lambda m: logs.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
            pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
            await pg.goto(URL)
            await pg.wait_for_timeout(1500); await pg.keyboard.press("Space")      # интроны өткізу
            await pg.wait_for_selector(".acc-ready", timeout=20000); await pg.wait_for_timeout(2500)

        shot = lambda n: pg.screenshot(path=os.path.join(OUT, f"{TAG}_{n}.png"))
        text = lambda sel: pg.text_content(sel)
        await fresh()
        print("mode:", TAG)

        # ── кіру ──
        await pg.click("#accBtn"); await pg.wait_for_timeout(900); await shot("01_login")
        await pg.fill("#authForm [name=phone]", "87001234567"); await pg.fill("#authForm [name=password]", "wrongpass1")
        await pg.click("#authSubmit"); await pg.wait_for_timeout(1200)
        check("wrong password rejected", "қате" in (await text("#authMsg")), await text("#authMsg"))

        # ── құпиясөзді қалпына келтіру (Аяжан: «сары») ──
        await pg.click("#forgotBtn"); await pg.wait_for_timeout(400)
        await pg.fill("#forgotForm [name=phone]", "8 700 123 45 67"); await pg.click("#fgSubmit"); await pg.wait_for_timeout(1000)
        check("secret question shown", bool((await text("#fgQ")).strip()), await text("#fgQ"))
        await pg.fill("#forgotForm [name=answer]", "көк"); await pg.fill("#forgotForm [name=newPassword]", "Ayazhan2027")
        await pg.click("#fgSubmit"); await pg.wait_for_timeout(1200)
        check("wrong answer rejected", "қате" in (await text("#fgMsg")).lower(), await text("#fgMsg"))
        await shot("02_forgot")
        await pg.fill("#forgotForm [name=answer]", "  САРЫ "); await pg.click("#fgSubmit")
        await pg.wait_for_selector("#cab:not([hidden])", timeout=8000); await pg.wait_for_timeout(2500)
        check("reset logs in", (await text("#cName")).startswith("Аяжан"))
        await shot("03_cab")

        # ── кабинет: кеңес, диаграмма ──
        check("robot tip visible", await pg.is_visible("#cTip"), await text("#cTipText"))
        check("chart has 6 bars", await pg.locator("#cChart .bar").count() == 6)
        check("chart summary", "6 айда" in (await text("#cChartSum")), await text("#cChartSum"))

        # ── толтыру, пайдалану, төлем + тиындар ──
        await pg.click("#topChips button[data-a='5000']"); await pg.wait_for_timeout(1500)
        check("top-up toast", "+5 000" in (await text("#toast")), await text("#toast"))
        await pg.click("#simChips button[data-gb='5']"); await pg.click("#simChips button[data-min='100']"); await pg.wait_for_timeout(1200)
        # тиындар ~1 с ғана өмір сүреді — MutationObserver-мен санаймыз
        await pg.evaluate("""window.__coins = 0; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n =>
            n.classList && n.classList.contains('coin') && window.__coins++))).observe(document.body, { childList: true })""")
        await pg.click("#cPay"); await pg.wait_for_timeout(700)
        coins = await pg.evaluate("window.__coins")
        check("coins fly", coins > 0, f"{coins} coins")
        await shot("04_coins"); await pg.wait_for_timeout(1800)
        check("invoice paid", "төленді" in (await text("#toast")), await text("#toast"))
        check("coins cleaned up", await pg.locator(".coin").count() == 0)

        # ── тарих, чек, CSV ──
        await pg.evaluate("document.querySelector('#cab').scrollTo(0, 99999)"); await pg.wait_for_timeout(1200)
        rows = await pg.locator("#cHist tbody tr").count()
        check("invoices in history", rows >= 3, str(rows))
        await shot("05_hist")
        await pg.click("#cHist tbody tr >> nth=0 >> td >> nth=0"); await pg.wait_for_timeout(900)
        check("receipt opens", await pg.is_visible("#rcModal"))
        check("receipt shows PAID", "ТӨЛЕНДІ" in (await text("#rcBody")))
        await shot("06_receipt")
        focus = await pg.evaluate("document.activeElement.id")
        await pg.keyboard.press("Escape")
        try: await pg.wait_for_selector("#rcModal", state="hidden", timeout=3000)
        except Exception: pass
        check("focus moved into receipt", focus == "rcPrint", focus)
        check("escape closes receipt only", (await pg.is_hidden("#rcModal")) and (await pg.is_visible("#cab")),
              str(await pg.evaluate("[document.querySelector('#rcModal').hidden, document.querySelector('#cab').hidden]")))
        await pg.click("#cab [data-h=pay]"); await pg.wait_for_timeout(1000)
        check("payment rows", await pg.locator("#cHist tbody tr").count() >= 8)
        async with pg.expect_download() as d: await pg.click("#cCsv")
        dl = await d.value; path = await dl.path()
        check("csv header", open(path, encoding="utf-8-sig").read().startswith("number;date"))

        # ── баптаулар (жаңа бет: сессия қалпына келеді) ──
        await fresh()
        check("session restored", (await text("#accLabel")).startswith("Аяжан"))
        await pg.click("#accBtn"); await pg.wait_for_selector("#cab:not([hidden])"); await pg.wait_for_timeout(1500)
        await pg.click("#cabSettings"); await pg.wait_for_timeout(900); await shot("07_settings")
        await pg.fill("#stProfile [name=name]", "Аяжан Б"); await pg.click("#stColors button >> nth=4")
        await pg.click("#stProfile button[type=submit]"); await pg.wait_for_timeout(1200)
        check("name saved", (await text("#cName")) == "Аяжан Б", await text("#cName"))
        color = await pg.evaluate("document.querySelector('#cAva').style.getPropertyValue('--ac')")
        check("avatar color saved", color.upper() == "#6C8CFF", color)
        await pg.fill("#stPass [name=oldPassword]", "bad"); await pg.fill("#stPass [name=newPassword]", "Ayazhan2028")
        await pg.click("#stPass button[type=submit]"); await pg.wait_for_timeout(1000)
        check("bad old password marked", await pg.locator("#stPass [name=oldPassword].bad").count() == 1)
        await pg.fill("#stPass [name=oldPassword]", "Ayazhan2027"); await pg.click("#stPass button[type=submit]"); await pg.wait_for_timeout(1200)
        check("password changed", "ауыстырылды" in (await text("#toast")), await text("#toast"))
        # Tab қақпаны: фокус терезеден шықпайды
        for _ in range(15): await pg.keyboard.press("Tab")
        inside = await pg.evaluate("document.querySelector('#settings').contains(document.activeElement)")
        check("focus trapped in settings", inside)
        # дыбыс қосқышы синхронды
        await pg.click("#settings .tog.snd-tog"); await pg.wait_for_timeout(200)
        check("sound toggles sync", await pg.locator(".snd-tog.on").count() == await pg.locator(".snd-tog").count())
        await pg.click("#settings .tog.snd-tog")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(600)

        # ── шығу → жаңа құпиясөзбен кіру ──
        await pg.click("#cabLogout"); await pg.wait_for_timeout(1500)
        await pg.click("#accBtn"); await pg.wait_for_timeout(800)
        await pg.fill("#authForm [name=phone]", "87001234567"); await pg.fill("#authForm [name=password]", "Ayazhan2028")
        await pg.click("#authSubmit"); await pg.wait_for_selector("#cab:not([hidden])", timeout=8000); await pg.wait_for_timeout(1500)
        check("login with new password", (await text("#cName")) == "Аяжан Б")
        await pg.click("#cabLogout"); await pg.wait_for_timeout(1500)

        # ── жаңа абонент: құпия сұрақпен тіркелу, ақша жетпеуі, өшіру ──
        await fresh()
        await pg.click("#accBtn"); await pg.wait_for_timeout(800); await pg.click("[data-tab=register]")
        phone = "870" + str(random.randint(10000000, 99999999))
        await pg.fill("#authForm [name=name]", "Дана"); await pg.fill("#authForm [name=phone]", phone)
        await pg.fill("#authForm [name=password]", "short"); await pg.click("#regTariff [data-t=PREMIUM]")
        await pg.click("#authSubmit"); await pg.wait_for_timeout(1000)
        check("short password rejected", "Құпиясөз" in (await text("#authMsg")), await text("#authMsg"))
        await pg.click(".secq summary"); await pg.select_option("#authForm [name=secretQuestion]", index=1)
        await pg.fill("#authForm [name=secretAnswer]", "Алматы"); await shot("08_register")
        await pg.fill("#authForm [name=password]", "Dana2026x"); await pg.click("#authSubmit")
        await pg.wait_for_selector("#cab:not([hidden])", timeout=8000); await pg.wait_for_timeout(2200)
        check("new user bonus", (await text("#cBal")).replace("\u00a0", " ").startswith("2 000"), await text("#cBal"))
        check("empty chart message", await pg.locator("#cChart .chart-empty").count() == 1)
        await pg.click("#cPay"); await pg.wait_for_timeout(2000)
        check("insufficient funds", "жетпейді" in (await text("#toast")), await text("#toast"))
        check("unpaid alert", await pg.is_visible("#cUnpaid"))
        check("tip suggests top-up", await pg.is_visible("#cTipAct"), await text("#cTipText"))
        await shot("09_insufficient")
        await pg.click("#cabSettings"); await pg.wait_for_timeout(800)
        sq = await text("#stSecretNow")
        check("registered secret question kept", "Туған" in sq, sq)
        await pg.fill("#stDelete [name=password]", "Dana2026x"); await pg.click("#stDelete button[type=submit]")
        await pg.wait_for_timeout(1800)
        check("account deleted", "өшірілді" in (await text("#toast")) and (await text("#accLabel")) == "Кіру", await text("#toast"))
        await pg.click("#accBtn"); await pg.wait_for_timeout(800)
        await pg.fill("#authForm [name=phone]", phone); await pg.fill("#authForm [name=password]", "Dana2026x")
        await pg.click("#authSubmit"); await pg.wait_for_timeout(1200)
        check("deleted user cannot log in", "қате" in (await text("#authMsg")), await text("#authMsg"))
        await shot("10_end")

        errs = [l for l in logs if "401" not in l and "403" not in l and "402" not in l and "Failed to load resource" not in l]
        check("no page errors", not errs, "; ".join(errs)[:300])
        await b.close()

asyncio.run(main())
print("\nRESULT:", "ALL PASSED" if not fails else f"{len(fails)} FAILED: {fails}")
sys.exit(1 if fails else 0)
