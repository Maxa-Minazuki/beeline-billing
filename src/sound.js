/* ═════════════ ДЫБЫСТАР (WebAudio, файлсыз) ═════════════
   Әдепкі бойынша өшірулі. Қосылса — localStorage-та сақталады.
   Барлық дыбыс осцилляторлармен синтезделеді: сайт салмағы өспейді. */
const KEY = "bb_sound";
let ctx = null, master = null;
let on = localStorage.getItem(KEY) === "1";
const listeners = new Set();

function ac(){
  if (!ctx){
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = .22; master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

/** Бір нота: жиілік, ұзақтық, толқын түрі, кідіріс, глайд. */
function tone(freq, dur = .12, { type = "sine", delay = 0, to = null, vol = 1 } = {}){
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + .01);
  g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + .02);
}

const SOUNDS = {
  click(){ tone(880, .05, { type:"square", vol:.25 }); },
  hello(){ tone(523, .12, { type:"triangle" }); tone(659, .12, { type:"triangle", delay:.1 }); tone(784, .2, { type:"triangle", delay:.2 }); },
  happy(){ tone(660, .1, { type:"triangle" }); tone(990, .16, { type:"triangle", delay:.08 }); },
  love(){ tone(520, .3, { type:"sine", to:1040 }); },
  surprised(){ tone(300, .22, { type:"triangle", to:900 }); },
  error(){ tone(220, .14, { type:"sawtooth", vol:.35 }); tone(165, .22, { type:"sawtooth", delay:.12, vol:.35 }); },
  coin(i = 0){ tone(1320 + i * 90, .09, { type:"square", vol:.18 }); tone(1980 + i * 90, .14, { type:"square", delay:.05, vol:.14 }); },
  paid(){ [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, { type:"triangle", delay:i * .08 })); },
};

export const sound = {
  get on(){ return on; },
  set(v){
    on = !!v; localStorage.setItem(KEY, on ? "1" : "0");
    if (on){ ac(); SOUNDS.happy(); }
    listeners.forEach(f => f(on));
  },
  toggle(){ this.set(!on); },
  onChange(f){ listeners.add(f); f(on); },
  play(name, ...args){
    if (!on || !SOUNDS[name]) return;
    try { SOUNDS[name](...args); } catch { /* аудио қолжетімсіз — үнсіз */ }
  },
};
