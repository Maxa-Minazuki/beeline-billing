/* ═════════════ ВХОД, РЕГИСТРАЦИЯ, ЛИЧНЫЙ КАБИНЕТ ═════════════
   Все данные идут через api.js (сервер или офлайн-режим).
   Пользовательский текст вставляется только через textContent — никакого innerHTML с данными. */
import gsap from "gsap";
import { createApi } from "./api.js";
import { sound } from "./sound.js";
import { initFocusTrap } from "./a11y.js";
import { tr } from "./i18n.js";
import { fmt, money, date, tipFor, chartSvg, receiptEl } from "./insights.js";

const $ = s => document.querySelector(s);
const AVATAR_COLORS = ["#FFD400", "#FF8A3D", "#FF5A4D", "#E05BFF", "#6C8CFF", "#2FD3C3", "#7BE06A", "#ECE6D8"];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const prettyPhone = p => p.replace(/^(\d)(\d{3})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3 $4 $5");

/** Маленький помощник: создать элемент с классом, текстом и детьми. */
function h(tag, cls, text, kids = []){
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  kids.forEach(k => k && el.append(k));
  return el;
}

/* ── всплывающие уведомления ── */
let toastTimer = 0;
export function toast(text, ok = true){
  const t = $("#toast");
  t.textContent = text; t.className = "show " + (ok ? "t-ok" : "t-err");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = "", 3200);
}

/** Кнопка «занята», пока идёт запрос; повторные нажатия игнорируются. */
async function busy(btn, fn){
  if (btn && btn.disabled) return;
  if (btn){ btn.disabled = true; btn.classList.add("busy"); }
  try { return await fn(); }
  finally { if (btn){ btn.disabled = false; btn.classList.remove("busy"); } }
}

/**
 * robot — связь с 3D-роботом из app.js:
 *   setCab(open, balance) · hello(name) · react(emo) · balance(n)
 * lenis — плавный скролл (останавливаем, пока открыто окно).
 */
export async function initCabinet({ robot: bot, lenis }){
  const api = await createApi();
  // робот + дыбыс: әр эмоцияның өз дыбысы бар (дыбыс өшірулі болса — үнсіз)
  const robot = { ...bot,
    react(emo){ bot.react(emo); sound.play(emo); },
    hello(name){ bot.hello(name); sound.play("hello"); },
    paid(sum){ bot.paid && bot.paid(sum); sound.play("paid"); },
  };
  initFocusTrap();
  document.querySelectorAll(".snd-tog").forEach(b => b.addEventListener("click", () => sound.toggle()));
  sound.onChange(on => document.querySelectorAll(".snd-tog").forEach(b => {
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
    b.setAttribute("aria-label", on ? "Робот дыбыстары: қосулы" : "Робот дыбыстары: өшірулі");
  }));
  const cab = $("#cab");
  let me = null, histTab = "inv", lastFocus = null;

  const accBtn = $("#accBtn"), accLabel = $("#accLabel");
  function setNav(){
    accLabel.textContent = me ? me.name : "Кіру";
    accBtn.classList.toggle("in", !!me);
    accBtn.setAttribute("aria-label", me ? "Жеке кабинет" : "Кіру немесе тіркелу");
  }

  /* ═════ окно входа / регистрации ═════ */
  const auth = $("#auth"), form = $("#authForm"), msg = $("#authMsg");
  let tab = "login", regTariff = "STANDARD";

  function setTab(t){
    tab = t;
    auth.classList.remove("forgot");
    auth.classList.toggle("reg", t === "register");
    auth.querySelectorAll("[data-tab]").forEach(b => { const on = b.dataset.tab === t; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    $("#authTitle").textContent = t === "login" ? "Қош келдіңіз" : "Тіркелу";
    $("#authSub").textContent = t === "login" ? "Жеке кабинетке кіру" : "Жаңа абонент · +2 000 ₸ бонус";
    $("#authSubmit span").textContent = t === "login" ? "Кіру" : "Тіркелу";
    form.password.autocomplete = t === "login" ? "current-password" : "new-password";
    msg.textContent = ""; form.querySelectorAll(".bad").forEach(x => x.classList.remove("bad"));
  }

  function openModal(el){
    lastFocus = document.activeElement;
    el.hidden = false;
    lenis && lenis.stop();
    gsap.fromTo(el.querySelector(".modal-bg"), { opacity:0 }, { opacity:1, duration:.4 });
    gsap.fromTo(el.querySelector(".modal-card"), { y:40, opacity:0, scale:.96 }, { y:0, opacity:1, scale:1, duration:.7, ease:"expo.out" });
  }
  function closeModal(el, keepLenis){
    if (!el || el.hidden) return;
    gsap.to(el.querySelector(".modal-card"), { y:20, opacity:0, duration:.25, ease:"power2.in" });
    gsap.to(el.querySelector(".modal-bg"), { opacity:0, duration:.3, onComplete(){ el.hidden = true; } });
    if (!keepLenis && cab.hidden) lenis && lenis.start();
    const back = el._back || lastFocus; el._back = null;
    back && back.focus && back.focus({ preventScroll:true });
  }
  /** Кабинеттің үстіндегі қосымша терезелер (чек, баптаулар). */
  function openSub(el, focusSel){
    el._back = document.activeElement;
    openModal(el);
    setTimeout(() => { const f = el.querySelector(focusSel || ".x"); f && f.focus({ preventScroll:true }); }, 80);
  }
  document.querySelectorAll("#rcModal [data-close], #settings [data-close]").forEach(b =>
    b.addEventListener("click", () => closeModal(b.closest(".modal"), true)));

  function openAuth(t = "login"){
    setTab(t);
    $("#modeNote").textContent = api.mode === "server"
      ? "● Сервер: Spring Boot · деректер базада сақталады"
      : "● Офлайн режим: деректер осы құрылғыда сақталады";
    openModal(auth);
    setTimeout(() => (t === "register" ? form.name : form.phone).focus(), 80);
  }

  auth.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));
  auth.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => closeModal(auth)));
  $("#regTariff").querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
    regTariff = b.dataset.t;
    $("#regTariff").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
  }));
  $("#pwEye").addEventListener("click", e => {
    const show = form.password.type === "password";
    form.password.type = show ? "text" : "password";
    e.currentTarget.textContent = show ? "жасыру" : "көрсету";
  });
  $("#demoFill").addEventListener("click", () => {
    setTab("login");
    form.phone.value = "8 700 123 45 67"; form.password.value = "Ayazhan2026";
    $("#authSubmit").focus();
  });

  form.addEventListener("submit", e => {
    e.preventDefault();
    msg.textContent = ""; form.querySelectorAll(".bad").forEach(x => x.classList.remove("bad"));
    const data = { phone: form.phone.value, password: form.password.value };
    if (tab === "register"){
      data.name = form.name.value.trim(); data.tariff = regTariff;
      if (form.secretAnswer.value.trim()){ data.secretQuestion = form.secretQuestion.value; data.secretAnswer = form.secretAnswer.value; }
    }
    busy($("#authSubmit"), async () => {
      try {
        me = tab === "login" ? await api.login(data) : await api.register(data);
        form.reset(); form.querySelector(".secq").open = false; setNav();
        closeModal(auth, true);
        openCab(true);
        if (tab === "register") toast("Тіркелдіңіз! Балансқа +2 000 ₸ бонус түсті");
      } catch (err){
        msg.textContent = err.message;
        const f = err.field || (err.code === "BAD_PHONE" ? "phone" : null);
        if (f && form[f]){ form[f].classList.add("bad"); form[f].focus(); }
        gsap.fromTo(auth.querySelector(".modal-card"), { x:-10 }, { x:0, duration:.5, ease:"elastic.out(1,.3)" });
        robot.react("error");
      }
    });
  });

  /* ═════ құпиясөзді қалпына келтіру: нөмір → құпия сұрақ → жаңа құпиясөз ═════ */
  const fg = $("#forgotForm"), fgMsg = $("#fgMsg");
  let fgPhone = null;
  function forgotStep(step2){
    $("#fgStep2").hidden = !step2;
    fg.phone.readOnly = step2;
    $("#fgSubmit span").textContent = step2 ? "Құпиясөзді жаңарту" : "Жалғастыру";
    fgMsg.textContent = ""; fg.querySelectorAll(".bad").forEach(x => x.classList.remove("bad"));
  }
  $("#forgotBtn").addEventListener("click", () => {
    auth.classList.add("forgot");
    $("#authTitle").textContent = "Құпиясөзді қалпына келтіру";
    $("#authSub").textContent = "Тіркелгенде орнатқан құпия сұрақ арқылы";
    fg.reset(); fgPhone = null; forgotStep(false);
    if (form.phone.value) fg.phone.value = form.phone.value;
    setTimeout(() => fg.phone.focus(), 50);
  });
  $("#fgBack").addEventListener("click", () => { setTab("login"); form.phone.focus(); });
  fg.addEventListener("submit", e => {
    e.preventDefault();
    fgMsg.textContent = ""; fg.querySelectorAll(".bad").forEach(x => x.classList.remove("bad"));
    busy($("#fgSubmit"), async () => {
      try {
        if (!fgPhone){
          const r = await api.question(fg.phone.value);
          fgPhone = fg.phone.value; $("#fgQ").textContent = r.question;
          forgotStep(true); fg.answer.focus();
        } else {
          me = await api.reset({ phone: fgPhone, answer: fg.answer.value, newPassword: fg.newPassword.value });
          fg.reset(); fgPhone = null; forgotStep(false); setTab("login"); setNav();
          closeModal(auth, true); openCab(true);
          toast("Құпиясөз жаңартылды. Қош келдіңіз!");
        }
      } catch (err){
        fgMsg.textContent = err.message;
        const f = err.field || (err.code === "BAD_PHONE" || err.code === "NO_SECRET" ? "phone" : err.code === "BAD_ANSWER" ? "answer" : null);
        if (f && fg[f]){ fg[f].classList.add("bad"); fg[f].focus(); }
        gsap.fromTo(auth.querySelector(".modal-card"), { x:-10 }, { x:0, duration:.5, ease:"elastic.out(1,.3)" });
        robot.react("error");
      }
    });
  });

  /* ═════ кабинет: открыть / закрыть ═════ */

  async function openCab(greet){
    if (!me){ openAuth("login"); return; }
    lastFocus = document.activeElement;
    cab.hidden = false; cab.scrollTop = 0;
    document.documentElement.classList.add("cab-open");
    lenis && lenis.stop();
    render();
    robot.setCab(true, me.balance);
    if (greet) robot.hello(me.name);
    gsap.fromTo(cab, { clipPath:"inset(100% 0 0 0)" }, { clipPath:"inset(0% 0 0 0)", duration:.9, ease:"expo.inOut" });
    gsap.fromTo("#cab .cab-hello > *, #cab .cab-grid > *", { y:40, opacity:0 },
      { y:0, opacity:1, duration:1, stagger:.06, ease:"expo.out", delay:.45 });
    $("#cabClose").focus({ preventScroll:true });
    loadHistory();
  }
  function closeCab(){
    if (cab.hidden) return;
    robot.setCab(false);
    gsap.to(cab, { clipPath:"inset(0 0 100% 0)", duration:.7, ease:"expo.inOut", onComplete(){
      cab.hidden = true; document.documentElement.classList.remove("cab-open");
    } });
    lenis && lenis.start();
    lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll:true });
  }

  /** Вход с любой кнопки «Кабинет»: есть сессия → кабинет, нет → окно входа. */
  const enter = () => me ? openCab(false) : openAuth("login");
  accBtn.addEventListener("click", enter);
  document.querySelectorAll("[data-cab]").forEach(b => b.addEventListener("click", e => {
    e.preventDefault();
    document.dispatchEvent(new CustomEvent("bb:closemenu"));
    b.dataset.cab === "register" && !me ? openAuth("register") : enter();
  }));
  $("#cabClose").addEventListener("click", closeCab);
  $("#cabLogout").addEventListener("click", () => {
    api.logout(); me = null; shownBal = null; setNav(); closeCab();
    histTab = "inv"; document.querySelectorAll("#cab [data-h]").forEach(x => { const on = x.dataset.h === "inv"; x.classList.toggle("on", on); x.setAttribute("aria-selected", on); });
    toast("Сіз аккаунттан шықтыңыз");
  });
  addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const sub = [$("#rcModal"), $("#settings")].find(m => !m.hidden);
    if (sub){ closeModal(sub, true); if (sub.id === "settings") render(); }
    else if (!auth.hidden) closeModal(auth); else if (!cab.hidden) closeCab();
  });

  /** Общая обработка ошибок действий в кабинете. */
  function fail(err){
    toast(err.message, false);
    robot.react("error");
    if (err.status === 401){ me = null; setNav(); closeCab(); setTimeout(() => openAuth("login"), 700); }
  }
  /** Выполнить действие, обновить профиль и экран. */
  async function act(btn, fn, after){
    return busy(btn, async () => {
      try { const r = await fn(); if (r && r.me) me = r.me; else if (r && r.balance !== undefined) me = r; render(); after && after(r); return r; }
      catch (err){ fail(err); }
    });
  }

  /* ═════ отрисовка кабинета ═════ */
  const TARIFFS = await api.tariffs().catch(() => []);
  let shownBal = null;

  function ring(el, used, limit, unit){
    const over = used > limit;
    el.classList.toggle("over", over);
    el.querySelector(".fg").style.strokeDashoffset = 100 - Math.min(100, limit ? used / limit * 100 : 0);
    el.querySelector("b").textContent = fmt(used);
    el.querySelector("small").textContent = `/ ${fmt(limit)} ${unit}`;
  }

  function render(){
    if (!me) return;
    $("#cName").textContent = me.name;
    $("#cPhone").textContent = prettyPhone(me.phone);
    $("#cTariff").textContent = me.tariff.title;
    $("#cSince").textContent = "абонент " + date(me.memberSince) + " бастап";
    const ava = $("#cAva");
    ava.style.setProperty("--ac", me.avatarColor || "#FFD400");
    ava.firstElementChild.textContent = (me.name.trim()[0] || "?").toLocaleUpperCase("kk-KZ");

    // баланс — плавно «докручиваем» число
    const from = shownBal == null ? me.balance : shownBal, o = { v: from };
    gsap.to(o, { v: me.balance, duration: .9, ease: "power3.out", onUpdate(){ $("#cBal").textContent = money(o.v); } });
    shownBal = me.balance;
    $("#cBal").classList.toggle("neg", me.balance < me.bill.total);
    robot.balance(me.balance);

    ring($("#cRgGb"), me.usedGb, me.allowanceGb, "GB");
    ring($("#cRgMin"), me.usedMinutes, me.allowanceMinutes, "мин");

    // строки следующего счёта
    const b = me.bill, rows = [
      [`Абоненттік төлем · ${me.tariff.title}`, b.base],
      [`Интернет: ${b.extraGb} GB × 100 ₸`, b.extraGbCost],
      [`Минут: ${b.extraMinutes} × 10 ₸`, b.extraMinutesCost],
      ["Extra Internet", b.addons],
    ];
    $("#cBill").replaceChildren(...rows.map(([k, v]) => { const d = h("div", v ? "" : "z", null, [h("span", null, k), h("b", null, money(v))]); return d; }));
    $("#cTotal").textContent = money(b.total);

    // предупреждение о неоплаченном счёте
    const un = $("#cUnpaid");
    un.hidden = !me.unpaidInvoice;
    if (me.unpaidInvoice) un.textContent = `Төленбеген шот бар: ${me.unpaidInvoice}. Балансты толтырып, «Шоттар» тізімінен төлеңіз.`;
    $("#cPay span").textContent = me.unpaidInvoice ? "Төленбеген шотты төлеу" : "Шот шығару және төлеу";
    renderTip();

    // тарифы
    $("#cTars").replaceChildren(...TARIFFS.map(t => {
      const on = t.code === me.tariff.code;
      const btn = h("button", "tar-opt" + (on ? " on" : ""), null, [
        h("span", "tn", t.title.replace("Beeline ", "")),
        h("span", "tp", money(t.price) + " / ай"),
        h("span", "tm", `${t.gb} GB · ${t.minutes} мин`),
        h("span", "ts", on ? "Қосулы ✓" : "Ауысу →"),
      ]);
      btn.type = "button"; btn.disabled = on; btn.setAttribute("aria-pressed", on);
      btn.addEventListener("click", () => act(btn, () => api.setTariff(t.code), () => {
        toast(`Тариф ауыстырылды: ${t.title}`); robot.react("happy");
      }));
      return btn;
    }));
    const ex = $("#cExtra");
    ex.classList.toggle("on", me.extraInternet); ex.setAttribute("aria-pressed", me.extraInternet);
  }

  /* ═════ роботтың кеңесі ═════ */
  let tipKey = "";
  function renderTip(){
    const tip = tipFor(me, TARIFFS), box = $("#cTip"), btn = $("#cTipAct");
    box.hidden = !tip; if (!tip) return;
    $("#cTipText").textContent = tip.text;
    btn.hidden = !tip.action;
    if (tip.action) btn.textContent = tip.action.label;
    box._action = tip.action || null;
    if (tip.text !== tipKey && !cab.hidden && !reduced){
      gsap.fromTo(box, { y:10, opacity:0 }, { y:0, opacity:1, duration:.6, ease:"expo.out" });
    }
    tipKey = tip.text;
  }
  $("#cTipAct").addEventListener("click", e => {
    const a = $("#cTip")._action; if (!a) return;
    const btn = e.currentTarget;
    if (a.kind === "tariff") act(btn, () => api.setTariff(a.arg), () => { toast(`Тариф ауыстырылды: ${me.tariff.title}`); robot.react("happy"); });
    if (a.kind === "extra") act(btn, () => api.setExtra(a.arg), () => toast(a.arg ? "Extra Internet қосылды: +5 GB" : "Extra Internet өшірілді"));
    if (a.kind === "topup") act(btn, () => api.topUp(a.arg), () => { toast(`Баланс толтырылды: +${money(a.arg)}`); robot.react("love"); });
  });

  /* ═════ төлем анимациясы: тиындар батырмадан роботқа ұшады ═════ */
  function coins(fromEl, sum){
    robot.paid(sum);
    if (reduced) return;
    const a = fromEl.getBoundingClientRect();
    const to = (bot.screenPoint && bot.screenPoint()) || { x: innerWidth * .78, y: innerHeight * .4 };
    const n = Math.min(14, 6 + Math.round(sum / 1000));
    for (let i = 0; i < n; i++){
      const c = h("i", "coin", "₸"); document.body.append(c);
      const sx = a.left + a.width * (.25 + Math.random() * .5), sy = a.top + a.height / 2;
      const mx = (sx + to.x) / 2 + (Math.random() - .5) * 240, my = Math.min(sy, to.y) - 120 - Math.random() * 160;
      const o = { t:0 };
      gsap.to(o, { t:1, duration:.9 + Math.random() * .35, delay:i * .055, ease:"power2.in",
        onStart(){ sound.play("coin", i % 5); },
        onUpdate(){
          const t = o.t, u = 1 - t;   // квадраттық Безье қисығы
          const x = u * u * sx + 2 * u * t * mx + t * t * to.x, y = u * u * sy + 2 * u * t * my + t * t * to.y;
          c.style.transform = `translate(${x}px,${y}px) scale(${1 - t * .55}) rotate(${t * 540}deg)`;
          c.style.opacity = t > .92 ? (1 - t) / .08 : 1;
        },
        onComplete(){ c.remove(); } });
    }
  }

  /* ═════ действия ═════ */
  // пополнение: быстрые суммы и своя сумма
  $("#topChips").querySelectorAll("button").forEach(b => b.addEventListener("click", () =>
    act(b, () => api.topUp(+b.dataset.a), () => { toast(`Баланс толтырылды: +${money(+b.dataset.a)}`); robot.react("love"); })));
  $("#topForm").addEventListener("submit", e => {
    e.preventDefault();
    const inp = $("#topAmt"), v = +inp.value.replace(/\s/g, "");
    if (!v){ inp.classList.add("bad"); inp.focus(); return; }
    act($("#topForm button"), () => api.topUp(v), () => { inp.value = ""; inp.classList.remove("bad"); toast(`Баланс толтырылды: +${money(v)}`); robot.react("love"); });
  });
  $("#topAmt").addEventListener("input", e => { e.target.value = e.target.value.replace(/[^\d]/g, "").slice(0, 6); e.target.classList.remove("bad"); });

  // симуляция пользования
  $("#simChips").querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
    const gb = +(b.dataset.gb || 0), min = +(b.dataset.min || 0);
    act(b, () => api.addUsage(gb, min), () => {
      if (me.usedGb > me.allowanceGb || me.usedMinutes > me.allowanceMinutes) robot.react("surprised");
    });
  }));

  $("#cExtra").addEventListener("click", e => act(e.currentTarget, () => api.setExtra(!me.extraInternet), () =>
    toast(me.extraInternet ? "Extra Internet қосылды: +5 GB" : "Extra Internet өшірілді")));

  // шот: шығару → бірден төлеу; ақша жетпесе шот UNPAID болып қалады
  const payBtn = $("#cPay");
  payBtn.addEventListener("click", () => busy(payBtn, async () => {
    try {
      let invId;
      if (me.unpaidInvoice){
        const list = await api.invoices();
        invId = (list.find(i => i.status === "UNPAID") || {}).id;
      } else {
        const r = await api.createInvoice(); me = r.me; invId = r.invoice.id; render();
      }
      try {
        const r = await api.pay(invId); me = r.me; render();
        toast(`Шот ${r.invoice.number} төленді ✓ ${money(r.invoice.total)}`); coins(payBtn, r.invoice.total);
      } catch (err){
        me = await api.me(); render();
        if (err.code === "INSUFFICIENT_FUNDS"){
          toast(err.message + " — InsufficientFundsException", false); robot.react("error");
          gsap.fromTo(".c-bal", { boxShadow:"0 0 0 2px rgba(255,90,77,.9)" }, { boxShadow:"0 0 0 0px rgba(255,90,77,0)", duration:1.6 });
        } else fail(err);
      }
      loadHistory();
    } catch (err){ fail(err); }
  }));

  /* ═════ история ═════ */
  document.querySelectorAll("#cab [data-h]").forEach(b => b.addEventListener("click", () => {
    histTab = b.dataset.h;
    document.querySelectorAll("#cab [data-h]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b); });
    loadHistory();
  }));

  function renderChart(list){
    const box = $("#cChart");
    if (!list.length){ box.replaceChildren(h("p", "chart-empty", "Шот шыққан соң мұнда ай сайынғы шығындар көрінеді")); $("#cChartSum").textContent = ""; return; }
    const c = chartSvg(list, Math.max(300, Math.min(900, box.clientWidth || 640)));
    box.replaceChildren(c.el);
    $("#cChartSum").textContent = `6 айда ${money(c.sum)} · орташа ${money(c.avg)} / ай`;
    if (!reduced) c.el.querySelectorAll(".bar").forEach((r, i) => {
      const hgt = +r.getAttribute("height"), y = +r.getAttribute("y");
      gsap.fromTo(r, { attr:{ height:0, y:y + hgt } }, { attr:{ height:hgt, y }, duration:.9, delay:.1 + i * .07, ease:"expo.out" });
    });
  }
  function openReceipt(inv){
    $("#rcBody").replaceChildren(receiptEl(inv, me));
    openSub($("#rcModal"), "#rcPrint");
  }
  $("#rcPrint").addEventListener("click", () => print());

  async function loadHistory(){
    const box = $("#cHist");
    try {
      const all = await api.invoices();
      renderChart(all);
      if (histTab === "inv"){
        const list = all;
        const head = h("tr", null, null, ["№", "Күні", "Тариф", "Сома", "Статус", ""].map(x => h("th", null, x)));
        const rows = list.map(i => {
          const st = h("td", i.status === "PAID" ? "ok" : "no", i.status === "PAID" ? "PAID ✓" : "UNPAID");
          const actTd = h("td");
          if (i.status !== "PAID"){
            const pb = h("button", "mini", "Төлеу"); pb.type = "button";
            pb.addEventListener("click", () => act(pb, () => api.pay(i.id), r => { toast(`Шот ${r.invoice.number} төленді ✓`); coins(pb, r.invoice.total); loadHistory(); }));
            actTd.append(pb);
          }
          const rb = h("button", "mini ghosty", "Чек"); rb.type = "button";
          rb.setAttribute("aria-label", "Чек " + i.number);
          rb.addEventListener("click", () => openReceipt(i));
          actTd.append(rb);
          const tr = h("tr", "rc-row", null, [h("td", null, i.number), h("td", null, date(i.createdAt)), h("td", null, i.tariff.replace("Beeline ", "")), h("td", null, money(i.total)), st, actTd]);
          tr.title = "Чекті ашу";
          tr.addEventListener("click", e => { if (!e.target.closest("button")) openReceipt(i); });   // жол — чекке сілтеме
          return tr;
        });
        box.replaceChildren(table(head, rows, "Әзірге шот жоқ — «Шот шығару» батырмасын басыңыз", "inv"));
      } else {
        const list = await api.payments();
        const NAMES = { BONUS:"Бонус", TOPUP:"Толтыру", INVOICE:"Шот төлемі" };
        const head = h("tr", null, null, ["Күні", "Түрі", "Сипаттама", "Сома", "Қалдық"].map(x => h("th", null, x)));
        const rows = list.map(p => h("tr", null, null, [
          h("td", null, date(p.createdAt)), h("td", null, NAMES[p.type] || p.type), h("td", null, p.description || ""),
          h("td", p.amount >= 0 ? "ok" : "no", (p.amount >= 0 ? "+" : "−") + money(Math.abs(p.amount))), h("td", null, money(p.balanceAfter)),
        ]));
        box.replaceChildren(table(head, rows, "Әзірге төлем жоқ", "pay"));
      }
    } catch (err){ fail(err); }
  }
  function table(head, rows, empty, cls){
    const tb = h("tbody", null, null, rows.length ? rows : [h("tr", "empty", null, [Object.assign(h("td", null, empty), { colSpan: 6 })])]);
    return h("table", cls, null, [h("thead", null, null, [head]), tb]);
  }

  $("#cCsv").addEventListener("click", e => busy(e.currentTarget, async () => {
    try {
      const csv = await api.exportCsv();
      const url = URL.createObjectURL(new Blob([csv], { type:"text/csv;charset=utf-8" }));
      const a = h("a"); a.href = url; a.download = "invoices.csv"; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast("invoices.csv жүктелді");
    } catch (err){ fail(err); }
  }));

  /* ═════ баптаулар: профиль, құпиясөз, құпия сұрақ, дыбыс, өшіру ═════ */
  const st = $("#settings"), stP = $("#stProfile"), stPw = $("#stPass"), stQ = $("#stSecret"), stDel = $("#stDelete");
  let pickColor = null;
  const colorBtns = AVATAR_COLORS.map(c => {
    const b = h("button"); b.type = "button"; b.style.setProperty("--c", c);
    b.setAttribute("role", "radio"); b.setAttribute("aria-label", "Түс " + c); b.dataset.c = c;
    b.addEventListener("click", () => setColor(c));
    return b;
  });
  $("#stColors").replaceChildren(...colorBtns);
  function setColor(c){
    pickColor = c;
    colorBtns.forEach(b => { const on = b.dataset.c === c; b.setAttribute("aria-checked", on); b.tabIndex = on ? 0 : -1; });
    $("#cAva").style.setProperty("--ac", c);        // алдын ала көрініс
  }
  $("#stColors").addEventListener("keydown", e => {   // радио-топ: көрсеткілермен
    const d = { ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1 }[e.key]; if (!d) return;
    e.preventDefault();
    const i = (AVATAR_COLORS.indexOf(pickColor) + d + AVATAR_COLORS.length) % AVATAR_COLORS.length;
    setColor(AVATAR_COLORS[i]); colorBtns[i].focus();
  });
  function openSettings(){
    if (!me) return;
    [stP, stPw, stQ, stDel].forEach(f => { f.reset(); f.querySelectorAll(".bad").forEach(x => x.classList.remove("bad")); });
    stP.name.value = me.name;
    setColor((me.avatarColor || "#FFD400").toUpperCase());
    $("#stSecretNow").textContent = me.secretQuestion
      ? `Қазіргі сұрақ: «${me.secretQuestion}». Жаңасын орнатсаңыз, ескісі ауысады.`
      : "Құпия сұрақ орнатылмаған — құпиясөзді ұмытсаңыз, қалпына келтіре алмайсыз.";
    openSub(st, "input[name=name]");
  }
  $("#cabSettings").addEventListener("click", openSettings);
  $("#cAva").addEventListener("click", openSettings);
  st.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => render()));   // түс сақталмаса — қайтару

  /** Баптаулар формасының қатесі: өрісті белгілеу + хабарлама. */
  function formFail(f, err){
    const name = err.field && f[err.field] ? err.field : (err.code === "BAD_PASSWORD" ? (f.oldPassword ? "oldPassword" : "password") : null);
    if (name && f[name]){ f[name].classList.add("bad"); f[name].focus(); }
    if (err.status === 401) return fail(err);
    toast(err.message, false); robot.react("error");
  }
  function settingsForm(f, run){
    f.addEventListener("input", e => e.target.classList.remove("bad"));
    f.addEventListener("submit", e => {
      e.preventDefault();
      f.querySelectorAll(".bad").forEach(x => x.classList.remove("bad"));
      busy(f.querySelector("button[type=submit]"), async () => {
        try { await run(); } catch (err){ formFail(f, err); }
      });
    });
  }
  settingsForm(stP, async () => {
    me = await api.updateProfile({ name: stP.name.value.trim(), avatarColor: pickColor });
    setNav(); render(); robot.hello(me.name);
    toast("Профиль сақталды");
  });
  settingsForm(stPw, async () => {
    me = await api.changePassword({ oldPassword: stPw.oldPassword.value, newPassword: stPw.newPassword.value });
    stPw.reset(); render(); robot.react("happy");
    toast("Құпиясөз ауыстырылды. Басқа құрылғылардағы кіру жабылды");
  });
  settingsForm(stQ, async () => {
    me = await api.setSecret({ question: stQ.question.value, answer: stQ.answer.value, password: stQ.password.value });
    stQ.reset(); robot.react("happy");
    $("#stSecretNow").textContent = `Қазіргі сұрақ: «${me.secretQuestion}».`;
    toast("Құпия сұрақ сақталды");
  });
  settingsForm(stDel, async () => {
    if (!stDel.password.value){ stDel.password.classList.add("bad"); stDel.password.focus(); return; }
    if (!confirm(tr("Аккаунт толық өшіріледі. Сенімдісіз бе?"))) return;
    await api.deleteAccount(stDel.password.value);
    closeModal(st, true);
    me = null; shownBal = null; setNav(); closeCab();
    toast("Аккаунт өшірілді. Сау болыңыз!");
  });

  /* ═════ старт: восстановить сессию ═════ */
  if (api.hasSession()){
    try { me = await api.me(); } catch { api.logout(); me = null; }
  }
  setNav();
  document.documentElement.classList.add("acc-ready");
  return { api, open: enter };
}
