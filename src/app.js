import { tr, lang, switchLang, quickState } from "./i18n.js";   // бірінші: мәтін анимацияға дейін аударылады
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { runIntro } from "./intro.js";
import { initCabinet } from "./cabinet.js";

// любая ошибка скрипта → сайт сразу открывается в простом режиме, без зависшего загрузчика
addEventListener("error", () => document.documentElement.classList.add("failsafe"));

const $ = s => document.querySelector(s);
const lerp = (a,b,t) => a + (b-a)*t;
const clamp = (v,a,b) => Math.min(b, Math.max(a, v));
const smooth = (a,b,v) => { const t = clamp((v-a)/(b-a),0,1); return t*t*(3-2*t); };
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ═════════════ 3D-СЦЕНА ═════════════ */
const canvas = $("#gl");
// если WebGL недоступен — сайт работает со статичным роботом из SVG
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true, powerPreference:"high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
} catch (err) { renderer = null; canvas.style.display = "none"; console.warn("WebGL жоқ — 3D өшірілді", err); }

const scene = new THREE.Scene();
if (renderer){
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
}
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

// свет: тёплый ключевой, холодный контровой слева, жёлтый контровой справа
scene.add(new THREE.HemisphereLight(0xffffff, 0x202020, 0.35));
const key = new THREE.DirectionalLight(0xfff1dc, 1.4); key.position.set(4, 5, 6); scene.add(key);
const rimL = new THREE.DirectionalLight(0xdfe8ff, 3.2); rimL.position.set(-6, 3, -4); scene.add(rimL);
const rimY = new THREE.DirectionalLight(0xffd400, 3.0); rimY.position.set(6, 1.5, -3); scene.add(rimY);

/* материалы */
const M = {
  shell: new THREE.MeshPhysicalMaterial({ color:0x151517, roughness:.32, metalness:.25, clearcoat:1, clearcoatRoughness:.18 }),
  tube:  new THREE.MeshPhysicalMaterial({ color:0x111113, roughness:.5, metalness:.2, clearcoat:.4 }),
  bezel: new THREE.MeshStandardMaterial({ color:0x2c2c30, roughness:.3, metalness:.75 }),
  metal: new THREE.MeshStandardMaterial({ color:0x3b3b40, roughness:.25, metalness:.9 }),
  body:  new THREE.MeshPhysicalMaterial({ color:0x161618, roughness:.34, metalness:.25, clearcoat:1, clearcoatRoughness:.22 }),
  yellow:new THREE.MeshBasicMaterial({ color:0xffd400, toneMapped:false }),
};

function roundRect(w,h,r){
  const s = new THREE.Shape(), x=-w/2, y=-h/2;
  s.moveTo(x+r,y); s.lineTo(x+w-r,y); s.quadraticCurveTo(x+w,y,x+w,y+r);
  s.lineTo(x+w,y+h-r); s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h); s.quadraticCurveTo(x,y+h,x,y+h-r);
  s.lineTo(x,y+r); s.quadraticCurveTo(x,y,x+r,y);
  return s;
}

const robot = new THREE.Group(); scene.add(robot);
const torso = new THREE.Group(); robot.add(torso);
const head  = new THREE.Group(); robot.add(head);       // шарнир — верх шеи (y = 0)
const tv    = new THREE.Group(); head.add(tv);

/* ── голова: мягкий округлый корпус ── */
const HW = 2.5, HH = 2.0, HD = 1.6;
tv.position.y = 1.12;
tv.add(new THREE.Mesh(new RoundedBoxGeometry(HW, HH, HD, 10, .52), M.shell));

// лицевая панель (визор) поверх корпуса
const VW = 2.16, VH = 1.66;
const visor = new THREE.Mesh(new THREE.ExtrudeGeometry(roundRect(VW, VH, .52),
  { depth:.08, bevelEnabled:true, bevelSize:.035, bevelThickness:.035, bevelSegments:4, curveSegments:24 }), M.bezel);
visor.position.z = HD/2 - .1; tv.add(visor);

// экран-лицо: холст с прозрачными скруглёнными углами
const SW = 1.94, SH = 1.44, SX = 0, SZ = HD/2 + .02;
const scr = document.createElement("canvas"); scr.width = 640; scr.height = 476;
const sx = scr.getContext("2d");
const scrTex = new THREE.CanvasTexture(scr);
scrTex.colorSpace = THREE.SRGBColorSpace; scrTex.anisotropy = 8;
const screenGeo = new THREE.PlaneGeometry(SW, SH, 40, 32);
{ const p = screenGeo.attributes.position;
  for (let i=0;i<p.count;i++){ const x=p.getX(i)/(SW/2), y=p.getY(i)/(SH/2); p.setZ(i, .05*(1-x*x*.85)*(1-y*y*.85)); }
  screenGeo.computeVertexNormals(); }
const screen = new THREE.Mesh(screenGeo, new THREE.MeshBasicMaterial({ map:scrTex, transparent:true, toneMapped:false }));
screen.position.set(SX, 0, SZ); tv.add(screen);
const SCR_R = 132;   // радиус скругления экрана в пикселях холста
const maskCv = document.createElement("canvas"); maskCv.width = 640; maskCv.height = 476;
{ const g = maskCv.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0,0,640,476); g.fillStyle = "#fff"; g.beginPath(); g.roundRect(0,0,640,476,SCR_R); g.fill(); }
const glass = new THREE.Mesh(screenGeo, new THREE.MeshStandardMaterial({ color:0x2a2a2a, metalness:1, roughness:.12, alphaMap:new THREE.CanvasTexture(maskCv), transparent:true, blending:THREE.AdditiveBlending, depthWrite:false }));
glass.position.set(SX, 0, SZ + .006); tv.add(glass);

// «ушки»-динамики с жёлтым кольцом
for (const s of [-1, 1]){
  const ear = new THREE.Group(); ear.position.set(s*(HW/2 + .02), -.02, 0); tv.add(ear);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.22,48), M.tube); pod.rotation.z = Math.PI/2; ear.add(pod);
  const capM = new THREE.Mesh(new THREE.CylinderGeometry(.3,.33,.08,48), M.metal); capM.rotation.z = Math.PI/2; capM.position.x = s*.13; ear.add(capM);
  const ringY = new THREE.Mesh(new THREE.TorusGeometry(.36,.022,12,64), M.yellow); ringY.rotation.y = Math.PI/2; ringY.position.x = s*.115; ear.add(ringY);
}

// антенна с шариком — пружинит при движении головы
const ant = new THREE.Group(); ant.position.set(.35, HH/2 - .04, -.15); ant.rotation.z = -.18; tv.add(ant);
ant.add(new THREE.Mesh(new THREE.SphereGeometry(.15,32,16,0,Math.PI*2,0,Math.PI/2), M.metal));
const stalk = new THREE.Mesh(new THREE.CylinderGeometry(.022,.03,.62,16), M.metal); stalk.position.y = .31; ant.add(stalk);
const bulb = new THREE.Mesh(new THREE.SphereGeometry(.11,32,24), M.yellow); bulb.position.y = .66; ant.add(bulb);
const bulbGlow = new THREE.Sprite(new THREE.SpriteMaterial({ color:0xffc800, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false, opacity:.0 }));
bulbGlow.scale.set(.7,.7,1); bulbGlow.position.y = .66; ant.add(bulbGlow);
const antSpring = { a:0, v:0, b:0, w:0, prevY:0, prevX:0 };

// маленькое крепление под головой
const mount = new THREE.Mesh(new THREE.CylinderGeometry(.36,.3,.16,40), M.metal); mount.position.y = .08; head.add(mount);

/* свечение: ореол за головой + тёплый свет снизу */
const haloCv = document.createElement("canvas"); haloCv.width = haloCv.height = 128;
{ const g = haloCv.getContext("2d"), gr = g.createRadialGradient(64,64,0,64,64,64);
  gr.addColorStop(0,"rgba(255,255,255,1)"); gr.addColorStop(.35,"rgba(255,255,255,.35)"); gr.addColorStop(1,"rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0,0,128,128); }
const haloTex = new THREE.CanvasTexture(haloCv);
bulbGlow.material.map = haloTex;
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map:haloTex, color:0xffc800, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false, opacity:0 }));
halo.scale.set(7.5, 6, 1); halo.position.set(0, -.2, -2.2); tv.add(halo);
const glow = new THREE.PointLight(0xffd46a, 0, 6, 2); glow.position.set(0, -1.3, SZ + .4); tv.add(glow);

/* ── тело: глянцевый корпус, грудная панель, плечи и руки ── */
const MB = {
  matte:  new THREE.MeshStandardMaterial({ color:0x1c1c1f, roughness:.72, metalness:.18 }),   // мягкий графит
  groove: new THREE.MeshStandardMaterial({ color:0x040404, roughness:.9 }),                   // тёмные швы
};
const neck = new THREE.Mesh(new THREE.CylinderGeometry(.2,.25,.55,32), M.metal); neck.position.y = -.2; torso.add(neck);
for (let i=0;i<2;i++){ const r = new THREE.Mesh(new THREE.TorusGeometry(.235 + i*.012,.03,12,40), M.tube); r.rotation.x = Math.PI/2; r.position.y = -.06 - i*.13; torso.add(r); }

// силуэт корпуса (радиус по высоте) — чуть приталенный
const PROFILE = [[0,-.24],[.3,-.25],[.56,-.33],[.85,-.47],[1.04,-.68],[1.1,-.95],[1.08,-1.5],[.98,-2.2],[.9,-2.9],[.9,-7],[0,-7]];
const BSX = 1.22, BSZ = .8;
const rAt = y => { for (let i=1;i<PROFILE.length;i++){ const [r0,y0] = PROFILE[i-1], [r1,y1] = PROFILE[i]; if (y <= y0 && y >= y1) return r0 + (r1-r0)*(y-y0)/(y1-y0); } return .9; };
const bust = new THREE.Mesh(new THREE.LatheGeometry(PROFILE.map(([x,y])=>new THREE.Vector2(x,y)), 72), M.body);
bust.scale.set(BSX, 1, BSZ); torso.add(bust);

// матовый «пояс» и тонкие швы
const belly = new THREE.Mesh(new THREE.LatheGeometry([[.0,-1.95],[1.0,-1.95],[1.015,-2.05],[.99,-2.2],[.92,-2.9],[.92,-7],[0,-7]].map(([x,y])=>new THREE.Vector2(x,y)), 72), MB.matte);
belly.scale.set(BSX, 1, BSZ); torso.add(belly);
for (const y of [-1.8, -1.95]){
  const seam = new THREE.Mesh(new THREE.TorusGeometry(rAt(y) + .006, .014, 8, 96), MB.groove);
  seam.rotation.x = Math.PI/2; seam.scale.set(BSX, BSZ, 1); seam.position.y = y; torso.add(seam);
}
const collar = new THREE.Mesh(new THREE.TorusGeometry(.38,.055,16,48), M.metal); collar.rotation.x = Math.PI/2; collar.position.y = -.34; torso.add(collar);

// грудная панель — изогнута по форме корпуса, рисунок на холсте
const panelCv = document.createElement("canvas"); panelCv.width = 512; panelCv.height = 384;
function drawPanel(){ const g = panelCv.getContext("2d"); g.clearRect(0, 0, 512, 384);
  g.beginPath(); g.roundRect(8, 8, 496, 368, 74);
  const gr = g.createLinearGradient(0, 0, 0, 384); gr.addColorStop(0, "#202024"); gr.addColorStop(1, "#0b0b0c");
  g.fillStyle = gr; g.fill(); g.lineWidth = 6; g.strokeStyle = "#3a3a40"; g.stroke();
  [["#FFD400"],["#3a3a3e"],["#3a3a3e"]].forEach(([c], i) => { g.fillStyle = c; g.beginPath(); g.arc(78 + i*30, 70, 9, 0, Math.PI*2); g.fill(); });
  g.fillStyle = "#5a5a62"; g.font = "600 30px 'IBM Plex Mono', monospace"; g.textAlign = "right"; g.textBaseline = "middle"; g.fillText("B-01", 436, 72);
  g.fillStyle = "#050505"; for (let i=0;i<3;i++){ g.beginPath(); g.roundRect(176, 286 + i*24, 160, 10, 5); g.fill(); }
}
drawPanel();
const panelTex = new THREE.CanvasTexture(panelCv); panelTex.colorSpace = THREE.SRGBColorSpace; panelTex.anisotropy = 8;
const PANEL_Y = -1.24, PANEL_R = rAt(PANEL_Y) + .035, PANEL_H = .98, PANEL_T = 1.05;
const panel = new THREE.Mesh(new THREE.CylinderGeometry(PANEL_R, PANEL_R, PANEL_H, 48, 1, true, -PANEL_T/2, PANEL_T),
  new THREE.MeshPhysicalMaterial({ map:panelTex, transparent:true, alphaTest:.5, roughness:.28, metalness:.3, clearcoat:1, clearcoatRoughness:.15, side:THREE.FrontSide }));
panel.scale.set(BSX, 1, BSZ); panel.position.y = PANEL_Y; torso.add(panel);

// огонёк-«сердце» в центре панели
const heart = new THREE.Group(); heart.position.set(0, PANEL_Y + .04, PANEL_R*BSZ + .025); heart.scale.setScalar(.8); torso.add(heart);
heart.add(new THREE.Mesh(new THREE.TorusGeometry(.17,.03,12,48), M.yellow));
const heartCore = new THREE.Mesh(new THREE.CircleGeometry(.11,40), new THREE.MeshBasicMaterial({ color:0xffd400, transparent:true, opacity:.6, toneMapped:false }));
heart.add(heartCore);

// плечи и руки: шарнир с жёлтым кольцом → плечо → локоть → предплечье → манжета → ладонь
function makeArm(side){
  const arm = new THREE.Group(); arm.position.set(side*1.36, -.8, 0); torso.add(arm);
  arm.add(new THREE.Mesh(new THREE.SphereGeometry(.34, 32, 24), M.metal));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.3, .026, 12, 48), M.yellow); ring.rotation.y = Math.PI/2; ring.position.x = side*.16; arm.add(ring);
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(.22, .55, 8, 24), M.body); upper.position.y = -.5; arm.add(upper);
  const elbow = new THREE.Group(); elbow.position.y = -.94; arm.add(elbow);
  elbow.add(new THREE.Mesh(new THREE.SphereGeometry(.2, 24, 16), M.metal));
  const fore = new THREE.Mesh(new THREE.CapsuleGeometry(.19, .45, 8, 24), MB.matte); fore.position.y = -.42; elbow.add(fore);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(.18, .03, 10, 40), M.yellow); cuff.rotation.x = Math.PI/2; cuff.position.y = -.72; elbow.add(cuff);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(.25, 28, 20), M.body); hand.scale.set(1, 1.08, .85); hand.position.y = -.94; elbow.add(hand);
  return { arm, elbow, side };
}
const arms = [makeArm(-1), makeArm(1)];
const wave = { k:0 };


/* ═════════════ ЭКРАН РОБОТА (2D-холст) ═════════════ */
const W = scr.width, H = scr.height;
const scan = document.createElement("canvas"); scan.width = W; scan.height = H;
{ const g = scan.getContext("2d"); g.fillStyle = "rgba(0,0,0,.22)"; for (let y=0;y<H;y+=4) g.fillRect(0,y,W,1.4); }
const noise = [0,1,2].map(()=>{ const c = document.createElement("canvas"); c.width = W/2; c.height = H/2;
  const g = c.getContext("2d"), d = g.createImageData(c.width,c.height);
  for (let i=0;i<d.data.length;i+=4){ const v = Math.random()*255; d.data[i]=d.data[i+1]=d.data[i+2]=v; d.data[i+3]=255; }
  g.putImageData(d,0,0); return c; });

const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const CODE = [
  "Subscriber s = subs.get(phone);",
  "Tariff t = s.getTariff();",
  "int total = t.getPrice();",
  "total += extraGB * 100;",
  "total += extraMin * 10;",
  "for (PlanItem i : services)",
  "    total += i.getPrice();",
  "if (balance < total)",
  "    throw new InsufficientFunds…",
  "balance -= total;",
  "files.save(\"invoices.csv\");",
  "// ✓ шот дайын",
];

// состояние экрана
const S = {
  power:0, eyeX:0, eyeY:0, open:1, scale:1, glitch:0, blush:.28, smile:.4, b:0, bv:0,
  mode:"face", shown:"face", info:0, t1:"", t2:"", sum:0, sumT:0, emo:"none", emoK:0, click:0, helloName:"АЯЖАН",
  t0:performance.now(), helloUntil:0,
};
const INFO_MODES = new Set(["msg","tariff","sum","code","error","hello"]);

function heartPath(x, y, s){
  sx.beginPath();
  sx.moveTo(x, y + .55*s);
  sx.bezierCurveTo(x - 1.15*s, y - .1*s, x - .55*s, y - .95*s, x, y - .38*s);
  sx.bezierCurveTo(x + .55*s, y - .95*s, x + 1.15*s, y - .1*s, x, y + .55*s);
}

function eye(cx, cy, s, side, emo){
  const ew = 96*s, eh = 128*s;
  const g1 = sx.createRadialGradient(cx,cy,0,cx,cy,eh*1.5);
  g1.addColorStop(0,"rgba(255,212,0,.3)"); g1.addColorStop(1,"rgba(255,212,0,0)");
  sx.fillStyle = g1; sx.fillRect(cx-eh*1.6,cy-eh*1.6,eh*3.2,eh*3.2);
  sx.shadowColor = "#FFD400"; sx.shadowBlur = 34;
  sx.strokeStyle = "#FFE45C"; sx.fillStyle = "#FFE45C"; sx.lineCap = "round"; sx.lineJoin = "round";

  if (emo === "happy"){                       // ^ ^
    sx.lineWidth = ew*.32;
    sx.beginPath(); sx.arc(cx, cy + eh*.28, ew*.58, Math.PI*1.1, Math.PI*1.9); sx.stroke();
  } else if (emo === "love"){                 // ♥ ♥
    const k = 1 + Math.max(0, Math.sin(performance.now()*.008))*.12;
    heartPath(cx, cy, 70*s*k); sx.fill();
    sx.shadowBlur = 0; sx.fillStyle = "rgba(255,255,255,.85)";
    sx.beginPath(); sx.arc(cx - 26*s, cy - 22*s, 11*s, 0, Math.PI*2); sx.fill();
  } else if (emo === "error"){                // > <
    sx.lineWidth = ew*.26; const d = ew*.42;
    sx.beginPath();
    if (side < 0){ sx.moveTo(cx - d, cy - d); sx.lineTo(cx + d*.7, cy); sx.lineTo(cx - d, cy + d); }
    else         { sx.moveTo(cx + d, cy - d); sx.lineTo(cx - d*.7, cy); sx.lineTo(cx + d, cy + d); }
    sx.stroke();
  } else if (emo === "surprised"){            // O O
    const r = ew*.62;
    const g2 = sx.createRadialGradient(cx - r*.3, cy - r*.3, 0, cx, cy, r);
    g2.addColorStop(0,"#FFF6C4"); g2.addColorStop(1,"#FFC400");
    sx.fillStyle = g2; sx.beginPath(); sx.arc(cx, cy, r, 0, Math.PI*2); sx.fill();
    sx.shadowBlur = 0; sx.fillStyle = "rgba(255,255,255,.95)";
    sx.beginPath(); sx.arc(cx - r*.32, cy - r*.32, r*.26, 0, Math.PI*2); sx.fill();
  } else {                                    // обычные глаза-«таблетки»
    const w = ew * (1 - Math.abs(S.eyeX)/800), h = Math.max(eh*S.open, 10);
    const g2 = sx.createLinearGradient(cx, cy-h/2, cx, cy+h/2);
    g2.addColorStop(0,"#FFF6C4"); g2.addColorStop(.5,"#FFE45C"); g2.addColorStop(1,"#FFC400");
    sx.fillStyle = g2;
    sx.beginPath(); sx.roundRect(cx-w/2, cy-h/2, w, h, Math.min(w,h)/2); sx.fill();
    sx.shadowBlur = 0;
    if (S.open > .55){
      sx.fillStyle = "rgba(255,255,255,.95)";
      sx.beginPath(); sx.arc(cx - w*.17, cy - h*.2, w*.17, 0, Math.PI*2); sx.fill();
      sx.fillStyle = "rgba(255,255,255,.75)";
      sx.beginPath(); sx.arc(cx + w*.15, cy + h*.14, w*.075, 0, Math.PI*2); sx.fill();
    }
  }
  sx.shadowBlur = 0;
}

function mouth(mx, my, emo, a){
  if (a < .02) return;
  sx.globalAlpha = a;
  sx.strokeStyle = sx.fillStyle = "#FFE45C"; sx.lineWidth = 9; sx.lineCap = "round"; sx.lineJoin = "round";
  sx.shadowColor = "#FFD400"; sx.shadowBlur = 16;
  sx.beginPath();
  if (emo === "happy"){ sx.arc(mx, my - 6, 36, 0, Math.PI); sx.closePath(); sx.fill(); }
  else if (emo === "surprised"){ sx.arc(mx, my, 15, 0, Math.PI*2); sx.stroke(); }
  else if (emo === "error"){ sx.moveTo(mx-36,my); for (let i=1;i<=6;i++) sx.lineTo(mx-36+i*12, my + (i%2 ? -9 : 0)); sx.stroke(); }
  else { const mw = 18 + 20*S.smile; sx.arc(mx, my - mw*.75, mw, Math.PI*.22, Math.PI*.78); sx.stroke(); }
  sx.shadowBlur = 0; sx.globalAlpha = 1;
}

function glowText(txt, x, y, font, color = "#FFE14D", blur = 18){
  sx.font = font; sx.fillStyle = color; sx.shadowColor = "#FFD400"; sx.shadowBlur = blur;
  sx.fillText(tr(txt), x, y); sx.shadowBlur = 0;
}

function drawInfo(t, a){
  if (a < .01) return;
  sx.save(); sx.globalAlpha = a; sx.textAlign = "center"; sx.textBaseline = "middle";
  const m = S.shown, y = H/2 + 78;
  if (m === "msg"){
    glowText(S.t1 + (Math.floor(t/450)%2 ? "_" : " "), W/2, y + 20, "600 34px 'IBM Plex Mono', monospace");
  } else if (m === "hello"){
    glowText("СӘЛЕМ,", W/2, y - 14, "900 54px Montserrat, sans-serif", "#FFE45C", 22);
    const nm = S.helloName + "!"; let fs = 72; sx.font = `900 ${fs}px Montserrat, sans-serif`;
    while (sx.measureText(nm).width > W - 100 && fs > 30){ fs -= 4; sx.font = `900 ${fs}px Montserrat, sans-serif`; }
    glowText(nm, W/2, y + 54, sx.font, "#FFE45C", 26);
  } else if (m === "tariff" || m === "error"){
    let size = 74; sx.font = `900 ${size}px Montserrat, sans-serif`;
    while (sx.measureText(S.t1).width > W - 110 && size > 30){ size -= 4; sx.font = `900 ${size}px Montserrat, sans-serif`; }
    glowText(S.t1, W/2, y, sx.font, m === "error" ? "#FFE14D" : "#FFE45C", 24);
    glowText(S.t2, W/2, y + 72, "600 22px 'IBM Plex Mono', monospace", "rgba(255,225,77,.75)", 10);
  } else if (m === "sum"){
    const txt = fmt(S.sum) + " ₸";
    let size = 84; sx.font = `900 ${size}px Montserrat, sans-serif`;
    while (sx.measureText(txt).width > W - 110 && size > 30){ size -= 4; sx.font = `900 ${size}px Montserrat, sans-serif`; }
    glowText(txt, W/2, y, sx.font, "#FFE45C", 26);
    glowText(S.t2, W/2, y + 74, "600 22px 'IBM Plex Mono', monospace", "rgba(255,225,77,.75)", 10);
  } else if (m === "code"){
    sx.textAlign = "left"; sx.font = "600 21px 'IBM Plex Mono', monospace";
    const lh = 33, top = 196, bottom = H - 40, total = CODE.length * lh;
    const off = (t*.028) % total;
    sx.save(); sx.beginPath(); sx.rect(0, top, W, bottom - top); sx.clip();
    for (let k=0;k<2;k++) for (let i=0;i<CODE.length;i++){
      const yy = top + 16 + i*lh + k*total - off;
      if (yy < top - lh || yy > bottom + lh) continue;
      const edge = Math.min(1, (yy - top)/60, (bottom - yy)/60);
      sx.globalAlpha = a * Math.max(0, edge);
      sx.fillStyle = CODE[i].startsWith("//") ? "rgba(255,212,0,.55)" : "#FFE14D";
      sx.fillText(CODE[i], 64, yy);
    }
    sx.restore();
  }
  sx.restore();
}

function drawScreen(t){
  const p = S.power;
  sx.clearRect(0,0,W,H);
  sx.save();
  sx.beginPath(); sx.roundRect(0,0,W,H,SCR_R); sx.clip();
  sx.fillStyle = "#030303"; sx.fillRect(0,0,W,H);
  if (p <= 0){ sx.restore(); scrTex.needsUpdate = true; return; }

  const lineK = smooth(0,.35,p), openK = smooth(.3,.75,p);
  const ch = Math.max(2, H*openK);
  sx.save();
  sx.beginPath(); sx.rect(W/2 - W*lineK/2, H/2 - ch/2, W*lineK, ch); sx.clip();

  const bg = sx.createRadialGradient(W/2,H/2,20,W/2,H/2,W*.62);
  bg.addColorStop(0, S.emo === "error" ? "#1f0d08" : "#1a170b"); bg.addColorStop(1,"#050505");
  sx.fillStyle = bg; sx.fillRect(0,0,W,H);
  const by = ((t*.06) % (H+160)) - 80;
  const band = sx.createLinearGradient(0,by-60,0,by+60);
  band.addColorStop(0,"rgba(255,230,140,0)"); band.addColorStop(.5,"rgba(255,230,140,.045)"); band.addColorStop(1,"rgba(255,230,140,0)");
  sx.fillStyle = band; sx.fillRect(0,by-60,W,120);

  // лицо: при показе информации глаза уменьшаются и уходят вверх
  const inf = S.info, face = 1 - inf;
  const es = S.scale * (1 - .48*inf);
  const spread = 118 * (1 - .32*inf);
  const cy = H/2 - 14 + S.eyeY*face - 112*inf;
  const ex = S.eyeX * (1 - .6*inf);
  const emo = S.emo;

  const bl = S.blush * face * (emo === "error" ? 0 : 1);
  if (bl > .01){
    for (const s of [-1,1]){
      const bx = W/2 + s*196 + ex*.9, byy = cy + 92;
      const g = sx.createRadialGradient(bx,byy,0,bx,byy,58);
      g.addColorStop(0,`rgba(255,140,60,${.7*bl})`); g.addColorStop(1,"rgba(255,140,60,0)");
      sx.fillStyle = g; sx.beginPath(); sx.ellipse(bx, byy, 58, 30, 0, 0, Math.PI*2); sx.fill();
    }
  }
  eye(W/2 - spread + ex, cy, es, -1, emo);
  eye(W/2 + spread + ex, cy, es,  1, emo);
  mouth(W/2 + ex*.9, cy + 98, emo, face);
  drawInfo(t, inf);

  sx.globalAlpha = .06; sx.drawImage(noise[Math.floor(t/60)%3], 0, 0, W, H); sx.globalAlpha = 1;
  sx.drawImage(scan, 0, 0);
  const vg = sx.createRadialGradient(W/2,H/2,W*.32,W/2,H/2,W*.7);
  vg.addColorStop(0,"rgba(0,0,0,0)"); vg.addColorStop(1,"rgba(0,0,0,.7)");
  sx.fillStyle = vg; sx.fillRect(0,0,W,H);
  if (S.glitch > .02){
    for (let i=0;i<6;i++){ const y = Math.random()*H, h = 6 + Math.random()*36, dx = (Math.random()-.5)*70*S.glitch;
      sx.drawImage(scr, 0, y, W, h, dx, y, W, h); }
  }
  sx.restore();
  if (p < 1){
    const f = (1 - smooth(.35,1,p)) * smooth(0,.12,p);
    sx.fillStyle = `rgba(255,250,230,${f*.9})`;
    sx.fillRect(W/2 - W*lineK/2, H/2 - ch/2, W*lineK, ch);
  }
  sx.restore();
  scrTex.needsUpdate = true;
}

/* ═════════════ ВВОД ═════════════ */
const ptr = { x:0, y:0, cx:innerWidth/2, cy:innerHeight/2, last:performance.now() };
const wander = { x:0, y:0, next:0 };
addEventListener("pointermove", e => {
  ptr.cx = e.clientX; ptr.cy = e.clientY;
  ptr.x = (e.clientX / innerWidth) * 2 - 1;
  ptr.y = -((e.clientY / innerHeight) * 2 - 1);
  ptr.last = performance.now();
}, { passive:true });

const HOVER_SEL = "a,button,input,label,[data-tariff],[data-err],.classes span";
let hovering = false;
document.addEventListener("pointerover", e => {
  hovering = !!e.target.closest(HOVER_SEL);
  $(".cursor").classList.toggle("hover", !!e.target.closest("a,button"));
});
addEventListener("pointerdown", e => {
  if (e.target.closest("a,button,input,label,.panel,.card,.err")) return;
  S.glitch = .6; S.click = performance.now() + 1300; S.bv -= .09; antSpring.v += .22;
  if (active === "hero" || active === "final") S.helloUntil = performance.now() + 2600;   // тап по роботу — он снова здоровается
});

dockEl && dockEl.addEventListener("click", () => {
  flashEmo = "love"; flashUntil = performance.now() + 1800; antSpring.v += .4; S.bv -= .12;
});
// номера секций (для крупных цифр на телефоне)
document.querySelectorAll(".sec").forEach(sec => {
  const l = sec.querySelector(".label"), m = l && l.textContent.match(/^\s*(\d+)/);
  if (m) sec.dataset.n = m[1];
});

const dot = $(".cursor .dot"), ring = $(".cursor .ring");
const ringPos = { x:ptr.cx, y:ptr.cy };

document.querySelectorAll("[data-magnet]").forEach(el => {
  el.addEventListener("pointermove", e => {
    const b = el.getBoundingClientRect();
    gsap.to(el, { x:(e.clientX - b.left - b.width/2)*.3, y:(e.clientY - b.top - b.height/2)*.4, duration:.6, ease:"power3.out" });
  });
  el.addEventListener("pointerleave", () => gsap.to(el, { x:0, y:0, duration:.9, ease:"elastic.out(1,.4)" }));
});

/* ═════════════ ПОЗЫ РОБОТА ПО СЕКЦИЯМ ═════════════
   nx, ny — центр головы в долях экрана (-1…1), s — масштаб,
   look — куда смотреть, lw — насколько это важнее курсора */
const PEEK_M = { dock:true };   // телефон: голова робота в круглом «доке» в правом нижнем углу
const POSES = {
  hero:    { d:{ nx:0,   ny:.16, s:1 },                                      m:{ nx:0, ny:.1, s:.92 },  mode:"face" },
  about:   { d:{ nx:.64, ny:.08, s:.92, ry:-.25, look:[-.9,-.15], lw:.75 },   m:PEEK_M, mode:"msg" },
  tariffs: { d:{ nx:.81, ny:.04, s:.56, ry:-.25, look:[-.7,-.2],  lw:.4 },    m:PEEK_M, mode:"tariff" },
  invoice: { d:{ nx:.56, ny:.06, s:.95, ry:-.2,  look:[-.85,-.2], lw:.55 },   m:PEEK_M, mode:"sum" },
  demo:    { d:{ nx:.66, ny:.04, s:.8,  ry:-.18 },                            m:PEEK_M, mode:"face" },
  system:  { d:{ nx:.6,  ny:.06, s:.85, ry:-.22, look:[-.8,-.1],  lw:.5 },    m:PEEK_M, mode:"code" },
  errors:  { d:{ nx:.6,  ny:.06, s:.88, ry:-.22, look:[-.8,0],    lw:.45 },   m:PEEK_M, mode:"face" },
  tech:    { d:{ nx:0,   ny:-2.4, s:.8 },                                     m:{ nx:0, ny:-2.4, s:.6 }, mode:"face" },
  wins:    { d:{ nx:.7,  ny:-.95, s:.7, rz:.14 },                             m:PEEK_M, mode:"face" },
  final:   { d:{ nx:0,   ny:.16, s:1 },                                       m:{ nx:0, ny:.09, s:1 },  mode:"msg" },
  cab:     { d:{ nx:.74, ny:.02, s:.74, ry:-.32, look:[-.8,-.05], lw:.35 },  m:PEEK_M, mode:"sum" },
};
let cabOpen = false, cabBalance = 0;
const pose = { nx:0, ny:.16, s:1, ry:0, rz:0 };
const sections = [...document.querySelectorAll("[data-pose]")];
let active = "hero";
// активная секция — та, что пересекает середину экрана
const io = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) active = e.target.dataset.pose;
}, { rootMargin:"-50% 0px -50% 0px" });
sections.forEach(s => io.observe(s));

/* ═════════════ РАЗМЕРЫ ═════════════ */
let mobile = false;
const view = { halfH:2.5, halfW:4 };
function resize(){
  const w = innerWidth, h = innerHeight, aspect = w/h;
  renderer && renderer.setSize(w, h, false);
  camera.aspect = aspect;
  mobile = aspect < .85 || w < 700;
  const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  const dist = Math.max(10, 4.6 / (2*halfTan*aspect));
  camera.position.set(0, .35, dist);
  camera.lookAt(0, .1, 0);
  camera.updateProjectionMatrix();
  view.halfH = dist * halfTan; view.halfW = view.halfH * aspect;
  fitMega();
}
function fitMega(){
  document.querySelectorAll(".mega").forEach(el => {
    el.style.fontSize = "100px";
    const w = el.querySelector(".line>span").getBoundingClientRect().width || 1;
    el.style.fontSize = Math.min(100 * innerWidth * .92 / w, innerHeight * .42) + "px";
  });
}
const dockEl = document.querySelector(".bot-dock");
const DOCK = { nx:.6, ny:-.8, s:.3, dock:true };
function placeDock(){
  if (!dockEl || !mobile) return;
  const r = { cx: innerWidth - 14 - 59, cy: innerHeight - 14 - 59 };            // центр круга (как в CSS)
  DOCK.nx = r.cx / innerWidth * 2 - 1;
  DOCK.ny = 1 - (r.cy + 4) / innerHeight * 2;
  DOCK.s = 78 / (2.5 * innerWidth / (2 * view.halfW));                            // голова ≈ 78px
}
addEventListener("resize", () => { resize(); placeDock(); });
document.fonts && document.fonts.addEventListener("loadingdone", fitMega);
resize(); placeDock();

/* ═════════════ СОСТОЯНИЕ СЕКЦИЙ ═════════════ */
let hoverTariff = null, hoverErr = null, demoEmo = "none", flashEmo = null, flashUntil = 0;
const TARIFFS = {
  Lite:     { price:1500, gb:5,  min:100 },
  Standard: { price:3000, gb:10, min:200 },
  Premium:  { price:5000, gb:20, min:500 },
};
const inv = { sum:0, paid:false, shown:0 };

/* ═════════════ ЦИКЛ ═════════════ */
let blinkAt = performance.now() + 2200, glReady = false, isDocked = false, bodyK = 1;
const state = { hx:0, hy:0, ex:0, ey:0, rise:4.5 };

function tick(){
  const t = performance.now();
  const P = cabOpen ? POSES.cab : (POSES[active] || POSES.hero);
  let tgt = (mobile && P.m) ? P.m : P.d;
  if (tgt.dock) tgt = DOCK;
  // в доке — только голова: туловище плавно убираем
  const docked = !!tgt.dock && Math.abs(pose.s - tgt.s) < .2;
  if (docked !== isDocked){ isDocked = docked; document.documentElement.classList.toggle("docked", docked); }
  bodyK = lerp(bodyK, tgt.dock ? 0 : 1, .1);
  torso.scale.setScalar(Math.max(.001, bodyK)); torso.visible = bodyK > .02;

  // плавно переезжаем в позу секции
  const f = .06;
  pose.nx = lerp(pose.nx, tgt.nx, f); pose.ny = lerp(pose.ny, tgt.ny, f); pose.s = lerp(pose.s, tgt.s, f);
  pose.ry = lerp(pose.ry, tgt.ry || 0, f); pose.rz = lerp(pose.rz, tgt.rz || 0, f);

  // куда смотреть
  let tx = ptr.x, ty = ptr.y;
  if (t - ptr.last > 3500){
    if (t > wander.next){ wander.x = (Math.random()*2-1)*.8; wander.y = (Math.random()*2-1)*.5; wander.next = t + 1600 + Math.random()*2200; }
    tx = wander.x; ty = wander.y;
  }
  if (tgt.look && !mobile){ tx = lerp(tx, tgt.look[0], tgt.lw); ty = lerp(ty, tgt.look[1], tgt.lw); }

  state.hx = lerp(state.hx, tx, .055); state.hy = lerp(state.hy, ty, .055);
  state.ex = lerp(state.ex, tx, .16);  state.ey = lerp(state.ey, ty, .16);
  head.rotation.y = state.hx * .55;
  head.rotation.x = -state.hy * .22 + Math.sin(t*.0011)*.012;
  head.rotation.z = -state.hx * .12 + Math.sin(t*.0007) * .045;
  torso.rotation.y = state.hx * .12;
  head.position.y = Math.sin(t*.0012) * .025;
  S.eyeX = state.ex * 105; S.eyeY = -state.ey * 62;

  // режим экрана (в кабинете разделы сайта не влияют на робота)
  const act = cabOpen ? "cab" : active;
  let mode = P.mode;
  if (act === "about"){ S.t1 = "ТӨЛЕМ: ? ₸"; }
  if (act === "tariffs"){
    if (hoverTariff){ const tf = TARIFFS[hoverTariff]; S.t1 = hoverTariff.toUpperCase(); S.t2 = `${fmt(tf.price)} ₸ · ${tf.gb} GB · ${tf.min} МИН`; }
    else { S.t1 = "3 ТАРИФ"; S.t2 = "ТАҢДАҢЫЗ ↓"; }
  }
  if (act === "invoice"){ S.sumT = inv.sum; S.t2 = inv.paid ? "ТӨЛЕНДІ ✓" : "БАРЛЫҒЫ"; }
  if (act === "errors" && hoverErr){ mode = "error"; S.t1 = hoverErr; S.t2 = "ҚАТЕ ТОҚТАТЫЛДЫ"; }
  if (act === "final"){ S.t1 = "РАХМЕТ, АЯЖАН!"; }
  if (cabOpen){ S.sumT = cabBalance; S.t2 = "БАЛАНС"; }
  if (cabOpen && t < paidUntil){ S.sumT = paidSum; S.t2 = "ТӨЛЕНДІ ✓"; }
  if (t < S.helloUntil){ mode = "hello"; }
  S.mode = mode;
  let infoT = INFO_MODES.has(S.mode) ? 1 : 0;
  if (S.mode !== S.shown){ infoT = 0; if (S.info < .04) S.shown = S.mode; }
  S.info = lerp(S.info, infoT, .09);
  S.sum = lerp(S.sum, S.sumT, .12); if (Math.abs(S.sum - S.sumT) < 1) S.sum = S.sumT;

  // эмоции
  let emo = "none";
  if (act === "demo") emo = demoEmo;
  if (act === "invoice" && inv.paid) emo = "happy";
  if (act === "errors" && hoverErr) emo = "error";
  if (act === "final") emo = "love";
  if (flashEmo && t < flashUntil) emo = flashEmo;
  if (t < S.click || t < S.helloUntil) emo = "happy";
  S.emo = emo;
  if (emo === "error" && Math.random() < .05) S.glitch = Math.max(S.glitch, .45);

  // моргание
  if (t > blinkAt){ const d = t - blinkAt; S.open = d < 90 ? 1 - d/90 : d < 200 ? (d-90)/110 : 1;
    if (d >= 200){ S.open = 1; blinkAt = t + 1800 + Math.random()*3500 + (Math.random() < .2 ? -1400 : 0); } }
  S.scale = lerp(S.scale, hovering && emo === "none" ? 1.18 : 1, .12);
  S.glitch = lerp(S.glitch, 0, .07);
  S.blush = lerp(S.blush, emo === "happy" || emo === "love" ? 1 : hovering ? .7 : .28, .08);
  S.smile = lerp(S.smile, hovering ? .85 : .4, .1);

  // пружинка головы и антенна
  S.bv += -S.b * .22; S.bv *= .8; S.b += S.bv;
  tv.scale.set(1 - S.b*.6, 1 + S.b, 1 - S.b*.6);
  const dY = head.rotation.y - antSpring.prevY, dX = head.rotation.x - antSpring.prevX;
  antSpring.prevY = head.rotation.y; antSpring.prevX = head.rotation.x;
  antSpring.v += -antSpring.a * .09 + dY * 1.6; antSpring.v *= .9; antSpring.a += antSpring.v;
  antSpring.w += -antSpring.b * .09 - dX * 1.6; antSpring.w *= .9; antSpring.b += antSpring.w;
  ant.rotation.z = -.18 + antSpring.a; ant.rotation.x = antSpring.b;
  if (emo === "love") ant.rotation.z += Math.sin(t*.012) * .12;      // радостно машет антенной

  // руки: висят свободно, а когда робот здоровается — правая машет
  const waving = t < S.helloUntil || emo === "love";
  wave.k = lerp(wave.k, waving ? 1 : 0, .07);
  for (const a of arms){
    const sway = Math.sin(t*.0011 + a.side) * .025;
    if (a.side > 0){
      a.arm.rotation.z = lerp(.3 + sway, 2.6, wave.k);
      a.elbow.rotation.z = lerp(-.15, .35 + Math.sin(t*.013) * .45, wave.k);
    } else {
      a.arm.rotation.z = -.3 - sway;
      a.elbow.rotation.z = .15;
    }
  }

  // свечение
  const bright = S.power * (hovering ? 1.3 : 1) * (.94 + Math.sin(t*.031)*.03 + (Math.random()<.02 ? -.15 : 0));
  halo.material.opacity = .22 * bright;
  glow.intensity = 9 * bright;
  bulbGlow.material.opacity = .55 * bright * (.85 + Math.sin(t*.004)*.15);
  heartCore.material.opacity = S.power * (.35 + Math.pow(Math.max(0, Math.sin(t*.0035)), 8) * .65);

  // положение в мире
  robot.scale.setScalar(pose.s);
  robot.position.x = pose.nx * view.halfW;
  robot.position.y = .1 + pose.ny * view.halfH - 1.12 * pose.s - state.rise + Math.sin(t*.0009)*.02;
  robot.rotation.y = pose.ry;
  robot.rotation.z = pose.rz;

  // робот за экраном (лента технологий) — не тратим ресурсы на отрисовку
  const hidden = pose.ny < -1.9 && tgt.ny < -1.9;
  if (renderer && !hidden){
    drawScreen(t);
    renderer.render(scene, camera);
    if (!glReady){ glReady = true; document.documentElement.classList.add("gl"); }
  }

  dot.style.transform = `translate(${ptr.cx}px,${ptr.cy}px)`;
  ringPos.x = lerp(ringPos.x, ptr.cx, .18); ringPos.y = lerp(ringPos.y, ptr.cy, .18);
  ring.style.transform = `translate(${ringPos.x}px,${ringPos.y}px)`;

  // живой счётчик в чеке
  inv.shown = lerp(inv.shown, inv.sum, .14); if (Math.abs(inv.shown - inv.sum) < 1) inv.shown = inv.sum;
  rTotal.textContent = fmt(inv.shown) + " ₸";
}

/* ═════════════ СКРОЛЛ ═════════════ */
gsap.registerPlugin(ScrollTrigger);
let lenis = null;
if (!reduced){
  lenis = new Lenis({ lerp:.085, smoothWheel:true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(time => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}
gsap.ticker.add(tick);

const nav = $("#nav"), prog = $("#progress");
addEventListener("scroll", () => {
  const max = document.documentElement.scrollHeight - innerHeight;
  prog.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  nav.classList.toggle("solid", scrollY > innerHeight * .6);
}, { passive:true });

function goTo(sel){
  const el = $(sel); if (!el) return;
  if (lenis) lenis.scrollTo(sel === "#top" ? 0 : el, { duration:1.8 });
  else el.scrollIntoView({ behavior:"smooth" });
}
document.querySelectorAll("[data-to]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); closeMenu(); goTo(a.dataset.to); }));

// меню
const menu = $("#menu");
function openMenu(){
  menu.style.visibility = "visible"; menu.setAttribute("aria-hidden","false");
  gsap.to(menu, { clipPath:"inset(0 0 0% 0)", duration:.9, ease:"expo.inOut" });
  gsap.fromTo("#menu li a", { yPercent:110 }, { yPercent:0, duration:1, stagger:.05, ease:"expo.out", delay:.35 });
  lenis && lenis.stop();
}
document.addEventListener("bb:closemenu", () => closeMenu());
function closeMenu(){
  if (menu.style.visibility !== "visible") return;
  gsap.to(menu, { clipPath:"inset(0 0 100% 0)", duration:.8, ease:"expo.inOut", onComplete(){ menu.style.visibility = "hidden"; menu.setAttribute("aria-hidden","true"); } });
  lenis && lenis.start();
}
$("#menuOpen").addEventListener("click", openMenu);
$("#menuClose").addEventListener("click", closeMenu);
addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });

// бегущая строка
{ const items = ["Lite","Standard","Premium","Invoice","Balance","Payment","Java 21","CSV","Beeline"];
  const html = items.map((s,i)=>`<span${i%3===2?' class="y"':''}>${s}</span><span>✦</span>`).join("");
  $("#mq").innerHTML = html + html; }

// появление блоков
gsap.utils.toArray("[data-r]").forEach(el => {
  gsap.fromTo(el, { y:50, opacity:0 }, { y:0, opacity:1, duration:1.2, ease:"expo.out",
    scrollTrigger:{ trigger:el, start:"top 90%", once:true } });
});

// 01: слова проявляются, проблемы зачёркиваются
{ const el = $("#statement");
  el.innerHTML = el.textContent.split(" ").map(w => w.startsWith("*") ? `<span class="w y">${w.slice(1)}</span>` : `<span class="w">${w}</span>`).join(" ");
  gsap.to(el.querySelectorAll(".w"), { opacity:1, stagger:.08, ease:"none",
    scrollTrigger:{ trigger:el, start:"top 78%", end:"bottom 50%", scrub:true } }); }
document.querySelectorAll("#probs li:not(.sol)").forEach((li, i) => {
  ScrollTrigger.create({ trigger:li, start:"top 72%", onEnter:() => setTimeout(() => li.classList.add("done"), i*120), onLeaveBack:() => li.classList.remove("done") });
});

// 02: карточки тарифов — наведение мышью или тап на телефоне
let tapTimer = 0;
function tapSelect(list, el, set){
  clearTimeout(tapTimer);
  const on = !el.classList.contains("tap");
  list.forEach(x => x.classList.remove("tap"));
  if (on){ el.classList.add("tap"); set(el); tapTimer = setTimeout(() => { el.classList.remove("tap"); set(null); }, 3500); }
  else set(null);
}
{ const cards = [...document.querySelectorAll(".card")];
  cards.forEach(c => {
    c.addEventListener("pointerenter", e => { if (e.pointerType === "mouse"){ hoverTariff = c.dataset.tariff; S.bv -= .04; } });
    c.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") hoverTariff = null; });
    c.addEventListener("pointermove", e => { const b = c.getBoundingClientRect(); c.style.setProperty("--mx", (e.clientX-b.left)+"px"); c.style.setProperty("--my", (e.clientY-b.top)+"px"); });
    c.addEventListener("click", () => tapSelect(cards, c, x => { hoverTariff = x ? x.dataset.tariff : null; if (x) S.bv -= .04; }));
  }); }

// 03: чек — строки появляются при скролле (на компьютере секция закрепляется)
const rTotal = $("#rTotal");
{ const lines = [...document.querySelectorAll("#receipt .ln")];
  const amounts = [5000, 500, 500, 1000], th = [.1, .25, .4, .55];
  const totRow = $("#rTotalRow"), bal = $("#rBal"), stamp = $("#stamp"), bar = $("#invBar");
  const update = p => {
    let sum = 0;
    lines.forEach((ln, i) => { const on = p >= th[i]; ln.classList.toggle("on", on); if (on) sum += amounts[i]; });
    inv.sum = sum;
    totRow.classList.toggle("on", p >= .66);
    bal.classList.toggle("on", p >= .76);
    inv.paid = p >= .86; stamp.classList.toggle("on", inv.paid);
    bar.style.transform = `scaleX(${p})`;
  };
  update(0);
  ScrollTrigger.matchMedia({
    "(min-width: 901px) and (min-height: 600px)": () => {
      ScrollTrigger.create({ trigger:"#invoice", start:"top top", end:() => "+=" + innerHeight * 2.2, pin:true, scrub:true, onUpdate:s => update(s.progress) });
    },
    "(max-width: 900px), (max-height: 599px)": () => {
      // на телефоне без закрепления — чтобы чек точно влез на маленький экран
      ScrollTrigger.create({ trigger:"#receipt", start:"top 85%", end:"bottom 45%", scrub:true, onUpdate:s => update(s.progress) });
    },
  });
}

// 04: живое демо
{ const START = { name:"Аяжан", phone:"87001234567", tariff:"Premium", gb:25, min:550, extra:true, bal:10000 };
  const d = { ...START, paid:false };
  const subs = new Map([[START.phone, START.name]]);            // subscribers.csv
  const invoices = [];                                           // invoices.csv
  const el = id => document.getElementById(id);
  const C = 2 * Math.PI * 52;
  document.querySelectorAll(".ring .fg").forEach(c => { c.style.strokeDasharray = C; c.style.strokeDashoffset = C; });
  const setRange = r => r.style.setProperty("--p", ((r.value - r.min) / (r.max - r.min) * 100) + "%");
  const setRing = (id, used, lim, unit) => {
    const r = el(id);
    r.querySelector(".fg").style.strokeDashoffset = C * (1 - Math.min(1, used / lim));
    r.classList.toggle("over", used > lim);
    r.querySelector("b").textContent = used;
    r.querySelector("small").textContent = `/ ${lim} ${unit}`;
  };
  const say = (txt, ok) => { const m = el("dMsg"); m.textContent = txt; m.className = "msg " + (ok ? "ok" : "err"); };
  const react = emo => {
    flashEmo = emo; flashUntil = performance.now() + 2200;
    if (emo === "error"){ S.glitch = .9; S.bv -= .06; } else { S.bv -= .09; antSpring.v += .25; }
  };
  const validPhone = p => /^[78]\d{10}$/.test(p);

  function calc(){
    const tf = TARIFFS[d.tariff];
    const xg = Math.max(0, d.gb - tf.gb), xm = Math.max(0, d.min - tf.min);
    return { tf, xg, xm, rows:[
      [`Тариф «${d.tariff}»`, tf.price],
      [`Интернет: ${xg} GB × 100 ₸`, xg * 100],
      [`Минут: ${xm} × 10 ₸`, xm * 10],
      ["Extra Internet", d.extra ? 1000 : 0],
    ]};
  }
  function render(){
    const c = calc(), total = c.rows.reduce((a, r) => a + r[1], 0);
    el("dTitle").textContent = (d.name.trim() || "Абонент") + " — шот";
    el("dGbV").textContent = d.gb + " GB"; el("dMinV").textContent = d.min + " мин"; el("dBalV").textContent = fmt(d.bal) + " ₸";
    setRing("rGb", d.gb, c.tf.gb, "GB"); setRing("rMin", d.min, c.tf.min, "мин");
    el("dBill").innerHTML = c.rows.map(r => `<div class="${r[1] ? "" : "z"}"><span>${r[0]}</span><b>${fmt(r[1])} ₸</b></div>`).join("");
    el("dTotal").textContent = fmt(total) + " ₸";
    el("dBalNow").textContent = fmt(d.bal) + " ₸";
    el("dSubs").textContent = `subscribers.csv · ${subs.size} жазба`;
    const st = el("dStatus"); st.textContent = d.paid ? "Төленді" : "Төленбеген"; st.classList.toggle("ok", d.paid);
    demoEmo = d.paid ? "happy" : (c.xg > 0 || c.xm > 0 ? "surprised" : "none");
    ["dGb","dMin","dBal"].forEach(id => setRange(el(id)));
    return total;
  }
  function addInvoice(total, status){
    const now = new Date(), pad = n => String(n).padStart(2, "0");
    invoices.unshift({ id:"INV-" + String(invoices.length + 1).padStart(4, "0"), date:`${pad(now.getDate())}.${pad(now.getMonth()+1)}.${now.getFullYear()}`, phone:d.phone, total, status });
    el("dHist").innerHTML = invoices.map((r, i) =>
      `<tr class="${i === 0 ? "new" : ""}"><td>${r.id}</td><td>${r.date}</td><td>${r.phone}</td><td>${fmt(r.total)} ₸</td><td class="${r.status === "PAID" ? "ok" : "no"}">${r.status}</td></tr>`).join("");
  }
  const dirty = () => { d.paid = false; el("dMsg").textContent = ""; el("dMsg").className = "msg"; render(); };

  el("dName").addEventListener("input", e => { d.name = e.target.value; render(); });
  el("dPhone").addEventListener("input", e => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 11); d.phone = e.target.value; dirty(); });
  el("dTariff").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
    d.tariff = b.dataset.t; el("dTariff").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); dirty(); });
  el("dGb").addEventListener("input", e => { d.gb = Math.max(0, +e.target.value); dirty(); });
  el("dMin").addEventListener("input", e => { d.min = Math.max(0, +e.target.value); dirty(); });
  el("dBal").addEventListener("input", e => { d.bal = +e.target.value; dirty(); });
  el("dExtra").addEventListener("click", () => { d.extra = !d.extra; el("dExtra").classList.toggle("on", d.extra); dirty(); });

  // тіркеу: повторный номер → ошибка (как в BillingService)
  el("dReg").addEventListener("click", () => {
    if (!d.name.trim()) return (say("Абоненттің атын жазыңыз", false), react("error"));
    if (!validPhone(d.phone)) return (say("Нөмір 11 саннан тұруы керек: 87001234567", false), react("error"));
    if (subs.has(d.phone)) return (say(`Бұл нөмір бұрын тіркелген (${subs.get(d.phone)}) — қайта тіркеуге болмайды`, false), react("error"));
    subs.set(d.phone, d.name.trim());
    say(`${d.name.trim()} тіркелді! subscribers.csv файлына жазылды.`, true); react("happy"); render();
  });

  // төлеу: табылмаған абонент және жетпейтін қаражат → ошибки
  el("dPay").addEventListener("click", () => {
    if (d.paid) return;
    const total = render();
    if (!validPhone(d.phone)) return (say("Нөмір 11 саннан тұруы керек: 87001234567", false), react("error"));
    if (!subs.has(d.phone)) return (say("Абонент табылмады — алдымен «Тіркеу» басыңыз", false), react("error"));
    if (d.bal < total){
      addInvoice(total, "UNPAID");
      say(`Қаражат жетпейді: тағы ${fmt(total - d.bal)} ₸ керек — InsufficientFundsException`, false); react("error");
      return;
    }
    d.bal -= total; d.paid = true;
    el("dBal").value = d.bal;
    addInvoice(total, "PAID");
    say(`Төлем өтті! Жаңа баланс: ${fmt(d.bal)} ₸. Шот invoices.csv файлына жазылды.`, true); react("happy");
    render();
  });
  el("dReset").addEventListener("click", () => {
    Object.assign(d, START, { paid:false });
    el("dName").value = d.name; el("dPhone").value = d.phone; el("dGb").value = d.gb; el("dMin").value = d.min; el("dBal").value = d.bal;
    el("dExtra").classList.add("on");
    el("dTariff").querySelectorAll("button").forEach(x => x.classList.toggle("on", x.dataset.t === "Premium"));
    dirty();
  });
  render();
}

// 06: карточки ошибок — наведение или тап
{ const errs = [...document.querySelectorAll(".err")];
  errs.forEach(c => {
    c.addEventListener("pointerenter", e => { if (e.pointerType === "mouse"){ hoverErr = c.dataset.err; S.glitch = .8; S.bv -= .05; } });
    c.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") hoverErr = null; });
    c.addEventListener("click", () => tapSelect(errs, c, x => { hoverErr = x ? x.dataset.err : null; if (x){ S.glitch = .8; S.bv -= .05; } }));
  }); }

// 07: горизонтальная лента
{ const track = $("#htrack");
  const dist = () => Math.max(0, track.scrollWidth - innerWidth);
  gsap.to(track, { x:() => -dist(), ease:"none",
    scrollTrigger:{ trigger:"#tech", start:"top top", end:() => "+=" + dist(), pin:true, scrub:1, invalidateOnRefresh:true } });
}

// финал: «РАХМЕТ» выезжает, когда секция видна
gsap.to("#thanks .line>span", { y:0, duration:1.4, ease:"expo.out", scrollTrigger:{ trigger:"#final", start:"top 60%" } });

/* ═════════════ ИНТРО → ВКЛЮЧЕНИЕ ═════════════ */
const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
const quick = quickState();               // тіл ауыстырылды → интросыз, сол орынға
fontsReady.then(() => {
  clearTimeout(window.__failsafe);      // скрипт жив — аварийный режим не нужен
  if (quick){
    gsap.set("#loader .intro-title, #loader .skip", { opacity:0 });
    start(() => { if (quick.y) (lenis ? lenis.scrollTo(quick.y, { immediate:true, force:true }) : scrollTo(0, quick.y)); });
  } else runIntro({ reduced, onReveal: start });
});

function start(done){
  clearTimeout(window.__failsafe);
  document.documentElement.classList.remove("failsafe");
  document.documentElement.classList.add("cur");
  fitMega(); ScrollTrigger.refresh();
  drawPanel(); panelTex.needsUpdate = true;   // надпись B-01 — уже правильным шрифтом
  const tl = gsap.timeline({ onComplete(){ document.body.classList.remove("loading"); lenis && lenis.start(); } });
  tl.to("#loader", { opacity:0, duration:1, ease:"power2.inOut" })
    .call(() => done && done())
    .set("#loader", { display:"none" })
    .to(state, { rise:0, duration:1.6, ease:"expo.out" }, "-=.8")
    .to(S, { power:1, duration:1.4, ease:"power2.out" }, "-=.7")
    .call(() => { S.helloUntil = performance.now() + 4200; antSpring.v += .3; })   // «Сәлем, Аяжан!»
    .to("#title .line>span", { y:0, duration:1.2, ease:"expo.out" }, "-=1.3")
    .to(".reveal", { opacity:1, y:0, duration:1, stagger:.08, ease:"power3.out" }, "-=.9");
}

/* ═════════════ ЛИЧНЫЙ КАБИНЕТ ═════════════
   Робот в кабинете: стоит справа, на экране — баланс, реагирует на действия. */
let paidUntil = 0, paidSum = 0;
const _v = new THREE.Vector3();
const robotApi = {
  /** Төлем сәтті: экранда сома + «ТӨЛЕНДІ ✓», робот қуанады. */
  paid(amount){
    paidSum = amount; paidUntil = performance.now() + 3200;
    flashEmo = "love"; flashUntil = paidUntil; antSpring.v += .5; S.bv -= .15;
  },
  /** Робот экранының экрандағы нүктесі (тиындар ұшатын жер). */
  screenPoint(){
    if (!renderer) return null;
    screen.getWorldPosition(_v).project(camera);
    const r = renderer.domElement.getBoundingClientRect();
    if (_v.z > 1 || !r.width) return null;
    return { x: r.left + (_v.x + 1) / 2 * r.width, y: r.top + (1 - _v.y) / 2 * r.height };
  },
  setCab(open, bal){ cabOpen = open; if (bal != null) cabBalance = bal; },
  hello(name){
    S.helloName = String(name || "").toLocaleUpperCase("kk-KZ").slice(0, 16) || "ДОС";
    S.helloUntil = performance.now() + 3600; antSpring.v += .3;
  },
  react(emo){
    flashEmo = emo; flashUntil = performance.now() + 2200;
    if (emo === "error"){ S.glitch = .8; S.bv -= .08; } else { S.bv -= .12; antSpring.v += .3; }
  },
  balance(n){ cabBalance = n; },
};
initCabinet({ robot: robotApi, lenis })
  .then(c => { if (quick && quick.cab && c) setTimeout(() => c.open(), 400); })
  .catch(err => console.error("Кабинет іске қосылмады", err));

/* ═════════════ ТІЛ: ҚАЗ / RU ═════════════ */
document.querySelectorAll("[data-lang]").forEach(b => {
  b.textContent = lang === "kk" ? "RU" : "ҚАЗ";
  b.addEventListener("click", switchLang);
});
