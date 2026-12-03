// Живые эффекты склепов (три стазис-склепа в ряд, карта 5400×2800). Карта — чёткая неподвижная картинка; всё, что движется,
// рисует видеокарта поверх неё: туман течёт в стекле саркофагов (свой шейдер на шуме, как облако у выстрелов), саркофаги дышат
// холодным светом, свечи мерцают, на когитаторах бежит развёртка, линза черепа следит и краснеет, если герой подошёл, одна
// люмен-полоса в каждом склепе барахлит, клапаны у ближней стены травят пар, в переходах между склепами стелется дымка.
// У каждого склепа свой сдвиг фаз: три одинаковые комнаты не мигают в такт. Видео нет. Слой живёт в canvas.primary под жетонами.
// Куски стены над проходами — тайлы над жетонами: рядом с героем тают (роли lintel-…), как перемычки на посту.
import * as S from "./state.mjs";
import { CRYPT } from "./crypt-layout.mjs";

const MOD = S.MOD, TAU = Math.PI * 2, NEAR = 230, LENS_NEAR = 420;
const FAULTY = [0, -1, 1];                                   // какая люмен-полоса барахлит в каждом склепе
const PHASE = [0, 2.3, 4.1];                                 // сдвиг фаз склепов, секунды

let fx = null;
const role = d => d.flags?.[MOD]?.role ?? "";
const list = c => c?.contents ?? [...(c ?? [])];
export const isCrypts = s => s?.flags?.[MOD]?.scene === "crypts";
let seed = 1;
const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const wob = () => { const p = [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)], f = [rnd(5.5, 8), rnd(11, 15), rnd(2, 3.4)];
  return t => 0.5 + 0.27 * Math.sin(t * f[0] + p[0]) + 0.14 * Math.sin(t * f[1] + p[1]) + 0.09 * Math.sin(t * f[2] + p[2]); };

// ---------------------------------------------------------------- шейдер тумана в стекле
const VERT = `precision highp float;
attribute vec2 aVertexPosition; attribute vec2 aUvs;
uniform mat3 translationMatrix; uniform mat3 projectionMatrix; varying vec2 vUv;
void main(){ vUv = aUvs; gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0); }`;
const FOG = `precision highp float;
varying vec2 vUv;
uniform float uT, uSeed, uAlpha, uPulse; uniform vec2 uSize; uniform vec3 uLight, uDark;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i+vec2(1.0,0.0)), u.x), mix(h2(i+vec2(0.0,1.0)), h2(i+vec2(1.0,1.0)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a*n2(p); p = p*2.03 + 17.1; a *= 0.5; } return s; }
void main(){
  vec2 px = vUv * uSize / 70.0;                                     // клубы около трети клетки
  vec2 q = px + vec2(fbm(px*0.7 + vec2(uSeed, uT*0.05)), fbm(px*0.7 + vec2(uT*0.04, uSeed*2.0))) * 1.4;
  float a1 = fbm(q*vec2(1.3, 0.55) + vec2(uSeed*3.0, -uT*0.22));    // туман медленно течёт вдоль саркофага
  float a2 = fbm(q*vec2(2.6, 1.1) + vec2(-uT*0.07, uT*0.31 + uSeed));
  float w = a1*0.62 + a2*0.38;
  float hi = smoothstep(0.50, 0.78, w), lo = smoothstep(0.46, 0.24, w);
  vec2 e = abs(vUv - 0.5) * 2.0;
  float edge = (1.0 - smoothstep(0.78, 1.0, e.x)) * (1.0 - smoothstep(0.92, 1.0, e.y));
  float k = uAlpha * edge * (0.85 + 0.3*uPulse);
  vec3 col = uLight*hi*0.42 + uDark*lo*0.22;
  gl_FragColor = vec4(col*k, (hi*0.42 + lo*0.22)*k);
}`;
let fogProgram = null;
function fogMesh(x, y, w, h, sd) {
  fogProgram ??= PIXI.Program.from(VERT, FOG, "nk-crypt-fog");
  const geom = new PIXI.Geometry().addAttribute("aVertexPosition", [x, y, x + w, y, x + w, y + h, x, y + h], 2)
    .addAttribute("aUvs", [0, 0, 1, 0, 1, 1, 0, 1], 2).addIndex([0, 1, 2, 0, 2, 3]);
  const u = { uT: 0, uSeed: sd, uAlpha: 1, uPulse: 0, uSize: new Float32Array([w, h]), uLight: new Float32Array([0.9, 0.96, 1.0]), uDark: new Float32Array([0.22, 0.42, 0.62]) };
  const m = new PIXI.Mesh(geom, new PIXI.Shader(fogProgram, u)); m.blendMode = PIXI.BLEND_MODES.NORMAL;
  return { mesh: m, u };
}

// ---------------------------------------------------------------- текстуры
function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return PIXI.Texture.from(c); }
function textures() {
  const glow = canvasTex(128, 128, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.55)"); r.addColorStop(0.6, "rgba(255,255,255,.14)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, w); });
  const puff = () => canvasTex(128, 128, (g, w) => { for (let i = 0; i < 7; i++) {
    const cx = w / 2 + rnd(-22, 22), cy = w / 2 + rnd(-22, 22), rr = rnd(20, 38), r = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
    r.addColorStop(0, "rgba(255,255,255,.55)"); r.addColorStop(0.55, "rgba(255,255,255,.2)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, w, w); } });
  const line = canvasTex(8, 16, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h);
    r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.5, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const bar = canvasTex(32, 256, (g, w, h) => { g.filter = "blur(4px)"; g.fillStyle = "#fff"; g.fillRect(9, 10, w - 18, h - 20); });
  return { glow, line, bar, puff0: puff(), puff1: puff(), puff2: puff() };
}
function sprite(tex, x, y, w, h, tint, add = true) {
  const s = new PIXI.Sprite(tex); s.anchor.set(0.5); s.position.set(x, y); s.width = w; s.height = h; s.tint = tint;
  if (add) s.blendMode = PIXI.BLEND_MODES.ADD; return s;
}
const heroes = () => (canvas.tokens?.placeables ?? []).filter(k => !k.document?.hidden && (k.actor?.hasPlayerOwner || k.actor?.type === "character"));

// облако частиц: пар, дымка. emit(x, y) кладёт клуб, двигатель кадра двигает и гасит
function cloud(root, T, color, blend = false) {
  const box = new PIXI.Container(); root.addChild(box); const parts = [];
  return {
    emit(x, y, vx, vy, r0, r1, life, a) { const s = sprite(T["puff" + (parts.length % 3)], x, y, r0, r0, color, blend); s.alpha = 0; s.rotation = rnd(0, TAU); box.addChild(s); parts.push({ s, vx, vy, age: 0, life, r0, r1, a }); },
    step(dt) { for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.age += dt; const q = p.age / p.life;
      if (q >= 1) { box.removeChild(p.s); p.s.destroy(); parts.splice(i, 1); continue; }
      p.s.x += p.vx * dt; p.s.y += p.vy * dt; p.vx *= 1 - 0.6 * dt; p.vy *= 1 - 0.6 * dt;
      const r = p.r0 + (p.r1 - p.r0) * (1 - (1 - q) * (1 - q)); p.s.width = r; p.s.height = r; p.s.alpha = p.a * Math.min(1, q / 0.15) * (1 - q); } },
  };
}

// ---------------------------------------------------------------- сборка слоя
function build(scene) {
  seed = 7; const T = textures(), d = canvas.dimensions ?? {}, ox = d.sceneX ?? 0, oy = d.sceneY ?? 0;
  const root = new PIXI.Container(); root.eventMode = "none"; root.interactiveChildren = false;
  root.elevation = 0; root.sortLayer = foundry?.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS?.DRAWINGS ?? globalThis.PrimaryCanvasGroup?.SORT_LAYERS?.DRAWINGS ?? 600;
  root.sort = 0; root.zIndex = 0;
  const anim = [];
  CRYPT.rooms.forEach((R, ri) => {
    const ph = PHASE[ri % PHASE.length];
    // саркофаги: туман течёт в стекле, вокруг дышит холодный свет
    R.capsules.forEach(([x, y, w, h], ci) => {
      const halo = sprite(T.glow, x + w / 2 + ox, y + h / 2 + oy, w * 2.6, h * 1.35, 0x5ab4ff);
      const f = fogMesh(x + ox, y + oy, w, h, ri * 3.7 + ci * 1.9 + 0.5);
      root.addChild(halo, f.mesh);
      const per = 6.5 + ci * 0.8;
      anim.push(t => { const b = 0.5 + 0.5 * Math.sin(TAU * (t + ph + ci * 1.3) / per); halo.alpha = 0.05 + 0.07 * b; f.u.uT = t + ph * 3; f.u.uPulse = b; });
    });
    // янтарные лампы на ножных концах: горят ровно, изредка подмигивают
    R.foot.forEach(([x, y], k) => {
      const s = sprite(T.glow, x + ox, y + oy, 90, 90, 0xffa040), per = 11 + 3 * k;
      root.addChild(s);
      anim.push(t => { const tt = (t + ph * 2 + k * 4) % per; s.alpha = tt < 0.12 ? 0.05 : 0.16 + 0.03 * Math.sin(t * 3 + k); });
    });
    // свечи
    R.candles.forEach(([x, y]) => {
      const n = wob(), n2 = wob(), s = sprite(T.glow, x + ox, y + oy, 150, 150, 0xffa24a), core = sprite(T.glow, x + ox, y + oy, 60, 60, 0xffdcae);
      root.addChild(s, core);
      anim.push(t => { const v = n(t), u = n2(t * 1.7); s.alpha = 0.08 + 0.24 * v; const k = 150 * (0.9 + 0.2 * v); s.width = k; s.height = k; core.alpha = 0.06 + 0.34 * u; });
    });
    // экраны когитатора: строка развёртки, экран дышит и изредка проваливается
    R.screens.forEach(([cx, cy, w, h], k) => {
      const x = cx + ox, y = cy + oy, s = sprite(T.line, x, y, w, 6, 0x6dff8a), band = sprite(T.line, x, y, w, 20, 0x58e0b0), dim = sprite(T.glow, x, y, w * 1.8, h * 1.6, 0x58e0b0);
      const off = sprite(PIXI.Texture.WHITE, x, y, w, h, 0x000000, false); off.alpha = 0;
      root.addChild(dim, off, band, s);
      const per = rnd(6, 11), p0 = rnd(0, 10);
      anim.push(t => { const p = ((t + 0.37 * k + ph) / 1.7) % 1, o = (p - 0.5) * (h - 4); s.y = y + o; band.y = y + o; s.alpha = 0.55; band.alpha = 0.2;
        dim.alpha = 0.06 + 0.06 * Math.sin(TAU * t * 2.3 + k); const tt = (t + p0) % per; off.alpha = tt < 0.07 || (tt > 0.16 && tt < 0.2) ? 0.55 : 0; });
    });
    // линза черепа: зелёный огонёк медленно мигает; если герой ближе двух клеток — краснеет и пульсирует
    {
      const [lx, ly] = R.lens, x = lx + ox, y = ly + oy, g = sprite(T.glow, x, y, 70, 70, 0x5dff7a), r = sprite(T.glow, x, y, 110, 110, 0xff2a18), rc = sprite(T.glow, x, y, 34, 34, 0xffd0c0);
      r.alpha = 0; rc.alpha = 0; root.addChild(g, r, rc); let red = 0;
      anim.push((t, dt) => {
        const near = heroes().some(k => Math.hypot(k.center.x - x, k.center.y - y) < LENS_NEAR);
        red += ((near ? 1 : 0) - red) * Math.min(1, dt * 4);
        const blink = (t + ph) % 3.2 < 0.18 ? 0.1 : 1;
        g.alpha = (1 - red) * (0.2 + 0.12 * Math.sin(TAU * t / 2.1)) * blink;
        const pr = 0.6 + 0.4 * Math.sin(TAU * t * 1.6); r.alpha = red * 0.5 * pr; rc.alpha = red * 0.7 * pr;
      });
    }
    // барахлящая люмен-полоса: гаснет сериями, вокруг темнеет
    {
      const st = R.strips.at(FAULTY[ri % FAULTY.length]);
      if (st) {
        const [cx, cy, w, h] = st, strip = sprite(T.bar, cx + ox, cy + oy, w * 2.2, h * 1.04, 0x000000, false), halo = sprite(T.glow, cx + ox, cy + oy, 320, h * 1.5, 0x000000, false);
        strip.alpha = 0; halo.alpha = 0; root.addChild(halo, strip);
        const pat = [0.4, 1, 0.3, 0.6, 0.15, 1, 0.5, 0.25, 1], loop = 13 + ri * 2, t0 = 2 + ph;
        anim.push(t => { const k = Math.floor(((t % loop) - t0) / 0.06), lvl = k >= 0 && k < pat.length ? pat[k] : 1; strip.alpha = Math.min(0.92, 1.1 * (1 - lvl)); halo.alpha = 0.4 * (1 - lvl); });
      }
    }
    // клапаны у ближней стены травят пар раз в несколько секунд
    R.steam.forEach(([x, y], k) => {
      const c = cloud(root, T, 0xe8ecef), per = 7 + ri; let was = false;
      anim.push((t, dt) => {
        const tt = (t + ph * 1.7 + k) % per, on = tt < 1.1;
        if (on) { const n = Math.random() < dt * 14 ? 1 : 0; for (let i = 0; i < n; i++) c.emit(x + ox + rnd(-10, 10), y + oy + rnd(-10, 10), rnd(-150, -60), rnd(-120, -40), 50, rnd(200, 320), rnd(1.6, 2.6), rnd(0.10, 0.17)); }
        was = on; c.step(dt);
      });
    });
  });
  // переходы между склепами: дымка медленно тянется через проход
  CRYPT.passes.forEach((P, k) => {
    const c = cloud(root, T, 0xc9d2da); let acc = 0;
    for (let i = 0; i < 6; i++) c.emit(P.x + ox + rnd(-P.w / 2, P.w / 2), P.y + oy + rnd(-P.h / 2, P.h / 2), rnd(-25, 25), rnd(-6, 6), 160, rnd(260, 380), rnd(4, 7), rnd(0.05, 0.09));
    anim.push((t, dt) => { acc += dt * 1.1; while (acc >= 1) { acc -= 1; const dir = (k % 2 ? -1 : 1) * (rnd(0, 1) < 0.7 ? 1 : -1);
      c.emit(P.x + ox - dir * P.w / 2, P.y + oy + rnd(-P.h / 2.4, P.h / 2.4), dir * rnd(30, 60), rnd(-8, 8), 140, rnd(260, 380), rnd(5, 8), rnd(0.05, 0.09)); }
      c.step(dt); });
  });
  // проём в ближней стене средней комнаты: в него тянет дымку
  if (CRYPT.door) {
    const D = CRYPT.door, c = cloud(root, T, 0xc9d2da); let acc = 0;
    anim.push((t, dt) => { acc += dt * 0.9; while (acc >= 1) { acc -= 1; c.emit(D.x + ox + rnd(-D.w / 2, D.w / 2), D.y + oy - rnd(120, 260), rnd(-10, 10), rnd(25, 50), 120, rnd(200, 300), rnd(4, 6), rnd(0.05, 0.08)); } c.step(dt); });
  }
  // куски стены над проходами: тайлы над жетонами тают, когда рядом герой
  const lintels = list(scene.tiles).filter(x => role(x).startsWith("lintel")).map(doc => ({ doc, a: 1 }));
  if (lintels.length) anim.push((t, dt) => {
    const toks = heroes();
    for (const L of lintels) {
      const dd = L.doc, x = dd.x, y = dd.y, w = dd.width, h = dd.height;
      const near = toks.some(k => { const c = k.center; return Math.hypot(Math.max(x - c.x, 0, c.x - x - w), Math.max(y - c.y, 0, c.y - y - h)) < NEAR; });
      L.a += ((near ? 0 : 1) - L.a) * Math.min(1, dt * 6);
      const mesh = dd.object?.mesh ?? canvas.tiles?.get?.(dd.id)?.mesh; if (mesh) mesh.alpha = L.a * (dd.alpha ?? 1);
    }
  });
  let t = 0;
  const tick = () => { const dt = Math.min(0.1, (canvas.app.ticker.deltaMS || 16.7) / 1000); t += dt; for (const f of anim) f(t, dt); };
  canvas.primary.addChild(root); canvas.primary.sortDirty = true;
  canvas.app.ticker.add(tick);
  fx = { sceneId: scene.id, root, tick, tex: T, key: keyOf(scene) };
}

const keyOf = scene => list(scene.tiles).map(x => `${role(x)}:${x.hidden ? 0 : 1}`).join(",");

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
    const want = !!scene && isCrypts(scene) && !!canvas.primary && !!globalThis.PIXI;
    if (!want) return destroy();
    if (fx && fx.sceneId === scene.id && fx.root.parent && fx.key === keyOf(scene)) return;
    destroy(); build(scene);
  } catch (e) { console.error(`${MOD} | живые эффекты склепов`, e); destroy(); }
}
export const active = () => !!fx;
