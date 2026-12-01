// Живые эффекты тюремного блока. Карта — чёткая неподвижная картинка 7530×4048; всё, что на ней движется до удара,
// рисует видеокарта прямо на сцене: огоньки свечей, красные таблички, строка развёртки на когитаторах, пар в коридоре,
// разряды у двери камеры VIII. Видео на всю карту нет: оно либо мутное (половинный размер), либо даёт рывки (полный).
// Якоря эффектов — источники света сцены (по ролям из разметки), поэтому при правке разметки эффекты едут вместе с ней.
// Слой живёт в canvas.primary под жетонами: его гасит туман войны и тьма, как саму карту. После удара слой убирается:
// там поверх карты идёт ролик.
import * as S from "./state.mjs";

const MOD = S.MOD, TAU = Math.PI * 2;
// коридор новой карты: пар бьёт из клапанов под потолком между дверями, разряды — у порога камеры VIII
const DOORS_X = [1612, 3206, 4800, 6395], F0 = 1699, F1 = 2349;
const STEAM = [...DOORS_X.map(x => ({ x: x - 900, y: F0 - 72, dx: 0.1, dy: 1 })), ...DOORS_X.map(x => ({ x: x - 900, y: F1 + 72, dx: -0.1, dy: -1 }))];
const STEAM_ORDER = [0, 6, 3, 5, 1, 7, 2, 4], STEAM_EVERY = 4;      // один выброс раз в 4 с, каждый раз из другого клапана
const ARC = { x: 6395, y: 2645, hw: 211, loop: 16, bursts: [[2.3, 0.35, 1], [7.9, 0.45, 0.9], [8.55, 0.15, 0.6], [12.6, 0.4, 1]] };

let fx = null;       // { sceneId, root, tick, ... } пока слой стоит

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
  const puff = canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, "rgba(255,255,255,.9)"); r.addColorStop(0.5, "rgba(255,255,255,.38)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  const line = canvasTex(8, 16, (g, w, h) => {
    const r = g.createLinearGradient(0, 0, 0, h);
    r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.5, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  return { glow, puff, line };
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
  const T = textures(), d = canvas.dimensions ?? {}, ox = d.sceneX ?? 0, oy = d.sceneY ?? 0, H = scene.height;
  const root = new PIXI.Container();
  root.eventMode = "none"; root.interactiveChildren = false;
  // под жетонами, над тайлами: слой рисунков
  root.elevation = 0; root.sortLayer = foundry.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS?.DRAWINGS ?? globalThis.PrimaryCanvasGroup?.SORT_LAYERS?.DRAWINGS ?? 600;
  root.sort = 0; root.zIndex = 0;
  const lights = list(scene.lights).filter(l => !l.hidden);
  const anim = [];                                                   // функции кадра: (t, dt)

  // свечи: тёплое пятно на месте огоньков дышит и вздрагивает
  for (const l of lights.filter(x => role(x).startsWith("candle"))) {
    const big = (l.config?.dim ?? 6) >= 8, size = big ? 230 : 150, n = wob(), s = sprite(T.glow, l.x, l.y, size, size, 0xffa24a);
    root.addChild(s);
    anim.push(t => { const v = n(t); s.alpha = 0.07 + 0.20 * v; const k = size * (0.92 + 0.16 * v); s.width = k; s.height = k; });
  }
  // красные сигнальные таблички: волна с востока на запад, период 2 с
  for (const l of lights.filter(x => role(x) === "red")) {
    const s = sprite(T.glow, l.x, l.y, 150, 190, 0xff2a18), ph = (l.x - ox) / (scene.width || 7530);
    root.addChild(s);
    anim.push(t => { const p = Math.max(0, Math.sin(TAU * (t / 2 + ph))); s.alpha = 0.05 + 0.5 * p * p; });
  }
  // экраны когитаторов: зелёная строка развёртки, в нижнем ряду — в обратную сторону (камеры зеркальные)
  lights.filter(x => role(x).startsWith("screen")).forEach((l, k) => {
    const w = 88, h = 72, dir = (l.y - oy) > H / 2 ? -1 : 1, s = sprite(T.line, l.x, l.y, w, 9, 0x6dff8a), dim = sprite(T.glow, l.x, l.y, w * 1.6, h * 1.6, 0x58e0b0);
    root.addChild(dim, s);
    anim.push(t => { const p = ((t + 0.3 * k) / 1.6) % 1, off = (p - 0.5) * (h + 6) * dir; s.y = l.y + off; s.alpha = 0.5; dim.alpha = 0.05 + 0.04 * Math.sin(TAU * t * 2.5 + k); });
  });
  // пар: выброс из клапана, клубы расползаются и тают
  const steam = new PIXI.Container(); root.addChild(steam);
  const puffs = []; let nextPuff = 1, puffNo = 0, emit = null;
  anim.push((t, dt) => {
    if (t >= nextPuff) { emit = { e: STEAM[STEAM_ORDER[puffNo++ % STEAM_ORDER.length]], until: t + 1, acc: 0 }; nextPuff = t + STEAM_EVERY; }
    if (emit && t < emit.until) {
      emit.acc += dt * 26;                                           // частиц в секунду
      while (emit.acc >= 1) {
        emit.acc -= 1; const e = emit.e, a = Math.atan2(e.dy, e.dx) + rnd(-0.28, 0.28), sp = rnd(170, 330);
        const s = sprite(T.puff, e.x + ox + rnd(-8, 8), e.y + oy, 24, 24, 0xc4cccc, false); s.alpha = 0; steam.addChild(s);
        puffs.push({ s, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rnd(1.3, 1.9), r1: rnd(130, 190), a: rnd(0.14, 0.24) });
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.age += dt; const k = p.age / p.life;
      if (k >= 1) { steam.removeChild(p.s); p.s.destroy(); puffs.splice(i, 1); continue; }
      const drag = Math.exp(-1.6 * p.age); p.s.x += p.vx * drag * dt; p.s.y += p.vy * drag * dt;
      const r = 24 + (p.r1 - 24) * (1 - (1 - k) * (1 - k)); p.s.width = r; p.s.height = r;
      p.s.alpha = p.a * Math.min(1, k / 0.15) * (1 - k);
    }
  });
  // разряды у двери VIII: вспышка голубого света и ломаные молнии между перилами лестницы
  if (lights.some(x => role(x) === "arc") || !lights.length) {
    const ax = ARC.x + ox, ay = ARC.y + oy, flash = sprite(T.glow, ax, ay, 1300, 1100, 0x6fa8ff), g = new PIXI.Graphics();
    g.blendMode = PIXI.BLEND_MODES.ADD; flash.alpha = 0; root.addChild(flash, g);
    let redraw = 0;
    anim.push((t, dt) => {
      const tt = t % ARC.loop; let lvl = 0, act = false;
      for (const [t0, dur, a] of ARC.bursts) {
        if (tt >= t0 && tt < t0 + dur) { lvl = a; act = true; } else if (tt >= t0 + dur && tt < t0 + dur + 0.12) lvl = Math.max(lvl, a * 0.5 * (1 - (tt - t0 - dur) / 0.12));
      }
      if (act) lvl *= rnd(0.45, 1);
      flash.alpha = 0.22 * lvl;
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
