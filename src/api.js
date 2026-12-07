/* ═════════════ API ═════════════
   Вся связь сайта с бэкендом — только через этот модуль.
   • Сайт открыт с сервера (http/https) и сервер отвечает → запросы к Spring Boot (/api/...).
   • Файл открыт без сервера (file://) → «офлайн-режим»: те же правила биллинга,
     данные хранятся в localStorage этого устройства. Интерфейс один и тот же. */

export class ApiError extends Error {
  constructor(status, code, message, extra = {}){ super(message); this.status = status; this.code = code; Object.assign(this, extra); }
}

const TOKEN_KEY = "bb_token";
const NET_ERR = "Серверге қосылу мүмкін болмады. Интернетті тексеріңіз";

/* ───────── сервер ───────── */
function remoteDriver(){
  let token = localStorage.getItem(TOKEN_KEY);

  async function call(method, url, body){
    const headers = { "Accept":"application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;
    let res;
    try { res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch { throw new ApiError(0, "NETWORK", NET_ERR); }
    const isJson = (res.headers.get("content-type") || "").includes("json");
    const data = isJson ? await res.json().catch(() => null) : await res.text();
    if (!res.ok){
      if (res.status === 401 && !url.startsWith("/api/auth/")){ token = null; localStorage.removeItem(TOKEN_KEY); }
      const d = (data && typeof data === "object") ? data : {};
      throw new ApiError(res.status, d.error || "ERROR", d.message || "Қате болды", d);
    }
    return data;
  }
  const keep = r => { token = r.token; localStorage.setItem(TOKEN_KEY, token); return r.me; };

  return {
    mode: "server",
    hasSession: () => !!token,
    register: d => call("POST", "/api/auth/register", d).then(keep),
    login: d => call("POST", "/api/auth/login", d).then(keep),
    logout(){ token = null; localStorage.removeItem(TOKEN_KEY); },
    me: () => call("GET", "/api/me"),
    tariffs: () => call("GET", "/api/tariffs"),
    topUp: amount => call("POST", "/api/me/topup", { amount }),
    setTariff: tariff => call("PUT", "/api/me/tariff", { tariff }),
    setExtra: enabled => call("PUT", "/api/me/extra", { enabled }),
    addUsage: (gb, minutes) => call("POST", "/api/me/usage", { gb, minutes }),
    createInvoice: () => call("POST", "/api/invoices"),
    pay: id => call("POST", `/api/invoices/${id}/pay`),
    invoices: () => call("GET", "/api/invoices"),
    payments: () => call("GET", "/api/me/payments"),
    exportCsv: () => call("GET", "/api/invoices/export"),
    updateProfile: d => call("PUT", "/api/me/profile", d),
    changePassword: d => call("PUT", "/api/me/password", d).then(keep),
    setSecret: d => call("PUT", "/api/me/secret", d),
    async deleteAccount(password){ await call("DELETE", "/api/me", { password }); token = null; localStorage.removeItem(TOKEN_KEY); },
    question: phone => call("POST", "/api/auth/question", { phone }),
    reset: d => call("POST", "/api/auth/reset", d).then(keep),
  };
}

/* ───────── офлайн (localStorage) — те же правила, что в BillingService.java ───────── */
const TARIFFS = [
  { code:"LITE",     title:"Beeline Lite",     price:1500, gb:5,  minutes:100, note:"Аз қолданатындарға" },
  { code:"STANDARD", title:"Beeline Standard", price:3000, gb:10, minutes:200, note:"Күнделікті таңдау" },
  { code:"PREMIUM",  title:"Beeline Premium",  price:5000, gb:20, minutes:500, note:"Шексіз дерлік" },
];
const T = code => TARIFFS.find(t => t.code === code);
const DB_KEY = "bb_local_db", SESSION_KEY = "bb_local_session";
const DAY = 864e5;

async function hash(pw){
  const data = new TextEncoder().encode("bb::" + pw);
  if (crypto?.subtle){ const h = await crypto.subtle.digest("SHA-256", data); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join(""); }
  let h = 2166136261; for (const b of data){ h ^= b; h = Math.imul(h, 16777619); } return "f" + (h >>> 0).toString(16);
}

function normalizePhone(raw){
  let d = String(raw || "").replace(/[\s()\-+]/g, "");
  if (/^7\d{10}$/.test(d)) d = "8" + d.slice(1);
  if (!/^8\d{10}$/.test(d)) throw new ApiError(400, "BAD_PHONE", "Нөмір 11 саннан тұруы керек: 87001234567");
  return d;
}

function bill(s){
  const t = T(s.tariff), allowGb = t.gb + (s.extra ? 5 : 0);
  const extraGb = Math.max(0, s.usedGb - allowGb), extraMinutes = Math.max(0, s.usedMinutes - t.minutes);
  const extraGbCost = extraGb * 100, extraMinutesCost = extraMinutes * 10, addons = s.extra ? 1000 : 0;
  return { base:t.price, extraGb, extraGbCost, extraMinutes, extraMinutesCost, addons, total: t.price + extraGbCost + extraMinutesCost + addons };
}

const localStamp = iso => { const d = new Date(iso), z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };

const normAnswer = a => String(a || "").trim().replace(/\s+/g, " ").toLowerCase();
const DEFAULT_COLOR = "#FFD400";
function checkName(name, fail){
  name = String(name || "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 40) fail(400, "VALIDATION", "Аты 2–40 әріп болуы керек", { field:"name" });
  if (!/^\p{L}[\p{L} '\-]*$/u.test(name)) fail(400, "VALIDATION", "Атында тек әріптер болуы керек", { field:"name" });
  return name;
}
function checkPassword(password, fail, field = "password"){
  if (!password || password.length < 8 || password.length > 64) fail(400, "VALIDATION", "Құпиясөз кемінде 8 таңба болуы керек", { field });
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) fail(400, "VALIDATION", "Құпиясөзде әріп пен сан болуы керек", { field });
}

function localDriver(){
  const load = () => { try { return JSON.parse(localStorage.getItem(DB_KEY)) || null; } catch { return null; } };
  let db = load();
  const save = () => localStorage.setItem(DB_KEY, JSON.stringify(db));
  let session = localStorage.getItem(SESSION_KEY);
  const fail = (status, code, message, extra) => { throw new ApiError(status, code, message, extra); };
  const number = id => "INV-" + String(id).padStart(6, "0");
  const iso = ms => new Date(ms).toISOString();

  function payment(s, type, amount, description, at = Date.now()){
    db.payments.push({ id: ++db.seq, phone:s.phone, type, amount, balanceAfter:s.balance, description, createdAt:iso(at) });
  }
  function invoice(s, at = Date.now()){
    const b = bill(s), t = T(s.tariff);
    const inv = { id: ++db.seq, phone:s.phone, tariff:t.title, base:b.base, usedGb:s.usedGb, usedMinutes:s.usedMinutes,
      extraGb:b.extraGb, extraGbCost:b.extraGbCost, extraMinutes:b.extraMinutes, extraMinutesCost:b.extraMinutesCost,
      addons:b.addons, total:b.total, status:"UNPAID", createdAt:iso(at), paidAt:null };
    inv.number = number(inv.id);
    db.invoices.push(inv); s.usedGb = 0; s.usedMinutes = 0;
    return inv;
  }

  // Аяжанның демо-аккаунты — серверлегі DataSeeder-мен бірдей
  async function seed(){
    db = { subs:{}, invoices:[], payments:[], seq:0 };
    const now = Date.now();
    const a = { name:"Аяжан", phone:"87001234567", hash: await hash("Ayazhan2026"), tariff:"STANDARD", balance:0, extra:false, usedGb:0, usedMinutes:0, createdAt:iso(now - 75*DAY),
      question:"Сүйікті түсіңіз?", answer: await hash("сары") };
    db.subs[a.phone] = a;
    const credit = (type, amt, text, at) => { a.balance += amt; payment(a, type, amt, text, at); };
    const billPaid = at => { const i = invoice(a, at); a.balance -= i.total; i.status = "PAID"; i.paidAt = iso(at + 36e5); payment(a, "INVOICE", -i.total, "Шот " + i.number, at + 36e5); };
    credit("BONUS", 2000, "Сәлемдесу бонусы", now - 75*DAY);
    credit("TOPUP", 5000, "Балансты толтыру", now - 74*DAY);
    a.usedGb = 12; a.usedMinutes = 180; billPaid(now - 45*DAY);
    a.tariff = "PREMIUM"; a.extra = true;
    credit("TOPUP", 10000, "Балансты толтыру", now - 40*DAY);
    a.usedGb = 23; a.usedMinutes = 430; billPaid(now - 15*DAY);
    credit("TOPUP", 8000, "Балансты толтыру", now - 6*DAY);
    a.usedGb = 14; a.usedMinutes = 320;
    save();
  }

  function cur(){
    const s = session && db && db.subs[session];
    if (!s) fail(401, "UNAUTHORIZED", "Алдымен кіріңіз");
    return s;
  }
  function me(s){
    const t = T(s.tariff);
    const unpaid = db.invoices.find(i => i.phone === s.phone && i.status === "UNPAID");
    return { id:s.phone, name:s.name, phone:s.phone, tariff:t, balance:s.balance, extraInternet:s.extra,
      usedGb:s.usedGb, usedMinutes:s.usedMinutes, allowanceGb: t.gb + (s.extra ? 5 : 0), allowanceMinutes:t.minutes,
      bill:bill(s), unpaidInvoice: unpaid ? unpaid.number : null, memberSince:s.createdAt,
      avatarColor: s.color || DEFAULT_COLOR, secretQuestion: s.question || null };
  }
  const done = r => { save(); return r; };
  const ready = async () => { if (!db) await seed(); };
  const byDate = (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id;

  return {
    mode: "local",
    hasSession: () => !!session,
    async register({ name, phone, password, tariff, secretQuestion, secretAnswer }){
      await ready();
      name = checkName(name, fail);
      const p = normalizePhone(phone);
      checkPassword(password, fail);
      if (db.subs[p]) fail(409, "PHONE_TAKEN", "Бұл нөмір бұрын тіркелген — кіріп көріңіз");
      const s = { name, phone:p, hash: await hash(password), tariff: T(tariff) ? tariff : "STANDARD", balance:2000, extra:false, usedGb:0, usedMinutes:0, createdAt:iso(Date.now()) };
      if (secretQuestion && secretQuestion.trim() && secretAnswer && secretAnswer.trim()){
        s.question = secretQuestion.trim().slice(0, 80); s.answer = await hash(normAnswer(secretAnswer));
      }
      db.subs[p] = s; payment(s, "BONUS", 2000, "Сәлемдесу бонусы");
      session = p; localStorage.setItem(SESSION_KEY, p);
      return done(me(s));
    },
    async login({ phone, password }){
      await ready();
      const p = normalizePhone(phone), s = db.subs[p];
      if (!s || s.hash !== await hash(password || "")) fail(401, "BAD_CREDENTIALS", "Нөмір немесе құпиясөз қате");
      session = p; localStorage.setItem(SESSION_KEY, p);
      return me(s);
    },
    logout(){ session = null; localStorage.removeItem(SESSION_KEY); },
    async me(){ await ready(); return me(cur()); },
    async tariffs(){ return TARIFFS; },
    async topUp(amount){
      const s = cur(); amount = Math.round(+amount);
      if (!(amount >= 100)) fail(400, "VALIDATION", "Ең аз сома — 100 ₸");
      if (amount > 500000) fail(400, "VALIDATION", "Бір реттік ең көп сома — 500 000 ₸");
      s.balance += amount; payment(s, "TOPUP", amount, "Балансты толтыру");
      return done(me(s));
    },
    async setTariff(code){
      const s = cur();
      if (!T(code)) fail(400, "BAD_REQUEST", "Сұраныс форматы қате");
      if (s.tariff === code) fail(400, "SAME_TARIFF", "Бұл тариф қазір қосулы");
      s.tariff = code; return done(me(s));
    },
    async setExtra(enabled){ const s = cur(); s.extra = !!enabled; return done(me(s)); },
    async addUsage(gb, minutes){
      const s = cur();
      if (gb < 0 || minutes < 0) fail(400, "VALIDATION", "Мән теріс болмауы керек");
      if (!gb && !minutes) fail(400, "EMPTY_USAGE", "GB немесе минут көрсетіңіз");
      if (s.usedGb + gb > 9999 || s.usedMinutes + minutes > 9999) fail(400, "USAGE_LIMIT", "Бір кезеңге тым көп пайдалану");
      s.usedGb += gb; s.usedMinutes += minutes; return done(me(s));
    },
    async createInvoice(){
      const s = cur();
      const unpaid = db.invoices.find(i => i.phone === s.phone && i.status === "UNPAID");
      if (unpaid) fail(409, "UNPAID_EXISTS", "Алдымен төленбеген шотты төлеңіз: " + unpaid.number);
      const inv = invoice(s);
      return done({ invoice:inv, me:me(s) });
    },
    async pay(id){
      const s = cur();
      const inv = db.invoices.find(i => i.id === +id && i.phone === s.phone);
      if (!inv) fail(404, "INVOICE_NOT_FOUND", "Шот табылмады");
      if (inv.status === "PAID") fail(409, "ALREADY_PAID", "Бұл шот бұрын төленген");
      if (s.balance < inv.total){
        const missing = inv.total - s.balance;
        fail(402, "INSUFFICIENT_FUNDS", `Қаражат жетпейді: тағы ${String(missing).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ₸ керек`, { missing });
      }
      s.balance -= inv.total; inv.status = "PAID"; inv.paidAt = iso(Date.now());
      payment(s, "INVOICE", -inv.total, "Шот " + inv.number);
      return done({ invoice:inv, me:me(s) });
    },
    async invoices(){ const s = cur(); return db.invoices.filter(i => i.phone === s.phone).sort(byDate); },
    async payments(){ const s = cur(); return db.payments.filter(p => p.phone === s.phone).sort(byDate); },
    async exportCsv(){
      const s = cur();
      const rows = db.invoices.filter(i => i.phone === s.phone).sort(byDate).map(i =>
        [i.number, localStamp(i.createdAt), i.tariff, i.base, i.extraGb, i.extraGbCost, i.extraMinutes, i.extraMinutesCost, i.addons, i.total, i.status].join(";"));
      return "﻿number;date;tariff;base;extra_gb;extra_gb_cost;extra_min;extra_min_cost;addons;total;status\n" + rows.join("\n") + "\n";
    },
    async updateProfile({ name, avatarColor }){
      const s = cur(); const n = checkName(name, fail);
      if (avatarColor != null && !/^#[0-9a-f]{6}$/i.test(avatarColor)) fail(400, "VALIDATION", "Түс форматы қате", { field:"avatarColor" });
      s.name = n; if (avatarColor) s.color = avatarColor.toUpperCase();
      return done(me(s));
    },
    async changePassword({ oldPassword, newPassword }){
      const s = cur();
      if (s.hash !== await hash(oldPassword || "")) fail(403, "BAD_PASSWORD", "Құпиясөз қате", { field:"oldPassword" });
      checkPassword(newPassword, fail, "newPassword");
      if (s.hash === await hash(newPassword)) fail(400, "SAME_PASSWORD", "Жаңа құпиясөз ескісімен бірдей");
      s.hash = await hash(newPassword); return done(me(s));
    },
    async setSecret({ password, question, answer }){
      const s = cur();
      if (s.hash !== await hash(password || "")) fail(403, "BAD_PASSWORD", "Құпиясөз қате", { field:"password" });
      if (!question || !question.trim() || !answer || !answer.trim()) fail(400, "VALIDATION", "Сұрақ пен жауапты жазыңыз");
      s.question = question.trim().slice(0, 80); s.answer = await hash(normAnswer(answer));
      return done(me(s));
    },
    async deleteAccount(password){
      const s = cur();
      if (s.hash !== await hash(password || "")) fail(403, "BAD_PASSWORD", "Құпиясөз қате", { field:"password" });
      db.invoices = db.invoices.filter(i => i.phone !== s.phone);
      db.payments = db.payments.filter(x => x.phone !== s.phone);
      delete db.subs[s.phone]; save();
      session = null; localStorage.removeItem(SESSION_KEY);
    },
    async question(phone){
      await ready();
      const s = db.subs[normalizePhone(phone)];
      if (!s || !s.question) fail(404, "NO_SECRET", "Бұл нөмірге құпия сұрақ орнатылмаған");
      return { question: s.question };
    },
    async reset({ phone, answer, newPassword }){
      await ready();
      const p = normalizePhone(phone), s = db.subs[p];
      if (!s || !s.answer || s.answer !== await hash(normAnswer(answer))) fail(401, "BAD_ANSWER", "Жауап қате", { field:"answer" });
      checkPassword(newPassword, fail, "newPassword");
      s.hash = await hash(newPassword);
      session = p; localStorage.setItem(SESSION_KEY, p);
      return done(me(s));
    },
  };
}

/* ───────── выбор режима ───────── */
export async function createApi(){
  if (/^https?:$/.test(location.protocol)){
    try {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch("/api/health", { signal: ctl.signal }); clearTimeout(timer);
      if (r.ok && (await r.json()).status === "ok") return remoteDriver();
    } catch { /* сервера нет — офлайн */ }
  }
  return localDriver();
}
