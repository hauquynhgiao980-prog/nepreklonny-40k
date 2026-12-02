// Живые эффекты поста охраны. Карта — неподвижная картинка 5155×4314; всё, что на ней движется, рисует видеокарта прямо на сцене:
// огоньки свечей, лампы в решётках, барахлящая лампа над агрегатом, строка развёртки на когитаторах, стазис-поле над оружейным
// шкафом и голубой огонёк у порта агрегата в хранилище. Залп агрегата — ролик-тайл, его запускает кнопка мастера «Огонь». Якоря света — источники сцены по ролям из разметки.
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
/** Насколько залп слышен. В хранилище и предбаннике в полную силу, дальше тише, но на всей карте не ниже 0.4: мастер слышит,
    что кнопка сработала, а герои в кабинете — что внизу рвануло. Считается от выбранных жетонов, без них — от середины экрана. */
function hearing(ox, oy) {
  const pts = (canvas.tokens?.controlled ?? []).map(k => k.center).filter(Boolean);
  if (!pts.length && canvas.stage?.pivot) pts.push({ x: canvas.stage.pivot.x, y: canvas.stage.pivot.y });
  if (!pts.length) return 1;
  const R = Post.ROOM, d = Math.min(...pts.map(p => Math.hypot(Math.max(R.x0 + ox - p.x, 0, p.x - R.x1 - ox), Math.max(R.y0 + oy - p.y, 0, p.y - R.y1 - oy))));
  return Math.max(0.4, 1 - d / 2500);
}
// Звук залпа — отдельный файл. Дорожка самого ролика почти вся ниже 500 Гц: на обычных колонках её не слышно, поэтому ролик играет молча.
const BOOM_SRC = `modules/${MOD}/maps/02_guard_post/jet_burst.ogg`;
let boom = null;
function boomEl() {
  try { if (!boom) { boom = new Audio(globalThis.foundry?.utils?.getRoute?.(BOOM_SRC) ?? BOOM_SRC); boom.preload = "auto"; } } catch (e) { boom = null; }
  return boom;
}
function boomPlay(vol) {
  const a = boomEl(); if (!a) return;
  try { a.pause(); a.currentTime = 0; a.volume = Math.max(0, Math.min(1, vol)); a.play()?.catch?.(() => {}); } catch (e) { /* звук не обязателен */ }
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
    // кромка рисуется один раз: широкое свечение и тонкая яркая линия; дальше меняется только прозрачность
    const edge = new PIXI.Graphics(), rim = new PIXI.Graphics(); edge.blendMode = rim.blendMode = PIXI.BLEND_MODES.ADD;
    edge.lineStyle({ width: 7, color: 0x3d8dff, alpha: 1 }); edge.drawRoundedRect(F.x + ox, F.y + oy, F.w, F.h, 10);
    rim.lineStyle({ width: 2, color: 0xcfeaff, alpha: 1 }); rim.drawRoundedRect(F.x + ox, F.y + oy, F.w, F.h, 10);
    box.addChild(dome, hex, wave); box.mask = mask; root.addChild(halo, mask, box, edge, rim);
    const sparks = []; let acc = 0;
    anim.push((t, dt) => {
      const breath = 0.5 + 0.5 * Math.sin(TAU * t / 3.4);
      dome.alpha = 0.16 + 0.07 * breath; halo.alpha = 0.10 + 0.06 * breath; hex.alpha = 0.16 + 0.08 * breath; hex.tilePosition.y = (t * 9) % 166; hex.tilePosition.x = (t * 4) % 96;
      const p = (t / 4.2) % 1; wave.y = F.y + oy - 60 + (F.h + 120) * p; wave.x = cx; wave.alpha = 0.34 * Math.sin(Math.PI * p);
      edge.alpha = 0.16 + 0.1 * breath; rim.alpha = 0.5 + 0.3 * breath;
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

  // агрегат в хранилище: в трубопроводах за ним пожар. У порта дрожит голубой огонёк, на блоке мигает красная лампа, тянет дымком
  const jx = JET.x + ox, jy = JET.y + oy;
  if (st.jet) {
    const smoke = new PIXI.Container(), pilot = sprite(T.glow, jx + 10, jy, 70, 54, 0x66b8ff), core = sprite(T.glow, jx + 4, jy, 30, 24, 0xe8f6ff);
    const lamp = sprite(T.glow, jx - 60, jy - 130, 60, 60, 0xff2a18), n = wob();
    root.addChild(smoke, pilot, core, lamp);
    const puffs = []; let sacc = 0;
    anim.push((t, dt) => {
      const v = n(t * 1.6); pilot.width = 62 + 26 * v; pilot.height = 46 + 14 * v; pilot.alpha = 0.5 + 0.35 * v; core.alpha = 0.5 + 0.4 * n(t * 2.3);
      lamp.alpha = 0.25 + 0.6 * Math.max(0, Math.sin(TAU * t * 1.5)) ** 2;
      sacc += dt * 0.8;
      while (sacc >= 1) {
        sacc -= 1; const s = sprite(T["puff" + (puffs.length % 3)], jx + rnd(0, 30), jy + rnd(-14, 14), 60, 60, 0x1b1a18, false); s.alpha = 0; s.rotation = rnd(0, TAU); smoke.addChild(s);
        puffs.push({ s, vx: rnd(20, 70), vy: rnd(-70, -25), age: 0, life: rnd(1.8, 3), r1: rnd(160, 280), a: rnd(0.07, 0.13) });
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.age += dt; const q = p.age / p.life;
        if (q >= 1) { smoke.removeChild(p.s); p.s.destroy(); puffs.splice(i, 1); continue; }
        p.s.x += p.vx * dt; p.s.y += p.vy * dt; const r = 60 + (p.r1 - 60) * (1 - (1 - q) * (1 - q)); p.s.width = r; p.s.height = r; p.s.alpha = p.a * Math.min(1, q / 0.2) * (1 - q);
      }
    });
  }
  // залп по команде мастера («Огонь»): ролик-тайл на всё хранилище играет один раз у всех, кто смотрит сцену.
  // Между залпами тайл прозрачен и видна чёткая карта. Звук — отдельный файл, ролик играет молча. Новая метка залпа приходит во флаге сцены; старая, с которой сцену открыли, не играет.
  const burst = list(scene.tiles).find(x => role(x) === "jet-video");
  if (burst) {
    let stamp = Post.stateOf(scene).fire || 0, t0 = -1;
    boomEl();                                                          // звук подгружается заранее, чтобы первый залп не опоздал
    anim.push(() => {
      const obj = burst.object ?? canvas.tiles?.get?.(burst.id), mesh = obj?.mesh, v = obj?.sourceElement; if (!mesh) return;
      if (v && !v.muted) v.muted = true;
      const at = scene.flags?.[MOD]?.post?.fire || 0;
      if (at !== stamp) {
        stamp = at; t0 = performance.now();
        let vol = hearing(ox, oy); try { const iv = Number(game.settings.get("core", "globalAmbientVolume")); if (Number.isFinite(iv)) vol *= iv; } catch (e) { /* настройки нет */ }
        boomPlay(vol);
        if (v?.play) { try { v.muted = true; v.loop = false; v.currentTime = 0; v.play()?.catch?.(() => {}); } catch (e) { /* ролик не готов */ } }
      }
      const el = t0 < 0 ? 99 : (performance.now() - t0) / 1000;
      if (el < JET.dur) mesh.alpha = Math.min(1, el / 0.1) * Math.min(1, (JET.dur - el) / 0.3);
      else { mesh.alpha = 0; if (t0 >= 0) { t0 = -1; try { v?.pause?.(); } catch (e) { /* ролика нет */ } } }
    });
  }

  // перемычки дверей: тайлы над жетонами тают, когда рядом герой
  const lintels = list(scene.tiles).filter(x => role(x).startsWith("lintel")).map(doc => ({ doc, a: 1 }));
  if (lintels.length) anim.push((t, dt) => {
    const toks = canvas.tokens?.placeables ?? [];
    for (const L of lintels) {
      const d = L.doc, x = d.x, y = d.y, w = d.width, h = d.height; let near = false;
      for (const k of toks) {
        if (k.document.hidden || !(k.actor?.hasPlayerOwner || k.actor?.type === "character")) continue;
        const c = k.center; if (Math.hypot(Math.max(x - c.x, 0, c.x - x - w), Math.max(y - c.y, 0, c.y - y - h)) < NEAR) { near = true; break; }
      }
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
  try { boom?.pause(); } catch (e) { /* звука нет */ }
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
