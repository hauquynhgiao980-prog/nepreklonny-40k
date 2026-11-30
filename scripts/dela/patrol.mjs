// Сервиторы тюремного блока: семь жетонов ходят каждый своим маршрутом.
// I–V обслуживают камеры со стазисом, VI и VII обходят пульты в коридоре.
// Водит их один мастер (ведущий): у остальных токены двигаются как от любой правки. Кнопка в пульте — включить / выключить.
import * as S from "./state.mjs";
import { h } from "./ui.mjs";

const MOD = S.MOD, KEY = "patrol", CAST = "servitor";
const T1 = `modules/${MOD}/icons/gen/act1/`;
export const ACTOR = "Сервитор блока";
const SPEED = 1.1;                 // клеток в секунду: сервитор шаркает
const SCALE = 1.1;                 // арт чуть шире клетки, как решено с мастером
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

// ---------------------------------------------------------------- маршруты: сцена 7530×4048, клетка 200
const MAP_H = 4048, CELL_X = [870, 2465, 4059, 5654];       // левые края артов камер; нижний ряд — зеркало верхнего
/** Точка из координат камеры I → камера n (1–8). Поворот на паузе зеркалится вместе с камерой. */
const P = (n, x, y, face) => ({ p: [x + CELL_X[(n - 1) % 4] - CELL_X[0], n >= 5 ? MAP_H - y : y], face: n >= 5 ? (540 - face) % 360 : face });
// в камере: когитатор, ниша со свечами, площадка у лестницы, изножье саркофага. Поворот: 0 — вниз, 90 — влево, 180 — вверх
const CELL_ROUTE = [[1310, 690, 180, [6, 10]], [1330, 930, 90, [4, 7]], [1600, 1040, 0, [2, 4]], [1790, 955, 180, [5, 9]]];
const cellRoute = n => CELL_ROUTE.map(([x, y, face, wait]) => ({ ...P(n, x, y, face), wait }));
const hall = pts => pts.map(([x, y, face, wait]) => ({ p: [x, y], face, wait }));
export const ROUTES = [
  cellRoute(1), cellRoute(2), cellRoute(3), cellRoute(4), cellRoute(5),
  // коридор, западная половина: пульты у дверей II/VI и I/V
  hall([[2864, 2235, 0, [5, 9]], [2864, 1815, 180, [3, 5]], [1269, 1815, 180, [5, 9]], [1268, 2235, 0, [5, 9]]]),
  // коридор, восточная половина: пульты у дверей III/VII и IV/VIII
  hall([[4456, 1815, 180, [5, 9]], [6051, 1815, 180, [5, 9]], [6049, 2235, 0, [5, 9]], [4459, 2235, 0, [3, 5]]]),
];
const START = [0, 1, 3, 0, 2, 0, 3];                        // с какой точки маршрута начинает каждый: чтобы не ходили в ногу
// жетоны: четыре разных арта, V–VII — зеркальные копии первых трёх
const FACE = [1, 2, 3, 4, 1, 2, 3], MIRROR = [false, false, false, false, true, true, true];
// портреты в листе: с ключом и кистью — у нечётных, с двумя клешнями — у чётных
export const PORTRAIT = [`${T1}servitor_a.webp`, `${T1}servitor_b.webp`];

const cellsScene = () => game.scenes.find(s => s.flags?.[MOD]?.scene === "cells");
const newMap = scene => (scene?.width || 0) > 6000;
export const isOn = scene => !!scene?.flags?.[MOD]?.[KEY]?.on;
export const tokensOf = scene => (scene?.tokens?.contents ?? [...(scene?.tokens ?? [])]).filter(t => t.flags?.[MOD]?.cast === CAST)
  .sort((a, b) => (a.flags[MOD].n ?? 0) - (b.flags[MOD].n ?? 0));
const lead = () => { const g = game.users.activeGM; return !!game.user?.isGM && (!g || g.id === game.user.id); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const norm = a => ((a % 360) + 360) % 360;

// ---------------------------------------------------------------- актёр и жетоны
async function actor() {
  const have = game.actors.find(a => a.flags?.[MOD]?.cast === CAST) ?? game.actors.find(a => a.name === ACTOR); if (have) return have;
  let folder = game.folders.find(f => f.type === "Actor" && f.name === "Акт I — персонажи мастера");
  folder ??= await Folder.create({ name: "Акт I — персонажи мастера", type: "Actor", color: "#3a0f3a" });
  const ab = v => ({ value: v });
  return Actor.create({ name: ACTOR, type: "npc", img: PORTRAIT[0], folder: folder.id,
    system: {
      abilities: { str: ab(15), dex: ab(8), con: ab(15), int: ab(3), wis: ab(8), cha: ab(1) },
      attributes: { hp: { value: 22, max: 22, formula: "3d8 + 9" }, ac: { calc: "flat", flat: 13 }, movement: { walk: "20", units: "ft" } },
      details: { cr: 0.5, alignment: "Без мировоззрения", type: { value: "construct", subtype: "сервитор" },
        biography: { value: "<p>Сервитор блока 12-Т: плоть осуждённого, железо и один протокол. Обслуживает стазис-камеры и пульты коридора. На героев не нападает; при пожарной тревоге ведёт их в ниши.</p>" } },
      traits: { size: "med" },
    },
    prototypeToken: { name: "Сервитор", displayName: 20, actorLink: false, disposition: 0, width: 1, height: 1, lockRotation: false,
      texture: { src: `${T1}token_servitor_1.webp`, scaleX: SCALE, scaleY: SCALE }, displayBars: 0 },
    flags: { [MOD]: { cast: CAST } } });
}

/** Данные токена сервитора n (0–6) на его посту. */
export function tokenData(scene, n, base = {}) {
  const gs = scene.grid?.size || 200, w = ROUTES[n][START[n]];
  return { ...base, name: `Сервитор ${ROMAN[n]}`, x: Math.round(w.p[0] - gs / 2), y: Math.round(w.p[1] - gs / 2), rotation: w.face,
    width: 1, height: 1, hidden: false, lockRotation: false, disposition: 0, displayName: 20, displayBars: 0,
    delta: { ...(base.delta || {}), img: PORTRAIT[n % 2] },
    texture: { ...(base.texture || {}), src: `${T1}token_servitor_${FACE[n]}.webp`, scaleX: MIRROR[n] ? -SCALE : SCALE, scaleY: SCALE },
    flags: { ...(base.flags || {}), [MOD]: { ...(base.flags?.[MOD] || {}), cast: CAST, n } } };
}

/** Поставить недостающие жетоны на посты. Возвращает все семь. */
export async function ensure(scene) {
  const have = new Set(tokensOf(scene).map(t => t.flags[MOD].n));
  const miss = ROUTES.map((_, n) => n).filter(n => !have.has(n));
  if (miss.length) {
    const a = await actor(), docs = [];
    for (const n of miss) docs.push(tokenData(scene, n, (await a.getTokenDocument({ x: 0, y: 0 })).toObject()));
    await scene.createEmbeddedDocuments("Token", docs);
  }
  return tokensOf(scene);
}

// ---------------------------------------------------------------- обход
let gen = 0, running = null;       // поколение циклов и id сцены, на которой они идут

async function turn(doc, to) {
  const cur = doc.rotation || 0, d = ((norm(to) - norm(cur) + 540) % 360) - 180;
  if (Math.abs(d) < 3) return;
  await doc.update({ rotation: cur + d }, { animation: { duration: 450 }, animate: true });
  await sleep(480);
}

async function walker(sid, tid, n, my) {
  const route = ROUTES[n];
  const scene0 = game.scenes.get(sid), d0 = scene0?.tokens.get(tid); if (!d0) return;
  const gs = scene0.grid?.size || 200, half = ((d0.width || 1) * gs) / 2;
  // с ближайшей точки маршрута: после паузы или перезагрузки сервитор продолжает оттуда, где стоит
  let i = 0, best = Infinity;
  route.forEach((w, k) => { const dd = Math.hypot(w.p[0] - half - d0.x, w.p[1] - half - d0.y); if (dd < best) { best = dd; i = k; } });
  if (best < 12) i = (i + 1) % route.length;
  await sleep(rand(200, 3500));
  while (my === gen) {
    const doc = game.scenes.get(sid)?.tokens.get(tid); if (!doc) return;
    const w = route[i], x = Math.round(w.p[0] - half), y = Math.round(w.p[1] - half), dist = Math.hypot(x - doc.x, y - doc.y);
    try {
      if (dist > 6) {
        await turn(doc, Math.atan2(y - doc.y, x - doc.x) * 180 / Math.PI - 90); if (my !== gen) return;
        const ms = Math.round(dist / (SPEED * gs) * 1000);
        await doc.update({ x, y }, { animation: { duration: ms }, animate: true });
        await sleep(ms + 150); if (my !== gen) return;
      }
      await turn(doc, w.face);
    } catch (e) { console.warn(`${MOD} | сервитор ${ROMAN[n]}`, e); await sleep(2000); }
    await sleep(rand(w.wait[0], w.wait[1]) * 1000);
    i = (i + 1) % route.length;
  }
}

/** Запустить или остановить циклы под то, что записано в сцене. Зовётся при загрузке, смене сцены и правке флага. */
export function sync() {
  const scene = cellsScene();
  const want = !!scene && isOn(scene) && newMap(scene) && lead() && (scene.active || globalThis.canvas?.scene?.id === scene.id);
  if (!want) { if (running) { gen++; running = null; } return; }
  if (running === scene.id) return;
  running = scene.id; const my = ++gen;
  for (const t of tokensOf(scene)) { const n = t.flags[MOD].n; if (ROUTES[n]) walker(scene.id, t.id, n, my); }
}

/** Включить или выключить сервиторов. Первое включение ставит жетоны на посты. */
export async function toggle(scene, on) {
  if (!game.user.isGM) return;
  scene ??= cellsScene();
  if (!scene) return ui.notifications.warn("В мире нет сцены «0. Тюремный блок»: импортируйте акт I.");
  if (!newMap(scene)) return ui.notifications.warn("Маршруты сервиторов рассчитаны на новую карту блока (7530×4048).");
  on ??= !isOn(scene);
  if (on) await ensure(scene);
  await scene.update({ [`flags.${MOD}.${KEY}`]: { on: !!on } });
  if (running) { gen++; running = null; }          // жетоны могли появиться только что: циклы собрать заново
  sync();
  ui.notifications.info(on ? "Сервиторы включены: расходятся по маршрутам." : "Сервиторы выключены: замирают там, где стоят.");
}

/** Сброс игры: сервиторы выключены и стоят на постах. */
export async function resetScene(scene) {
  if (!newMap(scene)) return false;
  const toks = tokensOf(scene); if (!toks.length && !isOn(scene)) return false;
  if (isOn(scene)) await scene.update({ [`flags.${MOD}.${KEY}`]: { on: false } });
  if (running) { gen++; running = null; }
  const upd = toks.map(t => { const d = tokenData(scene, t.flags[MOD].n); return { _id: t.id, x: d.x, y: d.y, rotation: d.rotation }; })
    .filter((u, k) => u.x !== toks[k].x || u.y !== toks[k].y || u.rotation !== toks[k].rotation);
  if (upd.length) await scene.updateEmbeddedDocuments("Token", upd, { animate: false, teleport: true });
  return true;
}

/** Строка кнопок для пульта (блок «Сервиторы»). */
export function patrolRow(rerender) {
  const scene = cellsScene(), on = isOn(scene), ok = !!scene && newMap(scene);
  const click = want => async ev => {
    const b = ev.currentTarget; b.disabled = true;
    try { await toggle(scene, want); } catch (err) { console.error(err); ui.notifications.error(err.message); }
    rerender();
  };
  return h("div.nk-g-row", {},
    h("div.nk-g-lab", {}, "ОБХОД"),
    h("button", { class: `nk-btn ${on ? "on" : ""}`, "data-patrol": "on", disabled: !ok || on, title: "Семь сервиторов расходятся по маршрутам: пятеро в камерах I–V, двое по пультам коридора. Первое нажатие ставит жетоны на карту.", onclick: click(true) },
      on ? "СЕРВИТОРЫ ХОДЯТ ✓" : "ВКЛЮЧИТЬ СЕРВИТОРОВ"),
    h("button", { class: "nk-btn", "data-patrol": "off", disabled: !ok || !on, title: "Сервиторы замирают там, где стоят. Жетоны остаются на карте.", onclick: click(false) }, "ВЫКЛЮЧИТЬ СЕРВИТОРОВ"),
    ok ? null : h("span.nk-g-hint", {}, scene ? "Нужна новая карта блока." : "Этой сцены нет в мире."));
}
