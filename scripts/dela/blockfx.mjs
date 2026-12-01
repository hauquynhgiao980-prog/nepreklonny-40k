// Живые эффекты тюремного блока. Карта — чёткая неподвижная картинка 7530×4048; всё, что на ней движется до удара,
// рисует видеокарта прямо на сцене: огоньки свечей, красные таблички, строка развёртки на когитаторах, пар в коридоре,
// барахлящие лампы, разряды у двери камеры VIII. Видео на всю карту нет: оно либо мутное (половинный размер), либо даёт рывки (полный).
// Якоря эффектов — источники света сцены (по ролям из разметки), поэтому при правке разметки эффекты едут вместе с ней.
// Слой живёт в canvas.primary под жетонами: его гасит туман войны и тьма, как саму карту. После удара слой убирается:
// там поверх карты идёт ролик.
import * as S from "./state.mjs";

const MOD = S.MOD, TAU = Math.PI * 2;
// Размеры, места и время эффектов сняты с прежнего ролика блока (петля 16 с) покадровым сравнением.
// Коридор: пар бьёт из четырёх клапанов под потолком, по очереди, раз в 4 с; облако доходит до середины коридора.
const F0 = 1699, F1 = 2349;
const STEAM = [{ x: 712, y: F0 - 72, dx: 0.2, dy: 1 }, { x: 3900, y: F1 + 72, dx: 0, dy: -1 }, { x: 5495, y: F0 - 72, dx: 0.1, dy: 1 }, { x: 2306, y: F1 + 72, dx: -0.08, dy: -1 }];
const STEAM_EVERY = 4, STEAM_T0 = 1.4;
const ARC = { x: 6395, y: 2645, hw: 211, loop: 16, bursts: [[2.3, 0.35, 1], [7.9, 0.45, 0.9], [8.55, 0.15, 0.6], [12.6, 0.4, 1]] };
// вспышка разряда на миг высвечивает правую треть блока: камеру VIII, коридор перед ней и пробоину за дверью.
// Поверх карты кладётся картинка прироста света (вырез карты x 4600–7528, y 1300–3900, вдвое меньше по размеру)
const FLASH = { src: `modules/${MOD}/maps/01_prison_block/block_flash.webp`, x: 4600, y: 1300, w: 2928, h: 2600 };
// экраны когитаторов камер I–V: середина экрана в координатах камеры I; нижний ряд — зеркало
const MAP_H = 4048, CELL_X = [870, 2465, 4059, 5654];
const SCREENS = [1, 2, 3, 4, 5].map(n => ({ x: 1287 + CELL_X[(n - 1) % 4] - CELL_X[0], y: n >= 5 ? MAP_H - 362 : 362, dir: n >= 5 ? -1 : 1 }));
// лампы барахлят: гаснут и вспыхивают сериями (уровни яркости по шагам), раз за петлю в 16 с. Как в ролике — лампа в камере V
// и лампа коридора над дверью II; лампа у двери VIII добавлена сверх ролика. w, h — полоса лампы; hw, hh, hy — тень вокруг неё
const BLINK = [
  { x: 1907, y: 3836, w: 330, h: 64, hw: 900, hh: 620, hy: -170, t0: 2.9, pat: [0.42, 1, 0.45, 0.42, 1, 0.68, 0.43, 1, 0.48] },
  { x: 2406, y: 1491, w: 790, h: 84, hw: 1500, hh: 800, hy: 150, t0: 11.3, pat: [0.38, 1, 0.3, 0.65, 0.21, 1, 0.55] },
  { x: 5593, y: 2559, w: 790, h: 84, hw: 1500, hh: 800, hy: -150, t0: 6.6, pat: [0.3, 1, 0.2, 0.6, 0.1, 1] }];
const BLINK_STEP = 0.06, LOOP = 16;

let fx = null;       // { sceneId, root, tick, ... } пока слой стоит
let fxRoom = null;   // картинка вспышки правой трети блока: её текстура общая с кешем, при разборе слоя не уничтожается

const isBlock = s => s?.flags?.[MOD]?.scene === "cells" && (s.width || 0) > 6000;
const calm = s => !((s.flags?.[MOD]?.impact?.step ?? 0) >= 1);
const role = d => d.flags?.[MOD]?.role ?? "";
const list = c => c?.contents ?? [...(c ?? [])];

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
  // клуб пара: несколько мягких комков со случайным сдвигом, чтобы облако было рваным, а не ровным пятном; три разных рисунка
  const puff = () => canvasTex(128, 128, (g, w) => {
    for (let i = 0; i < 7; i++) {
      const cx = w / 2 + rnd(-24, 24), cy = w / 2 + rnd(-24, 24), rr = rnd(20, 38), r = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
      r.addColorStop(0, "rgba(255,255,255,.5)"); r.addColorStop(0.55, "rgba(255,255,255,.2)"); r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    }
  });
  const line = canvasTex(8, 16, (g, w, h) => {
    const r = g.createLinearGradient(0, 0, 0, h);
    r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.5, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  // полоса с мягкими краями: ею гасится лампа, и свечение по её кромке не остаётся рамкой
  const bar = canvasTex(256, 32, (g, w, h) => { g.filter = "blur(4px)"; g.fillStyle = "#fff"; g.fillRect(10, 9, w - 20, h - 18); });
  return { glow, puff0: puff(), puff1: puff(), puff2: puff(), line, bar };
}
const rnd = (a, b) => a + Math.random() * (b - a);
// плавный шум из трёх синусов со своими фазами: у каждого огонька свой ритм
const wob = seed => { const p = [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)], f = [rnd(5.5, 8), rnd(11, 15), rnd(2, 3.4)];
  return t => 0.5 + 0.27 * Math.sin(t * f[0] + p[0]) + 0.14 * Math.sin(t * f[1] + p[1]) + 0.09 * Math.sin(t * f[2] + p[2]); };

function sprite(tex, x, y, w, h, tint, add = true) {
  const s = new PIXI.Sprite(tex); s.anchor.set(0.5); s.position.set(x, y); s.width = w; s.height = h; s.tint = tint;
  if (add) s.blendMode = PIXI.BLEND_MODES.ADD;
  return s;
}

/** Ломаная молнии: середины отрезков смещаются поперёк, размах на каждом шаге падает. */
function bolt(a, b, amp, depth = 5) {
  let pts = [a, b];
  for (let k = 0; k < depth; k++) {
    const n = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, o = (Math.random() * 2 - 1) * amp;
      n.push([(p[0] + q[0]) / 2 - dy / len * o, (p[1] + q[1]) / 2 + dx / len * o], q);
    }
    pts = n; amp *= 0.55;
  }
  return pts;
}

// ---------------------------------------------------------------- сборка слоя
function build(scene) {
  const T = textures(), d = canvas.dimensions ?? {}, ox = d.sceneX ?? 0, oy = d.sceneY ?? 0;
  const root = new PIXI.Container();
  root.eventMode = "none"; root.interactiveChildren = false;
  // под жетонами, над тайлами: слой рисунков
  root.elevation = 0; root.sortLayer = foundry.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS?.DRAWINGS ?? globalThis.PrimaryCanvasGroup?.SORT_LAYERS?.DRAWINGS ?? 600;
  root.sort = 0; root.zIndex = 0;
  const lights = list(scene.lights).filter(l => !l.hidden);
  const anim = [];                                                   // функции кадра: (t, dt)

  // свечи: тёплое пятно на месте огоньков дышит и вздрагивает, в середине бьётся яркая точка пламени
  for (const l of lights.filter(x => role(x).startsWith("candle"))) {
    const big = (l.config?.dim ?? 6) >= 8, size = big ? 230 : 150, n = wob(), n2 = wob(), s = sprite(T.glow, l.x, l.y, size, size, 0xffa24a);
    const core = sprite(T.glow, l.x, l.y, size * 0.42, size * 0.42, 0xffdcae);
    root.addChild(s, core);
    anim.push(t => { const v = n(t), u = n2(t * 1.7); s.alpha = 0.10 + 0.34 * v; const k = size * (0.9 + 0.2 * v); s.width = k; s.height = k; core.alpha = 0.08 + 0.5 * u; });
  }
  // красные сигнальные таблички: волна с востока на запад, период 2 с
  for (const l of lights.filter(x => role(x) === "red")) {
    const off = sprite(PIXI.Texture.WHITE, l.x, l.y, 62, 52, 0x000000, false), s = sprite(T.glow, l.x, l.y, 150, 190, 0xff2a18), ph = (l.x - ox) / (scene.width || 7530);
    root.addChild(off, s);
    anim.push(t => { const p = Math.max(0, Math.sin(TAU * (t / 2 + ph))), q = p * p; s.alpha = 0.05 + 0.68 * q; off.alpha = 0.55 * (1 - q); });
  }
  // барахлящие лампы: полоса гаснет, вокруг темнеет
  for (const b of BLINK) {
    const strip = sprite(T.bar, b.x + ox, b.y + oy, b.w, b.h, 0x000000, false), halo = sprite(T.glow, b.x + ox, b.y + oy + b.hy, b.hw, b.hh, 0x000000, false);
    strip.alpha = 0; halo.alpha = 0; root.addChild(halo, strip);
    anim.push(t => { const k = Math.floor(((t % LOOP) - b.t0) / BLINK_STEP), lvl = k >= 0 && k < b.pat.length ? b.pat[k] : 1; strip.alpha = Math.min(0.97, 1.15 * (1 - lvl)); halo.alpha = 0.5 * (1 - lvl); });
  }
  // экраны когитаторов: зелёная строка развёртки с мягкой полосой вокруг, в нижнем ряду — в обратную сторону (камеры зеркальные)
  SCREENS.forEach((c, k) => {
    const w = 88, h = 72, x = c.x + ox, y = c.y + oy, s = sprite(T.line, x, y, w, 9, 0x6dff8a), band = sprite(T.line, x, y, w, 34, 0x58e0b0), dim = sprite(T.glow, x, y, w * 1.6, h * 1.6, 0x58e0b0);
    root.addChild(dim, band, s);
    anim.push(t => { const p = ((t + 0.3 * k) / 1.6) % 1, off = (p - 0.5) * (h + 6) * c.dir; s.y = y + off; band.y = y + off; s.alpha = 0.62; band.alpha = 0.24; dim.alpha = 0.08 + 0.07 * Math.sin(TAU * t * 2.5 + k); });
  });
  // пар: выброс из клапана, облако доходит до середины коридора, расползается на две с половиной клетки и тает
  const steam = new PIXI.Container(); root.addChild(steam);
  const puffs = []; let lastNo = -1, emit = null;
  anim.push((t, dt) => {
    const no = Math.floor((t - STEAM_T0) / STEAM_EVERY);
    if (no >= 0 && no > lastNo) { lastNo = no; emit = { e: STEAM[no % STEAM.length], until: t + 0.95, acc: 0 }; }
    if (emit && t < emit.until) {
      emit.acc += dt * 46;                                           // частиц в секунду
      while (emit.acc >= 1) {
        emit.acc -= 1; const e = emit.e, a = Math.atan2(e.dy, e.dx) + rnd(-0.44, 0.44), sp = rnd(360, 780);
        const s = sprite(T["puff" + (puffs.length % 3)], e.x + ox + rnd(-14, 14), e.y + oy, 40, 40, 0xc9d1d1, false); s.alpha = 0; s.rotation = rnd(0, TAU); steam.addChild(s);
        puffs.push({ s, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rnd(1.25, 1.9), r1: rnd(260, 470), a: rnd(0.13, 0.26), spin: rnd(-0.6, 0.6) });
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.age += dt; const k = p.age / p.life;
      if (k >= 1) { steam.removeChild(p.s); p.s.destroy(); puffs.splice(i, 1); continue; }
      const drag = Math.exp(-1.6 * p.age); p.s.x += p.vx * drag * dt; p.s.y += p.vy * drag * dt; p.s.rotation += p.spin * dt;
      const r = 40 + (p.r1 - 40) * (1 - (1 - k) * (1 - k)); p.s.width = r; p.s.height = r;
      p.s.alpha = p.a * Math.min(1, k / 0.15) * (1 - k);
    }
  });
  // разряды у двери VIII: вспышка высвечивает правую треть блока, между перилами лестницы бьют ломаные молнии
  if (lights.some(x => role(x) === "arc") || !lights.length) {
    const ax = ARC.x + ox, ay = ARC.y + oy, flash = sprite(T.glow, ax, ay, 1300, 1100, 0x6fa8ff), g = new PIXI.Graphics();
    const room = new PIXI.Sprite(PIXI.Texture.from(FLASH.src)); room.position.set(FLASH.x + ox, FLASH.y + oy); room.width = FLASH.w; room.height = FLASH.h;
    room.blendMode = PIXI.BLEND_MODES.ADD; room.alpha = 0; fxRoom = room;
    g.blendMode = PIXI.BLEND_MODES.ADD; flash.alpha = 0; root.addChild(room, flash, g);
    let redraw = 0;
    anim.push((t, dt) => {
      const tt = t % ARC.loop; let lvl = 0, act = false;
      for (const [t0, dur, a] of ARC.bursts) {
        if (tt >= t0 && tt < t0 + dur) { lvl = a; act = true; } else if (tt >= t0 + dur && tt < t0 + dur + 0.12) lvl = Math.max(lvl, a * 0.5 * (1 - (tt - t0 - dur) / 0.12));
      }
      if (act) lvl *= rnd(0.6, 1);
      flash.alpha = 0.2 * lvl; room.alpha = lvl;
      redraw -= dt;
      if (!act) { if (g.geometry?.graphicsData?.length) g.clear(); return; }
      if (redraw > 0) return;
      redraw = 0.045; g.clear();                                     // молния меняет форму ~20 раз в секунду
      const xl = ax - ARC.hw, xr = ax + ARC.hw, lines = [];
      let main = null;
      if (Math.random() < 0.8) { main = bolt([xl, ay + rnd(-90, 90)], [xr, ay + rnd(-90, 90)], 52); lines.push([main, 4, 1]); }
      for (const xj of [xl, xr]) if (Math.random() < 0.55) lines.push([bolt([xj, ay - rnd(80, 220)], [xj + rnd(-20, 20), ay + rnd(80, 220)], 24, 4), 2.5, 0.9]);
      if (main && Math.random() < 0.5) { const p = main[4 + Math.floor(Math.random() * (main.length - 8))]; lines.push([bolt(p, [p[0] + rnd(-120, 120), p[1] + (Math.random() < 0.5 ? -1 : 1) * rnd(80, 220)], 20, 4), 2, 0.8]); }
      for (const [pts, w, a] of lines) for (const [ww, aa, col] of [[w * 3.4, 0.16 * a, 0x5f9cff], [w, a, 0xdcebff]]) {
        g.lineStyle({ width: ww, color: col, alpha: aa, cap: "round", join: "round" }); g.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      }
    });
  }

  let t = 0;
  const tick = () => { const dt = Math.min(0.1, (canvas.app.ticker.deltaMS || 16.7) / 1000); t += dt; for (const f of anim) f(t, dt); };
  canvas.primary.addChild(root); canvas.primary.sortDirty = true;
  canvas.app.ticker.add(tick);
  fx = { sceneId: scene.id, root, tick, tex: T, lightKey: lightKey(scene) };
}

const lightKey = scene => list(scene.lights).map(l => `${l.id}:${l.hidden ? 0 : 1}`).join(",");

export function destroy() {
  if (!fx) return;
  try { canvas.app?.ticker?.remove(fx.tick); } catch (e) { /* холст уже разобран */ }
  try { fx.root.parent?.removeChild(fx.root); fx.root.destroy({ children: true }); } catch (e) { /* слой ушёл вместе с холстом */ }
  fxRoom = null;
  for (const t of Object.values(fx.tex)) { try { t.destroy(true); } catch (e) { /* текстура ушла вместе с холстом */ } }
  fx = null;
}

/** Поставить или убрать слой под то, что сейчас на холсте. Зовётся при готовности холста и при правке сцены. */
export function sync() {
  try {
    const scene = globalThis.canvas?.ready ? canvas.scene : null;
    const want = !!scene && isBlock(scene) && calm(scene) && !!canvas.primary && !!globalThis.PIXI;
    if (!want) return destroy();
    if (fx && fx.sceneId === scene.id && fx.root.parent && fx.lightKey === lightKey(scene)) return;
    destroy(); build(scene);
  } catch (e) { console.error(`${MOD} | живые эффекты блока`, e); destroy(); }
}
export const active = () => !!fx;
