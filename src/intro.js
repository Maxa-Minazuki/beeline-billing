/* ═════════════ ИНТРО (3D) ═════════════
   Два глянцевых шара — жёлтый слева, чёрный справа — сходятся в центре.
   Удар → замедление времени, вспышка света, кольцо волны; шары раскалываются
   на гранёные осколки, которые медленно расплываются в глубине.
   Из темноты поднимается имя AYAZHAN, затем камера пролетает сквозь осколки
   и открывается сайт. */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import gsap from "gsap";

const rnd = (a, b) => a + Math.random() * (b - a);

function glowTexture(){
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(.18, "rgba(255,240,190,.75)");
  gr.addColorStop(.45, "rgba(255,212,0,.22)"); gr.addColorStop(1, "rgba(255,212,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function runIntro({ reduced, onReveal }){
  const root = document.getElementById("loader");
  const cv = root.querySelector("#introCv");
  const mob = innerWidth < 700;

  /* ── 3D-сцена ── */
  let renderer = null;
  if (!reduced){
    try {
      renderer = new THREE.WebGLRenderer({ canvas:cv, antialias:true, powerPreference:"high-performance" });
    } catch (e) { renderer = null; }
  }
  const I = { app:0, ts:1, hit:false, exit:0, light:0, glow:0, ring:0, shake:0, alive:true };
  let scene, camera, balls = [], shards = [], meshY, meshB, dust, dustV, glowSpr, ring, flashLight, R = 1, halfW = 3;
  const dummy = new THREE.Object3D(), tmpQ = new THREE.Quaternion();
  const ptr = { x:0, y:0, sx:0, sy:0 };

  if (renderer){
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mob ? 1.3 : 1.6));
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050505);
    scene.fog = new THREE.Fog(0x050505, 9, 24);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
    scene.environmentIntensity = .55;

    camera = new THREE.PerspectiveCamera(32, 1, .1, 60);
    camera.position.set(0, 0, 13);

    const key = new THREE.DirectionalLight(0xfff2d6, 2.2); key.position.set(-4, 6, 6); scene.add(key);
    const rim = new THREE.DirectionalLight(0xffd76a, 2.6); rim.position.set(5, 2, -6); scene.add(rim);
    flashLight = new THREE.PointLight(0xffc93c, 0, 18, 1.6); flashLight.position.set(0, 0, 1.2); scene.add(flashLight);

    // шары
    const sphereGeo = new THREE.SphereGeometry(1, 64, 48);
    const matY = new THREE.MeshPhysicalMaterial({ color:0xffd400, metalness:.15, roughness:.18, clearcoat:1, clearcoatRoughness:.08 });
    const matB = new THREE.MeshPhysicalMaterial({ color:0x0c0c0e, metalness:.75, roughness:.14, clearcoat:1, clearcoatRoughness:.06 });
    for (const [mat, side] of [[matY, -1], [matB, 1]]){
      const m = new THREE.Mesh(sphereGeo, mat); m.userData.side = side; scene.add(m); balls.push(m);
    }
    // мягкое свечение вокруг жёлтого шара
    const gtex = glowTexture();
    const ballGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map:gtex, color:0xffc400, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false, opacity:.35 }));
    ballGlow.scale.setScalar(4.2); balls[0].add(ballGlow);

    // осколки: две «пачки» инстансов, гранёные (flatShading → искрят на поворотах)
    const N = mob ? 120 : 230;
    const shardGeo = new THREE.IcosahedronGeometry(1, 0);
    meshY = new THREE.InstancedMesh(shardGeo, new THREE.MeshPhysicalMaterial({ color:0xffcc00, emissive:0x4a3300, metalness:.1, roughness:.22, clearcoat:1, clearcoatRoughness:.1, flatShading:true }), N/2);
    meshB = new THREE.InstancedMesh(shardGeo, new THREE.MeshPhysicalMaterial({ color:0x121214, metalness:.85, roughness:.12, clearcoat:1, flatShading:true }), N/2);
    meshY.visible = meshB.visible = false;
    scene.add(meshY, meshB);
    for (let i = 0; i < N; i++){
      const yellow = i < N/2;
      shards.push({ yellow, idx: yellow ? i : i - N/2,
        p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion().random(),
        ax: new THREE.Vector3(rnd(-1,1), rnd(-1,1), rnd(-1,1)).normalize(), w: rnd(.6, 3.2),
        s: new THREE.Vector3(rnd(.05,.2), rnd(.04,.16), rnd(.02,.07)), drift: rnd(0, 6.3) });
    }

    // золотая пыль
    const DN = mob ? 160 : 320;
    const dg = new THREE.BufferGeometry(); const dp = new Float32Array(DN * 3); dustV = [];
    for (let i = 0; i < DN; i++){ dustV.push(new THREE.Vector3(rnd(-1,1), rnd(-1,1), rnd(-1,1)).normalize().multiplyScalar(rnd(2, 16))); }
    dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
    dust = new THREE.Points(dg, new THREE.PointsMaterial({ map:gtex, color:0xffd86a, size:.11, transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending }));
    scene.add(dust);

    // вспышка и кольцо удара
    glowSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map:gtex, color:0xffe08a, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false, opacity:0 }));
    scene.add(glowSpr);
    ring = new THREE.Mesh(new THREE.RingGeometry(.97, 1, 128), new THREE.MeshBasicMaterial({ color:0xffd400, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }));
    scene.add(ring);
  }

  function size(){
    if (!renderer) return;
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 13;
    halfW = halfH * camera.aspect;
    R = Math.min(1.05, halfW * .36);                       // на узком экране шары меньше
    balls.forEach(b => b.scale.setScalar(R));
  }
  size(); addEventListener("resize", size);
  const onMove = e => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; };
  addEventListener("pointermove", onMove);

  function shatter(){
    if (!renderer || I.hit) return;
    I.hit = true;
    balls.forEach(b => b.visible = false);
    meshY.visible = meshB.visible = true;
    for (const s of shards){
      const side = s.yellow ? -1 : 1;
      // осколок рождается внутри своего шара
      const d = new THREE.Vector3(rnd(-1,1), rnd(-1,1), rnd(-1,1)).normalize().multiplyScalar(Math.cbrt(Math.random()) * R);
      s.p.set(side * R * .55 + d.x * .8, d.y, d.z);
      // разлёт: от точки удара, вбок по своей стороне, и в глубину/на зрителя
      const dir = new THREE.Vector3(s.p.x * .9 + side * rnd(.2, 1), s.p.y * 1.3 + rnd(-.5, .5), d.z * 1.4 + rnd(-.8, 1.1)).normalize();
      s.v.copy(dir).multiplyScalar(rnd(3, 12) * (mob ? .75 : 1));
      if (mob){ s.v.x *= .45; s.v.y *= 1.35; }          // узкий экран: разлёт больше вверх-вниз, чтобы осколки остались в кадре
      s.s.multiplyScalar(R * (mob ? 1.15 : 1));
    }
  }

  /* ── кадр ── */
  let last = performance.now(), simT = 0;
  function frame(now){
    if (!I.alive) return;
    requestAnimationFrame(frame);
    if (!renderer) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const dts = dt * I.ts; simT += dts;

    // шары сходятся
    if (!I.hit){
      const start = halfW + R * 3;
      const x = R + (start - R) * (1 - I.app);
      balls.forEach(b => {
        const s = b.userData.side;
        b.position.set(s * x, Math.sin(I.app * Math.PI) * .18 * -s, 0);
        b.rotation.y += dt * 1.4 * s; b.rotation.x += dt * .6;
      });
    }

    // осколки
    if (I.hit){
      const drag = Math.exp(-2.1 * dts);
      for (const s of shards){
        s.v.multiplyScalar(drag);
        s.p.addScaledVector(s.v, dts);
        // невесомость: медленный дрейф
        s.p.x += Math.cos(simT * .5 + s.drift) * .05 * dt;
        s.p.y += Math.sin(simT * .6 + s.drift) * .05 * dt;
        s.q.multiply(tmpQ.setFromAxisAngle(s.ax, s.w * dts + .25 * dt));
        dummy.position.copy(s.p); dummy.quaternion.copy(s.q); dummy.scale.copy(s.s); dummy.updateMatrix();
        (s.yellow ? meshY : meshB).setMatrixAt(s.idx, dummy.matrix);
      }
      meshY.instanceMatrix.needsUpdate = meshB.instanceMatrix.needsUpdate = true;

      const arr = dust.geometry.attributes.position.array, k = 1 - Math.exp(-simT * 1.6);
      for (let i = 0; i < dustV.length; i++){
        const v = dustV[i];
        arr[i*3]   = v.x * k + Math.cos(simT * .4 + i) * .15;
        arr[i*3+1] = v.y * k + Math.sin(simT * .5 + i * 1.7) * .15;
        arr[i*3+2] = v.z * k * .6;
      }
      dust.geometry.attributes.position.needsUpdate = true;
    }

    flashLight.intensity = I.light;
    glowSpr.material.opacity = I.glow; glowSpr.scale.setScalar(1.5 + I.ring * 9);
    ring.material.opacity = I.ring > 0 ? (1 - I.ring) * .85 : 0; ring.scale.setScalar(.2 + I.ring * halfW * 2.4);
    dust.material.opacity = I.hit ? .8 * (1 - I.exit) : 0;

    // камера: плавный наезд, лёгкий параллакс от курсора, дрожь в момент удара, пролёт сквозь осколки на выходе
    ptr.sx += (ptr.x - ptr.sx) * .04; ptr.sy += (ptr.y - ptr.sy) * .04;
    const z = 13 - I.app * 1.2 - (I.hit ? Math.min(1, simT * .25) * .7 : 0) - I.exit * 12.5;
    camera.position.set(ptr.sx * .6 + (Math.random() - .5) * I.shake * .12, -ptr.sy * .4 + (Math.random() - .5) * I.shake * .12, z);
    camera.lookAt(0, 0, z - 13);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  /* ── таймлайн ── */
  const chars = [...root.querySelectorAll(".it-name .ch > span")];
  const tl = gsap.timeline();
  window.__intro = { tl, I };          // для отладки/тестов
  tl.addLabel("go", .3);
  if (renderer){
    tl.to(I, { app:1, duration:1.35, ease:"power2.in" }, "go")
      .call(shatter)
      .set(I, { ts:.07, light:90, glow:1, shake:1 })
      .to(I, { ts:1, duration:2.2, ease:"power2.in" })                            // замедление → обычное время
      .to(I, { light:7, duration:2.4, ease:"power3.out" }, "<")
      .to(I, { glow:.18, duration:1.6, ease:"power2.out" }, "<")
      .to(I, { ring:1, duration:2.4, ease:"power3.out" }, "<")
      .to(I, { shake:0, duration:.5, ease:"power2.out" }, "<")
      .addLabel("title", "<+=.35");
  } else tl.addLabel("title", .2);

  tl.fromTo(".it-kick", { opacity:0, letterSpacing:"1.1em" }, { opacity:1, letterSpacing:".42em", duration:1.8, ease:"expo.out" }, "title")
    .fromTo(chars, { y:0, yPercent:115, rotate:8, visibility:"visible" }, { y:0, yPercent:0, rotate:0, duration:1.5, ease:"expo.out", stagger:.055 }, "title+=.15")
    .fromTo(".it-name", { scale:.94 }, { scale:1, duration:3.2, ease:"power2.out" }, "title+=.15")
    .fromTo(".it-dot", { scale:0 }, { scale:1, duration:1.1, ease:"elastic.out(1,.5)" }, "title+=.85")
    .fromTo(".it-line", { scaleX:0 }, { scaleX:1, duration:1.4, ease:"expo.inOut" }, "title+=.7")
    .fromTo(".it-sub", { opacity:0, y:12 }, { opacity:1, y:0, duration:1.2, ease:"expo.out" }, "title+=1.05")
    .fromTo(".it-shine", { backgroundPosition:"130% 0" }, { backgroundPosition:"-30% 0", duration:1.5, ease:"power2.inOut" }, "title+=1.3")
    .addLabel("exit", "title+=3.1")
    .to(chars, { y:0, yPercent:-115, duration:.8, ease:"power3.in", stagger:.03 }, "exit")
    .to(".it-kick, .it-sub, .it-line, .it-dot, .it-shine, .skip", { opacity:0, duration:.5, ease:"power2.in" }, "exit")
    .to(I, { exit:1, duration:1.5, ease:"power3.in" }, "exit+=.1")
    .call(() => onReveal(finish), null, "exit+=1.05");

  function finish(){
    I.alive = false;
    removeEventListener("resize", size); removeEventListener("pointermove", onMove);
    if (renderer){ renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss(); }
  }

  // пропустить интро: тап/клик/клавиша → сразу к выходу
  let skipped = false;
  const skip = () => {
    if (skipped || tl.time() >= tl.labels.exit) return;
    skipped = true;
    if (renderer && !I.hit) shatter();
    gsap.set(I, { ts:1, light:7, glow:.18, ring:1, shake:0 });
    tl.seek("exit");
  };
  root.addEventListener("pointerdown", skip);
  addEventListener("keydown", skip, { once:true });
}
