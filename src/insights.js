/* ═════════════ КЕҢЕС, ДИАГРАММА, ЧЕК ═════════════
   Таза функциялар: тек деректерден DOM/мәтін жасайды, серверге бармайды. */
export const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const money = n => fmt(n) + " ₸";
const z = n => String(n).padStart(2, "0");
export const date = iso => { const d = new Date(iso); return `${z(d.getDate())}.${z(d.getMonth() + 1)}.${d.getFullYear()}`; };
const dateTime = iso => { const d = new Date(iso); return `${date(iso)} ${z(d.getHours())}:${z(d.getMinutes())}`; };

/** Бір тариф бойынша осы кезеңнің шоты (BillBreakdown.java-дағы ереже). */
export function billFor(t, me){
  const gbLimit = t.gb + (me.extraInternet ? 5 : 0);
  return t.price + Math.max(0, me.usedGb - gbLimit) * 100 + Math.max(0, me.usedMinutes - t.minutes) * 10 + (me.extraInternet ? 1000 : 0);
}

/**
 * Роботтың кеңесі: ең пайдалысы бірінші.
 * Қайтарады: { text, action?: { label, kind, arg } } немесе null.
 */
export function tipFor(me, tariffs){
  if (!me) return null;
  const cur = billFor(me.tariff, me);
  // 1) осы пайдаланумен басқа тариф арзанырақ болар ма еді
  const best = tariffs.filter(t => t.code !== me.tariff.code)
    .map(t => ({ t, cost: billFor(t, me) }))
    .sort((a, b) => a.cost - b.cost)[0];
  if (best && best.cost + 300 <= cur && (me.usedGb > 0 || me.usedMinutes > 0)){
    return { text: `${best.t.title} тарифінде осы кезең ${money(best.cost)} болар еді — ${money(cur - best.cost)} үнемдейсіз.`,
      action: { label: "Ауысу", kind: "tariff", arg: best.t.code } };
  }
  // 2) Extra Internet бар, бірақ қажет емес
  if (me.extraInternet && me.usedGb <= me.tariff.gb){
    return { text: `Extra Internet қосулы, бірақ трафик тарифке сыйып тұр. Өшірсеңіз — 1 000 ₸ үнемдейсіз.`,
      action: { label: "Өшіру", kind: "extra", arg: false } };
  }
  // 3) интернет лимиті таяп қалды
  if (me.usedGb >= me.allowanceGb * .8 && me.usedGb < me.allowanceGb && !me.extraInternet){
    return { text: `Интернеттің ${Math.round(me.usedGb / me.allowanceGb * 100)}% жұмсалды. Extra Internet (+5 GB, 1 000 ₸) артық GB-тан арзанырақ шығуы мүмкін.`,
      action: { label: "Қосу", kind: "extra", arg: true } };
  }
  // 4) баланс шотқа жетпейді
  if (me.balance < me.bill.total){
    const need = Math.ceil((me.bill.total - me.balance) / 500) * 500;
    return { text: `Шотты төлеуге ${money(me.bill.total - me.balance)} жетпейді. Алдын ала толтырып қойыңыз.`,
      action: { label: `+${fmt(need)} ₸`, kind: "topup", arg: need } };
  }
  // 5) бәрі жақсы
  const days = Math.floor(me.balance / Math.max(1, me.bill.total)) ;
  return { text: days >= 2
    ? `Бәрі тамаша: баланс ${days} шотқа жетеді. Мен бақылап отырамын.`
    : `Бәрі тәртіпте: шотты төлеуге баланс жеткілікті.` };
}

/* ── диаграмма: соңғы 6 ай, ай сайынғы шоттар сомасы ── */
const MONTHS = ["Қаң", "Ақп", "Нау", "Сәу", "Мам", "Мау", "Шіл", "Там", "Қыр", "Қаз", "Қар", "Жел"];
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, text) => {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (text != null) el.textContent = text;
  return el;
};

export function monthly(invoices, now = new Date()){
  const out = [];
  for (let i = 5; i >= 0; i--){
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ y: d.getFullYear(), m: d.getMonth(), paid: 0, unpaid: 0 });
  }
  invoices.forEach(inv => {
    const d = new Date(inv.createdAt);
    const b = out.find(o => o.y === d.getFullYear() && o.m === d.getMonth());
    if (b) b[inv.status === "PAID" ? "paid" : "unpaid"] += inv.total;
  });
  return out;
}

export function chartSvg(invoices, W = 640){
  const data = monthly(invoices);
  const H = W < 500 ? 200 : 220, top = 28, bottom = 30, gap = W < 500 ? 12 : 22;
  const max = Math.max(1, ...data.map(d => d.paid + d.unpaid));
  const bw = (W - gap * (data.length - 1)) / data.length;
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" });
  const defs = svg("defs"), g = svg("linearGradient", { id: "barG", x1: 0, y1: 0, x2: 0, y2: 1 });
  g.append(svg("stop", { offset: "0", "stop-color": "#FFE14D" }), svg("stop", { offset: "1", "stop-color": "#C9A500" }));
  defs.append(g); root.append(defs);
  [0, .5, 1].forEach(k => { const y = top + (H - top - bottom) * k; root.append(svg("line", { class: "grid", x1: 0, x2: W, y1: y, y2: y })); });
  data.forEach((d, i) => {
    const x = i * (bw + gap), total = d.paid + d.unpaid;
    const hgt = total ? Math.max(6, (H - top - bottom) * total / max) : 4;
    const y = H - bottom - hgt;
    const grp = svg("g");
    const cls = total ? (d.unpaid && !d.paid ? "bar un" : "bar") : "bar zero";
    grp.append(svg("rect", { class: cls, x, y, width: bw, height: hgt, rx: 8, "data-h": hgt }));
    if (total) grp.append(svg("text", { class: "val", x: x + bw / 2, y: y - 9 }, fmt(total)));
    grp.append(svg("text", { class: "lbl", x: x + bw / 2, y: H - 8 }, MONTHS[d.m]));
    const t = svg("title", {}, `${MONTHS[d.m]} ${d.y}: ${money(total)}${d.unpaid ? " (төленбеген " + money(d.unpaid) + ")" : ""}`);
    grp.append(t);
    root.append(grp);
  });
  const sum = data.reduce((s, d) => s + d.paid + d.unpaid, 0);
  return { el: root, sum, avg: sum / Math.max(1, data.filter(d => d.paid + d.unpaid).length) };
}

/* ── чек ── */
function el(tag, cls, text){ const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

export function receiptEl(inv, me){
  const wrap = el("div");
  const head = el("div", "rc-h");
  const logo = el("div", "rc-logo"); logo.append(el("i"), document.createTextNode("beeline"));
  const no = el("div", "rc-no"); no.append(el("b", null, inv.number), document.createTextNode(dateTime(inv.createdAt)));
  no.querySelector("b").id = "rcTitle";
  head.append(logo, no);
  const dl = el("dl");
  const row = (k, v) => dl.append(el("dt", null, k), el("dd", null, v));
  row("Абонент", me.name);
  row("Нөмір", me.phone.replace(/^(\d)(\d{3})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3 $4 $5"));
  row("Тариф", inv.tariff);
  row("Абоненттік төлем", money(inv.base));
  row(`Пайдаланылды`, `${inv.usedGb} GB · ${inv.usedMinutes} мин`);
  row(`Артық интернет: ${inv.extraGb} GB × 100 ₸`, money(inv.extraGbCost));
  row(`Артық минут: ${inv.extraMinutes} × 10 ₸`, money(inv.extraMinutesCost));
  row("Extra Internet", money(inv.addons));
  const tot = el("div", "rc-tot"); tot.append(el("span", null, "Барлығы"), el("span", null, money(inv.total)));
  const paid = inv.status === "PAID";
  const st = el("span", "rc-st " + (paid ? "ok" : "no"), paid ? `ТӨЛЕНДІ ✓ ${inv.paidAt ? dateTime(inv.paidAt) : ""}` : "ТӨЛЕНБЕГЕН");
  const foot = el("p", "rc-f", "Beeline Billing · оқу жобасы. Чек электронды түрде жасалды, мөрсіз жарамды.");
  wrap.append(head, dl, tot, st, foot);
  return wrap;
}
