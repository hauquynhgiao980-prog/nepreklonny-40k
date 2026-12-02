// Живые эффекты поста охраны. Карта — неподвижная картинка 5155×4314; всё, что на ней движется, рисует видеокарта прямо на сцене:
// огоньки свечей, лампы в решётках, барахлящая лампа над агрегатом, строка развёртки на когитаторах, стазис-поле над оружейным
// шкафом и струя пламени из неисправного агрегата в хранилище. Якоря света — источники сцены по ролям из разметки.
// Слой живёт в canvas.primary под жетонами. Перемычки дверей — тайлы над жетонами: рядом с героем они тают.
import * as S from "./state.mjs";
import * as Post from "./post.mjs";

const MOD = S.MOD, TAU = Math.PI * 2, JET = Post.JET, FIELD = Post.FIELD;
// экраны когитаторов: середина и размер стекла на карте (сняты по цвету)
const SCREENS = [[562, 738, 64, 181], [473, 971, 45, 96], [461, 1199, 67, 185], [2750, 888, 67, 112], [2746, 1061, 35, 108], [2751, 1232, 66, 110], [1555, 3433, 141, 83]];
const BARS = [[3804, 1815, 128, 21], [3804, 2855, 128, 21]];          // зелёные полосы на пультах коридора
// лампа над агрегатом барахлит: гаснет и вспыхивает серией раз в 14 с
const BLINK = [{ x: 1564, y: 3262, w: 290, h: 46, hw: 900, hh: 560, hy: 190, t0: 3.1, loop: 14, pat: [0.4, 1, 0.3, 0.55, 0.2, 1, 0.5, 0.25, 1] }];
const BLINK_STEP = 0.06, NEAR = 230;                                   // перемычка тает, когда герой ближе этого к её краю

let fx = null;
const role = d => d.flags?.[MOD]?.role ?? "";
const list = c => c?.contents ?? [...(c ?? [])];
const rnd = (a, b) => a + Math.random() * (b - a);
const wob = () => { const p = [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)], f = [rnd(5.5, 8), rnd(11, 15), rnd(2, 3.4)];
  return t => 0.5 + 0.27 * Math.sin(t * f[0] + p[0]) + 0.14 * Math.sin(t * f[1] + p[1]) + 0.09 * Math.sin(t * f[2] + p[2]); };

// ---------------------------------------------------------------- текстуры
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  return PIXI.Texture.from(c);
}
function textures() {
  const glow = canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.55)"); r.addColorStop(0.6, "rgba(255,255,255,.14)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  // язык пламени и клуб дыма: несколько мягких комков со случайным сдвигом, три разных рисунка
  const puff = () => canvasTex(128, 128, (g, w) => {
    for (let i = 0; i < 7; i++) {
      const cx = w / 2 + rnd(-22, 22), cy = w / 2 + rnd(-22, 22), rr = rnd(20, 38), r = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
      r.addColorStop(0, "rgba(255,255,255,.55)"); r.addColorStop(0.55, "rgba(255,255,255,.2)"); r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    }
  });
  const line = canvasTex(8, 16, (g, w, h) => {
    const r = g.createLinearGradient(0, 0, 0, h);
    r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.5, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  const bar = canvasTex(256, 32, (g, w, h) => { g.filter = "blur(4px)"; g.fillStyle = "#fff"; g.fillRect(10, 9, w - 20, h - 18); });
  // соты поля: тонкая шестиугольная сетка, плитка повторяется без шва
  const hex = canvasTex(96, 166, (g, w, h) => {
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 1.6;
    const R = 32, dx = R * 1.5, dy = R * Math.sqrt(3);
    for (let i = -1; i < 4; i++) for (let j = -1; j < 5; j++) {
      const cx = i * dx, cy = j * dy + (i & 1 ? dy / 2 : 0); g.beginPath();
      for (let k = 0; k < 6; k++) { const a = TAU * k / 6, x = cx + R * Math.cos(a), y = cy + R * Math.sin(a); k ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.closePath(); g.stroke();
    }
  });
  // мягкая плита поля: ярче к краям, как стекло, на которое смотрят сверху
  const dome = canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, w * 0.1, w / 2, w / 2, w * 0.72);
    r.addColorStop(0, "rgba(255,255,255,.25)"); r.addColorStop(0.7, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,1)");
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  return { glow, puff0: puff(), puff1: puff(), puff2: puff(), line, bar, hex, dome };
}
function sprite(tex, x, y, w, h, tint, add = true) {
  const s = new PIXI.Sprite(tex); s.anchor.set(0.5); s.position.set(x, y); s.width = w; s.height = h; s.tint = tint;
  if (add) s.blendMode = PIXI.BLEND_MODES.ADD;
  return s;
}
const lerpC = (a, b, k) => { const ar = a >> 16, ag = (a >> 8) & 255, ab = a & 255, br = b >> 16, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * k) << 16) | (Math.round(ag + (bg - ag) * k) << 8) | Math.round(ab + (bb - ab) * k); };
// цвет языка пламени по возрасту: белое ядро → жёлтое → рыжее → тёмно-красное
const FIRE = [[0, 0xfff3c4], [0.22, 0xffc04a], [0.55, 0xff6a1a], [1, 0x7a1608]];
function fireColor(k) { for (let i = 1; i < FIRE.length; i++) if (k <= FIRE[i][0]) { const [k0, c0] = FIRE[i - 1], [k1, c1] = FIRE[i]; return lerpC(c0, c1, (k - k0) / (k1 - k0)); } return FIRE[FIRE.length - 1][1]; }

// ---------------------------------------------------------------- звук залпа (синтез, файлов нет)
let AC = null;
function audio() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch { AC = null; } return AC; }
/** Насколько залп слышен: по расстоянию от выбранных жетонов, а без них — от середины экрана. В хранилище в полную силу,
    у его двери в коридоре вчетверть, в кабинете и допросной тишина. */
function hearing(jx, jy) {
  const pts = (canvas.tokens?.controlled ?? []).map(k => k.center).filter(Boolean);
  if (!pts.length && canvas.stage?.pivot) pts.push({ x: canvas.stage.pivot.x, y: canvas.stage.pivot.y });
  if (!pts.length) return 1;
  const d = Math.min(...pts.map(p => Math.hypot(p.x - (jx + 500), p.y - jy)));
  return Math.max(0, 1 - d / 3000) ** 1.5;
}
/** Залп: глухой хлопок воспламенения и низкий гул струи. Не шипение: резкого шума в нём нет. */
function roar(k = 1) {
  const c = audio(); if (!c || k < 0.03) return;
  let v = 0.5 * k; try { const iv = Number(game.settings.get("core", "globalAmbientVolume")); if (Number.isFinite(iv)) v *= iv; } catch { /* настройки нет */ }
  if (v <= 0.001) return;
  const d = JET.end - JET.blast + 0.5, t0 = c.currentTime + 0.02, out = c.createGain(); out.gain.value = v; out.connect(c.destination);
  const o = c.createOscillator(), og = c.createGain(); o.type = "sine"; o.frequency.setValueAtTime(85, t0); o.frequency.exponentialRampToValueAtTime(38, t0 + 0.35);
  og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.9, t0 + 0.03); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
  o.connect(og); og.connect(out); o.start(t0); o.stop(t0 + 0.5);
  const b = c.createBuffer(1, Math.floor(c.sampleRate * d), c.sampleRate), x = b.getChannelData(0);
  for (let i = 0, last = 0; i < x.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; x[i] = last * 3.5; }      // бурый шум: гул без свиста
  const s = c.createBufferSource(); s.buffer = b;
  const fl = c.createBiquadFilter(); fl.type = "lowpass"; fl.Q.value = 0.7; fl.frequency.setValueAtTime(180, t0); fl.frequency.exponentialRampToValueAtTime(520, t0 + 0.25); fl.frequency.exponentialRampToValueAtTime(260, t0 + d);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.85, t0 + 0.1); g.gain.setValueAtTime(0.85, t0 + d - 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  const lfo = c.createOscillator(), lg = c.createGain(), trem = c.createGain(); lfo.frequency.value = 13; lg.gain.value = 0.16; trem.gain.value = 0.84; lfo.connect(lg); lg.connect(trem.gain);
  s.connect(fl); fl.connect(g); g.connect(trem); trem.connect(out); s.start(t0); s.stop(t0 + d + 0.05); lfo.start(t0); lfo.stop(t0 + d + 0.05);
}

// ---------------------------------------------------------------- сборка слоя
function build(scene) {
  const T = textures(), d = canvas.dimensions ?? {}, ox = d.sceneX ?? 0, oy = d.sceneY ?? 0;
  const root = new PIXI.Container();
  root.eventMode = "none"; root.interactiveChildren = false;
  root.elevation = 0; root.sortLayer = foundry.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS?.DRAWINGS ?? globalThis.PrimaryCanvasGroup?.SORT_LAYERS?.DRAWINGS ?? 600;
  root.sort = 0; root.zIndex = 0;
  const lights = list(scene.lights).filter(l => !l.hidden), st = Post.stateOf(scene);
  const anim = [];                                                   // функции кадра: (t, dt)

  // свечи: тёплое пятно дышит и вздрагивает, в середине бьётся точка пламени
  for (const l of lights.filter(x => role(x) === "candle")) {
    const big = (l.config?.dim ?? 5) >= 8, size = big ? 250 : 130, n = wob(), n2 = wob(), s = sprite(T.glow, l.x, l.y, size, size, 0xffa24a);
    const core = sprite(T.glow, l.x, l.y, size * 0.42, size * 0.42, 0xffdcae);
    root.addChild(s, core);
    anim.push(t => { const v = n(t), u = n2(t * 1.7); s.alpha = 0.10 + 0.32 * v; const k = size * (0.9 + 0.2 * v); s.width = k; s.height = k; core.alpha = 0.08 + 0.45 * u; });
  }
  // лампы в решётках: медленное тёплое дыхание
  for (const l of lights.filter(x => role(x) === "cage")) {
    const n = wob(), s = sprite(T.glow, l.x, l.y, 520, 520, 0xff9a3c), core = sprite(T.glow, l.x, l.y, 170, 170, 0xffd9a0);
    root.addChild(s, core);
    anim.push(t => { const v = n(t * 0.35); s.alpha = 0.10 + 0.14 * v; core.alpha = 0.18 + 0.22 * v; });
  }
  // лампа над креслом: белое пятно подрагивает, изредка даёт вспышку. Если на сцене лежит ролик манипулятора, лампу двигает он
  const hasArm = list(scene.tiles).some(x => role(x) === "manipulator" && !x.hidden);
  for (const l of hasArm ? [] : lights.filter(x => role(x) === "surg")) {
    const n = wob(), s = sprite(T.glow, l.x, l.y, 420, 420, 0xeaf4ff), seed = rnd(0, 9);
    root.addChild(s);
    anim.push(t => { const tt = (t + seed) % 9, flash = tt < 0.09 || (tt > 0.2 && tt < 0.26) ? 0.5 : 0; s.alpha = 0.08 + 0.1 * n(t * 0.8) + flash; });
  }
  // барахлящая лампа: полоса гаснет, вокруг темнеет
  for (const b of BLINK) {
    const strip = sprite(T.bar, b.x + ox, b.y + oy, b.w, b.h, 0x000000, false), halo = sprite(T.glow, b.x + ox, b.y + oy + b.hy, b.hw, b.hh, 0x000000, false);
    strip.alpha = 0; halo.alpha = 0; root.addChild(halo, strip);
    anim.push(t => { const k = Math.floor(((t % b.loop) - b.t0) / BLINK_STEP), lvl = k >= 0 && k < b.pat.length ? b.pat[k] : 1; strip.alpha = Math.min(0.97, 1.15 * (1 - lvl)); halo.alpha = 0.45 * (1 - lvl); });
  }
  // экраны когитаторов: зелёная строка развёртки, экран дышит и изредка проваливается на миг
  SCREENS.forEach(([cx, cy, w, h], k) => {
    const x = cx + ox, y = cy + oy, s = sprite(T.line, x, y, w, 9, 0x6dff8a), band = sprite(T.line, x, y, w, 30, 0x58e0b0), dim = sprite(T.glow, x, y, w * 1.9, h * 1.5, 0x58e0b0);
    const off = sprite(PIXI.Texture.WHITE, x, y, w, h, 0x000000, false); off.alpha = 0;
    root.addChild(dim, off, band, s);
    const per = rnd(6, 11), ph = rnd(0, 10);
    anim.push(t => { const p = ((t + 0.37 * k) / 1.7) % 1, o = (p - 0.5) * (h - 6); s.y = y + o; band.y = y + o; s.alpha = 0.6; band.alpha = 0.22;
      dim.alpha = 0.07 + 0.07 * Math.sin(TAU * t * 2.3 + k); const tt = (t + ph) % per; off.alpha = tt < 0.07 || (tt > 0.16 && tt < 0.2) ? 0.6 : 0; });
  });
  BARS.forEach(([cx, cy, w, h], k) => {
    const s = sprite(T.glow, cx + ox, cy + oy, w * 1.5, h * 5, 0x62f0c8); root.addChild(s);
    anim.push(t => { s.alpha = 0.10 + 0.16 * (0.5 + 0.5 * Math.sin(TAU * (t / 2.4 + k * 0.5))); });
  });

  // стазис-поле над оружейным шкафом: плита света с сотами, по ней идёт волна, по кромке бегут искры
  if (st.field) {
    const F = FIELD, cx = F.x + F.w / 2 + ox, cy = F.y + F.h / 2 + oy, box = new PIXI.Container();
    const mask = new PIXI.Graphics(); mask.beginFill(0xffffff); mask.drawRoundedRect(F.x + ox, F.y + oy, F.w, F.h, 10); mask.endFill();
    const dome = sprite(T.dome, cx, cy, F.w, F.h, 0x4aa8ff), halo = sprite(T.glow, cx, cy, F.w * 1.9, F.h * 1.7, 0x3d8dff);
    const hex = new PIXI.TilingSprite(T.hex, F.w, F.h); hex.position.set(F.x + ox, F.y + oy); hex.tileScale.set(0.5); hex.tint = 0x9fd6ff; hex.blendMode = PIXI.BLEND_MODES.ADD;
    const wave = sprite(T.line, cx, cy, F.w * 1.6, 70, 0xbfe6ff); wave.rotation = -0.5;
    const edge = new PIXI.Graphics(); edge.blendMode = PIXI.BLEND_MODES.ADD;
    box.addChild(dome, hex, wave); box.mask = mask; root.addChild(halo, mask, box, edge);
    const sparks = []; let acc = 0;
    anim.push((t, dt) => {
      const breath = 0.5 + 0.5 * Math.sin(TAU * t / 3.4);
      dome.alpha = 0.16 + 0.07 * breath; halo.alpha = 0.10 + 0.06 * breath; hex.alpha = 0.16 + 0.08 * breath; hex.tilePosition.y = (t * 9) % 166; hex.tilePosition.x = (t * 4) % 96;
      const p = (t / 4.2) % 1; wave.y = F.y + oy - 60 + (F.h + 120) * p; wave.x = cx; wave.alpha = 0.34 * Math.sin(Math.PI * p);
      edge.clear(); edge.lineStyle({ width: 7, color: 0x3d8dff, alpha: 0.16 + 0.1 * breath }); edge.drawRoundedRect(F.x + ox, F.y + oy, F.w, F.h, 10);
      edge.lineStyle({ width: 2, color: 0xcfeaff, alpha: 0.5 + 0.3 * breath }); edge.drawRoundedRect(F.x + ox, F.y + oy, F.w, F.h, 10);
      acc += dt * 5;                                                 // искры на кромке
      while (acc >= 1) {
        acc -= 1; const side = Math.floor(rnd(0, 4)), u = Math.random();
        const x = side < 2 ? F.x + F.w * u : (side === 2 ? F.x : F.x + F.w), y = side < 2 ? (side === 0 ? F.y : F.y + F.h) : F.y + F.h * u;
        const s = sprite(T.glow, x + ox, y + oy, 26, 26, 0xd8f0ff); root.addChild(s); sparks.push({ s, age: 0, life: rnd(0.18, 0.4) });
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const q = sparks[i]; q.age += dt; const k = q.age / q.life;
        if (k >= 1) { root.removeChild(q.s); q.s.destroy(); sparks.splice(i, 1); continue; }
        q.s.alpha = 0.9 * (1 - k); const r = 26 + 36 * k; q.s.width = r; q.s.height = r;
      }
    });
  }

  // агрегат в хранилище: шипит, разгорается запальник, залп через всю комнату, дым
  if (st.jet) {
    const jx = JET.x + ox, jy = JET.y + oy, flame = new PIXI.Container(), smoke = new PIXI.Container();
    const pilot = sprite(T.glow, jx + 14, jy, 60, 60, 0x66b8ff), warm = sprite(T.glow, jx + JET.len * 0.5, jy, JET.len * 1.5, 1300, 0xff7a22);
    const lamp = sprite(T.glow, jx - 60, jy - 130, 60, 60, 0xff2a18);       // красный огонёк на блоке: неисправность
    pilot.alpha = 0; warm.alpha = 0; root.addChild(smoke, warm, flame, pilot, lamp);
    const parts = [], puffs = []; let acc = 0, sacc = 0, lastN = null;
    anim.push((t, dt) => {
      const { n, t: ph } = Post.clock(scene);
      lamp.alpha = 0.25 + 0.6 * Math.max(0, Math.sin(TAU * t * 1.5)) ** 2;
      const firing = ph >= JET.blast && ph < JET.end, wind = ph >= JET.pilot && ph < JET.blast ? (ph - JET.pilot) / (JET.blast - JET.pilot) : 0;
      if (firing && lastN !== n) { lastN = n; roar(hearing(jx, jy)); Post.onBlast(scene, n).catch(e => console.error(`${MOD} | залп агрегата`, e)); }
      // запальник: синий огонёк дрожит, перед залпом растёт и рыжеет
      const fl = 0.6 + 0.4 * Math.sin(t * 31) * Math.sin(t * 17.3), ps = firing ? 190 : 46 + 110 * wind;
      pilot.width = ps * (0.9 + 0.2 * fl); pilot.height = ps * 0.8; pilot.tint = lerpC(0x66b8ff, 0xffb347, firing ? 1 : wind); pilot.alpha = firing ? 0.95 : 0.45 + 0.4 * wind;
      const k = firing ? Math.min(1, (ph - JET.blast) / 0.18) * Math.min(1, (JET.end - ph) / 0.3) : 0;
      warm.alpha = 0.3 * k * rnd(0.82, 1);
      if (firing) {
        acc += dt * 150 * k;
        while (acc >= 1) {
          acc -= 1; const a = rnd(-0.09, 0.09), sp = rnd(2300, 3200);
          const s = sprite(T["puff" + (parts.length % 3)], jx + rnd(0, 30), jy + rnd(-16, 16), 50, 50, 0xfff3c4); s.rotation = rnd(0, TAU); s.alpha = 0; flame.addChild(s);
          parts.push({ s, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rnd(0.65, 0.95), r1: rnd(320, 520), spin: rnd(-2, 2) });
        }
        sacc += dt * 9;
      } else if (ph < JET.pilot) sacc += dt * 0.9;                   // до залпа из блока тянет дымком
      while (sacc >= 1) {
        sacc -= 1; const far = firing ? rnd(0.25, 1) * JET.len : rnd(0, 40);
        const s = sprite(T["puff" + (puffs.length % 3)], jx + far, jy + rnd(-60, 60) * (firing ? 1 + far / JET.len : 0.3), 80, 80, 0x1b1a18, false); s.alpha = 0; s.rotation = rnd(0, TAU); smoke.addChild(s);
        puffs.push({ s, vx: rnd(30, 120), vy: rnd(-90, -30), age: 0, life: rnd(1.8, 3.2), r1: rnd(260, 520), a: firing ? rnd(0.18, 0.32) : rnd(0.08, 0.14) });
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.age += dt; const q = p.age / p.life;
        if (q >= 1 || p.s.x - jx > JET.len + 60) { flame.removeChild(p.s); p.s.destroy(); parts.splice(i, 1); continue; }
        const drag = Math.exp(-0.55 * p.age); p.s.x += p.vx * drag * dt; p.s.y += p.vy * drag * dt; p.s.rotation += p.spin * dt;
        const r = 50 + (p.r1 - 50) * Math.sqrt(q); p.s.width = r; p.s.height = r; p.s.tint = fireColor(q); p.s.alpha = 0.85 * Math.min(1, q / 0.06) * (1 - q * q);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.age += dt; const q = p.age / p.life;
        if (q >= 1) { smoke.removeChild(p.s); p.s.destroy(); puffs.splice(i, 1); continue; }
        p.s.x += p.vx * dt; p.s.y += p.vy * dt; const r = 80 + (p.r1 - 80) * (1 - (1 - q) * (1 - q)); p.s.width = r; p.s.height = r; p.s.alpha = p.a * Math.min(1, q / 0.2) * (1 - q);
      }
    });
  }

  // перемычки дверей: тайлы над жетонами тают, когда рядом герой
  const lintels = list(scene.tiles).filter(x => role(x).startsWith("lintel")).map(doc => ({ doc, a: 1 }));
  if (lintels.length) anim.push((t, dt) => {
    const heroes = (canvas.tokens?.placeables ?? []).filter(k => !k.document.hidden && (k.actor?.hasPlayerOwner || k.actor?.type === "character")).map(k => k.center);
    for (const L of lintels) {
      const { x, y, width: w, height: h } = L.doc, near = heroes.some(c => Math.hypot(Math.max(x - c.x, 0, c.x - x - w), Math.max(y - c.y, 0, c.y - y - h)) < NEAR);
      L.a += ((near ? 0 : 1) - L.a) * Math.min(1, dt * 6);
      const mesh = L.doc.object?.mesh ?? canvas.tiles?.get?.(L.doc.id)?.mesh; if (mesh) mesh.alpha = L.a * (L.doc.alpha ?? 1);
    }
  });

  let t = 0;
  const tick = () => { const dt = Math.min(0.1, (canvas.app.ticker.deltaMS || 16.7) / 1000); t += dt; for (const f of anim) f(t, dt); };
  canvas.primary.addChild(root); canvas.primary.sortDirty = true;
  canvas.app.ticker.add(tick);
  fx = { sceneId: scene.id, root, tick, tex: T, key: keyOf(scene) };
}

const keyOf = scene => { const st = Post.stateOf(scene); return [list(scene.lights).map(l => `${l.id}:${l.hidden ? 0 : 1}`).join(","), st.jet ? 1 : 0, st.field ? 1 : 0, list(scene.tiles).map(x => `${role(x)}:${x.hidden ? 0 : 1}`).join(",")].join("|"); };

export function destroy() {
  if (!fx) return;
  try { canvas.app?.ticker?.remove(fx.tick); } catch (e) { /* холст уже разобран */ }
  try { fx.root.parent?.removeChild(fx.root); fx.root.destroy({ children: true }); } catch (e) { /* слой ушёл вместе с холстом */ }
  for (const t of Object.values(fx.tex)) { try { t.destroy(true); } catch (e) { /* текстура ушла вместе с холстом */ } }
  fx = null;
}

/** Поставить или убрать слой под то, что сейчас на холсте. Зовётся при готовности холста и при правке сцены. */
export function sync() {
  try {
    const scene = globalThis.canvas?.ready ? canvas.scene : null;
    const want = !!scene && Post.isPost(scene) && !!canvas.primary && !!globalThis.PIXI;
    if (!want) return destroy();
    if (fx && fx.sceneId === scene.id && fx.root.parent && fx.key === keyOf(scene)) return;
    destroy(); build(scene);
  } catch (e) { console.error(`${MOD} | живые эффекты поста`, e); destroy(); }
}
export const active = () => !!fx;
