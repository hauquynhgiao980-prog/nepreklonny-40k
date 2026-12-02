// Тюремный блок: «Удар» и часы сцены.
// Обломок прошивает борт и входит в камеру 4, из вентиляции идёт дым, за восточной гермодверью стучит надзиратель Осий Градд.
// Состояние лежит во флагах сцены: { step: 0–4, osiy: "" | "in" | "fast" }. Меняет его только мастер; у игроков — вспышка, тряска, звук и стук.
import * as S from "./state.mjs";
import { h } from "./ui.mjs";
import { sendLine } from "./nudge.mjs";

const MOD = S.MOD, KEY = "impact";
const T1 = `modules/${MOD}/icons/gen/act1/`;
export const OSIY = "Осий Градд";
const DOOR = { OPEN: 1, LOCKED: 2 };
// геометрия блока. Новая карта — 7530×4048, клетка 200; прежняя — 4608×3072, клетка 128 (если в мире осталась старая сцена).
//  d4, d8 — середины дверей камер 4 и 8, они напротив друг друга; clear — западнее этой линии дыма пока нет (с третьего шага он везде);
//  osiy — где встаёт спасённый; in4 — кто «внутри камеры 4»; out4 — куда выводить из неё; doors — отрезки дверей, если стены ставили руками
const GEO_NEW = { d4: [6395, 1699], d8: [6395, 2349], clear: { 1: 5600, 2: 4000 }, osiy: [6700, 2100], in4: x => x.cy < 1699 && x.cx > 5654, out4: [6200, 1800],
  doors: { cell4: [6184, 1699, 6606, 1699], cell8: [6184, 2349, 6606, 2349], exitR: [6923, 1889, 6923, 2166] } };
const GEO_OLD = { d4: [4036, 1184], d8: [4033, 1900], clear: { 1: 3400, 2: 2304 }, osiy: [4290, 1600], in4: x => x.cy < 1184 && x.cx > 3480, out4: [3968, 1280],
  doors: { cell4: [3854, 1184, 4218, 1184], cell8: [3844, 1900, 4222, 1900], exitR: [4513, 1370, 4513, 1833] } };
const isNew = scene => (scene?.width || 0) > 6000;
const geo = scene => isNew(scene) ? GEO_NEW : GEO_OLD;
const REGION = "smoke-clear";
// живая карта: спокойная петля, ролик удара, аварийная петля — тайл во всю сцену поверх статичного фона
const MAPS = `modules/${MOD}/maps/01_prison_block/`;
const STAGE = { calm: "prison_ambient_3764x2024.mp4", hit: "prison_hit_3764x2024.mp4", alarm: "prison_hit_loop_3764x2024.mp4" };
const HIT_MS = 9700;                              // ролик удара — 10 с; аварийная петля ложится поверх чуть раньше конца

export const stateOf = scene => ({ step: 0, osiy: "", ...(scene?.flags?.[MOD]?.[KEY] || {}) });
const cellsScene = () => game.scenes.find(s => s.flags?.[MOD]?.scene === "cells");
// двери блока: по роли из разметки, а если стены ставили руками — по месту на карте
const nearSeg = (a, b) => { const d = (p, q) => Math.max(...p.map((v, i) => Math.abs(v - q[i]))); return d(a, b) <= 40 || d(a, [b[2], b[3], b[0], b[1]]) <= 40; };
const isDoor = (w, role) => !!w?.door && (w.flags?.[MOD]?.role ? w.flags[MOD].role === role : nearSeg(w.c ?? [], geo(w.parent).doors[role]));
const wallOf = (scene, role) => (scene.walls?.contents ?? [...(scene.walls ?? [])]).find(w => isDoor(w, role));
const hasFog = () => !!globalThis.CONFIG?.weatherEffects?.fog;
const canSuppress = () => !!globalThis.CONFIG?.RegionBehavior?.dataModels?.suppressWeather;
const gmIds = () => game.users.filter(u => u.isGM).map(u => u.id);
const gmNote = html => ChatMessage.create({ content: `<div class="nk-note-chat"><b>Тюремный блок</b>${html}</div>`, whisper: gmIds(), speaker: { alias: "Непреклонный" } });
const confirm = (title, content) => foundry.applications.api.DialogV2.confirm({ window: { title }, content });

/** Что сейчас в блоке — одной строкой, для пульта. */
export function label(scene) {
  const st = stateOf(scene);
  if (st.osiy === "fast") return "воздух ушёл в пробоину, Осий внутри";
  const clock = ["до удара", "удар был, Осий стучит", "дым на востоке", "дым везде", "тишина: Осий не стучит"][st.step] ?? "до удара";
  return st.osiy === "in" ? `${clock.replace(", Осий стучит", "")}, Осий внутри` : clock;
}

// ---------------------------------------------------------------- мир: двери, дым, фишка надзирателя
function heroTokens(scene) {
  const ids = new Set(Object.values(S.get().roster || {})), gs = scene.grid?.size || 128;
  return (scene.tokens?.contents ?? [...(scene.tokens ?? [])]).filter(t => ids.has(t.actorId))
    .map(t => ({ t, cx: t.x + ((t.width || 1) * gs) / 2, cy: t.y + ((t.height || 1) * gs) / 2 }));
}

/** Кто остался в камере 4, выходит в коридор до того, как дверь упадёт: внутри никого не запирает. */
async function evacuate(scene) {
  const G = geo(scene), gs = scene.grid?.size || 128, inside = heroTokens(scene).filter(G.in4);
  if (!inside.length) return [];
  const upd = inside.map((x, i) => ({ _id: x.t.id, x: G.out4[0] - i * gs, y: G.out4[1] }));
  await scene.updateEmbeddedDocuments("Token", upd, { animate: false, teleport: true });
  return inside.map(x => x.t.name);
}
const nearDoors = scene => { const G = geo(scene), near = 2.5 * (scene.grid?.size || 128);       // «стоял у двери»: две с половиной клетки
  return heroTokens(scene).filter(x => [G.d4, G.d8].some(d => Math.hypot(x.cx - d[0], x.cy - d[1]) <= near)).map(x => x.t.name); };

// Окно гермодвери. Про человека за дверью мастер после удара не рассказывает: все слышат и видят только стук.
// Кто подошёл по коридору к двери на три клетки, тому окно прозрачно (так же настроена сама стена) — и только тогда читается «Человек в окне».
const WINDOW_CELLS = 3, WIN = "window";       // флаг сцены window: 1 — кто-то уже видел Осия в окне, 2 — Исповедник получил свою строку
const CONF_LINE = "Это он. Старый надзиратель, который исповедовался тебе перед стазисом. Шлюпка на шесть мест — его. И он тебя узнал.";
const hatch = scene => wallOf(scene, "exitR")?.c ?? geo(scene).doors.exitR;
function atWindow(scene) {
  const G = geo(scene), c = hatch(scene), lim = WINDOW_CELLS * (scene.grid?.size || 128);
  const x0 = Math.min(c[0], c[2]), ya = Math.min(c[1], c[3]), yb = Math.max(c[1], c[3]);
  return heroTokens(scene).filter(x => x.cx < x0 && x.cy >= G.d4[1] && x.cy <= G.d8[1]
    && Math.hypot(x0 - x.cx, x.cy < ya ? ya - x.cy : x.cy > yb ? x.cy - yb : 0) <= lim);
}
let winBusy = false;
/** Герой подошёл к окну: мастеру — подсказка читать «Человек в окне», Исповеднику — личная строка. Каждое — один раз за удар. */
export async function watchWindow(scene) {
  if (!game.user?.isGM || winBusy) return;
  const lead = game.users.activeGM; if (lead && lead.id !== game.user.id) return;
  scene ??= cellsScene(); if (scene?.flags?.[MOD]?.scene !== "cells") return;
  const st = stateOf(scene); if (!(st.step >= 1 && st.step <= 3 && !st.osiy)) return;
  let bits = Number(scene.flags?.[MOD]?.[WIN]) || 0; if (bits === 3) return;
  const near = atWindow(scene); if (!near.length) return;
  winBusy = true;
  try {
    const heroes = S.get().heroes || {}, conf = near.find(x => heroes[x.t.actorId]?.cls === "ispovednik"), first = !(bits & 1);
    let told = null;
    if (conf && !(bits & 2)) { told = (await sendLine("ispovednik", CONF_LINE)) || conf.t.name; bits |= 2; }
    bits |= 1;
    await scene.update({ [`flags.${MOD}.${WIN}`]: bits });
    if (first) await gmNote(`<p><b>У окна гермодвери: ${near.map(x => x.t.name).join(", ")}.</b> Окно прозрачно с трёх клеток: они видят человека за стеклом. Читайте «Человек в окне» тем, кто подошёл.</p>`
      + (bits & 2 ? "" : `<p>Исповедника у окна нет. Его строка уйдёт сама, когда он подойдёт. Не идёт — старик складывает ладони, как на исповеди, и ищет кого-то глазами.</p>`));
    if (told) await gmNote(`<p><b>${told} узнаёт надзирателя.</b> Личная строка ушла. Скажите всем: старик замер и прижал ладонь к стеклу напротив Исповедника.</p>`);
  } finally { winBusy = false; }
}
/** Жетон героя сдвинулся — проверить окно. */
export function onToken(doc, change) {
  if (!change || (!("x" in change) && !("y" in change))) return;
  watchWindow(doc?.parent).catch(e => console.error(`${MOD} | окно гермодвери`, e));
}

async function smokeRegion(scene, line) {
  const old = (scene.regions?.contents ?? [...(scene.regions ?? [])]).filter(r => r.flags?.[MOD]?.role === REGION);
  const want = !!line && canSuppress();
  if (want && old.length === 1 && old[0].flags[MOD].line === line) return;
  if (old.length) await scene.deleteEmbeddedDocuments("Region", old.map(r => r.id));
  if (!want) return;
  const H = scene.height || 3072;
  await scene.createEmbeddedDocuments("Region", [{ name: "Сюда дым ещё не дошёл", color: "#6b6b6b", visibility: 0, locked: true,
    shapes: [{ type: "polygon", points: [0, 0, line, 0, line, H, 0, H], hole: false }],
    behaviors: [{ name: "Без дыма", type: "suppressWeather", system: {}, disabled: false }],
    flags: { [MOD]: { role: REGION, line } } }]);
}

async function osiyActor() {
  const have = game.actors.find(a => a.name === OSIY); if (have) return have;
  let folder = game.folders.find(f => f.type === "Actor" && f.name === "Акт I — персонажи мастера");
  folder ??= await Folder.create({ name: "Акт I — персонажи мастера", type: "Actor", color: "#3a0f3a" });
  const ab = v => ({ value: v });
  return Actor.create({ name: OSIY, type: "npc", img: `${T1}osiy.webp`, folder: folder.id,
    system: {
      abilities: { str: ab(9), dex: ab(10), con: ab(11), int: ab(11), wis: ab(13), cha: ab(10) },
      attributes: { hp: { value: 9, max: 9, formula: "2d8" }, ac: { calc: "flat", flat: 10 }, movement: { walk: "25", units: "ft" } },
      details: { cr: 0, alignment: "Законно-нейтральный", type: { value: "humanoid", subtype: "человек" },
        biography: { value: "<p>Старший надзиратель яруса 12-Т. Тридцать лет сторожит особый груз. Годами чинил для себя шлюпку в кормовом ангаре К и по тревоге побежал к ней. В бою не участвует: прячется и ждёт.</p>" } },
      traits: { size: "med" },
    },
    prototypeToken: { name: OSIY, displayName: 20, actorLink: true, disposition: 0, width: 1, height: 1, lockRotation: true,
      texture: { src: `${T1}token_osiy.webp`, scaleX: 0.96, scaleY: 0.96 }, displayBars: 20, bar1: { attribute: "attributes.hp" } },
    flags: { [MOD]: { cast: "osiy" } } });
}

async function osiyToken(scene, show) {
  const toks = (scene.tokens?.contents ?? [...(scene.tokens ?? [])]).filter(t => t.flags?.[MOD]?.cast === "osiy");
  if (!toks.length) {
    if (!show) return;
    const actor = await osiyActor(), gs = scene.grid?.size || 128, at = geo(scene).osiy;
    const x = Math.round((at[0] - gs / 2) / gs) * gs, y = Math.round((at[1] - gs / 2) / gs) * gs;
    const td = (await actor.getTokenDocument({ x, y, hidden: false })).toObject();
    td.disposition = 0;
    td.flags = { ...(td.flags || {}), [MOD]: { ...(td.flags?.[MOD] || {}), cast: "osiy" } };
    await scene.createEmbeddedDocuments("Token", [td]);
    return;
  }
  const upd = toks.filter(t => !!t.hidden === show).map(t => ({ _id: t.id, hidden: !show }));
  if (upd.length) await scene.updateEmbeddedDocuments("Token", upd);
}

// ---------------------------------------------------------------- новая карта: живой тайл, свет, окно гермодвери
const list = c => c?.contents ?? [...(c ?? [])];
const stageTiles = scene => list(scene.tiles).filter(t => t.flags?.[MOD]?.role === "stage");
let stageT = null, hitAt = 0;

/** Тайл живой карты: hit — ролик удара (один раз), alarm — аварийная петля; calm — тайла нет, карта чёткая.
 *  Новый тайл кладётся поверх прежнего, прежний убирается, когда новый уже играет: карта не моргает. */
async function stage(scene, want) {
  const all = stageTiles(scene), top = all.reduce((a, t) => (!a || t.sort > a.sort ? t : a), null);
  if (want === "calm") {            // до удара большого видео нет: чёткая карта фоном и живые эффекты поверх (blockfx.mjs)
    if (all.length) await scene.deleteEmbeddedDocuments("Tile", all.map(t => t.id));
    return;
  }
  if (top?.flags?.[MOD]?.stage === want && all.length === 1) return;
  if (top?.flags?.[MOD]?.stage !== want) {
    await scene.createEmbeddedDocuments("Tile", [{ texture: { src: MAPS + STAGE[want] }, x: 0, y: 0, width: scene.width, height: scene.height,
      elevation: 0, sort: (top?.sort ?? 0) + 1, hidden: false, locked: true, alpha: 1,
      video: { loop: want !== "hit", autoplay: true, volume: 0 }, flags: { [MOD]: { role: "stage", stage: want } } }]);
  }
  const old = stageTiles(scene).filter(t => t.flags[MOD].stage !== want).map(t => t.id);
  if (old.length) setTimeout(() => { scene.deleteEmbeddedDocuments("Tile", old.filter(id => scene.tiles.get(id))).catch(e => console.warn(`${MOD} | тайл карты`, e)); }, 1500);
}

/** Обстановка под шаг часов: рёв пробоины, потоки воздуха в коридоре, окно гермодвери, тайл Осия.
 *  after — удар уже был; osiyOut — Осий жив и снаружи.
 *  Свет сцены удар не трогает (решено с мастером 01.12): лампы и свечи горят как до удара. Тумана на новой карте нет:
 *  он затемнял блок; вместо него — прозрачный тайл потоков воздуха к гермодвери и к двери камеры IV. */
async function dress(scene, st) {
  const after = st.step >= 1, osiyOut = after && st.step <= 3 && !st.osiy;
  const su = list(scene.sounds).filter(x => x.flags?.[MOD]?.role === "wind" && x.hidden === after).map(x => ({ _id: x.id, hidden: !after }));
  if (su.length) await scene.updateEmbeddedDocuments("AmbientSound", su);
  // гермодверь: пока Осий держится за люк, вблизи через окно видно отсек; до удара и после — глухая
  const wr = wallOf(scene, "exitR"), sight = osiyOut ? 30 : 20;
  if (wr && wr.sight !== sight) await scene.updateEmbeddedDocuments("Wall", [{ _id: wr.id, sight, threshold: { light: null, sight: osiyOut ? 15 : null, sound: null, attenuation: false } }]);
  const show = { osiy: osiyOut, air: after };
  for (const on of [true, false]) {          // показать и спрятать — разными правками: у показа ролик стартует с начала
    const tu = list(scene.tiles).filter(t => show[t.flags?.[MOD]?.role] === on && !!t.hidden === on).map(t => ({ _id: t.id, hidden: !on, "video.autoplay": on }));
    if (tu.length) await scene.updateEmbeddedDocuments("Tile", tu, { playVideo: on, offset: 0 });
  }
}

/** Ролик удара, за ним аварийная петля. Если мастер перезагрузился посреди ролика — петлю доставит apply(). */
async function playHit(scene) {
  clearTimeout(stageT); hitAt = Date.now();
  await stage(scene, "hit");
  stageT = setTimeout(() => { if (stateOf(scene).step >= 1) stage(scene, "alarm").catch(e => console.warn(`${MOD} | аварийная петля`, e)); }, HIT_MS);
}

/** Привести сцену к состоянию: дверь камеры 4 и окно в ней, дым, фишка надзирателя, флаг. hitNow — удар случился только что: сначала ролик. */
async function apply(scene, st, { hitNow = false } = {}) {
  if (isNew(scene)) {
    if (hitNow) await playHit(scene);
    else if (st.step >= 1 && Date.now() - hitAt < HIT_MS) { /* ролик удара ещё идёт: аварийную петлю положит таймер */ }
    else { clearTimeout(stageT); await stage(scene, st.step >= 1 ? "alarm" : "calm"); }
    await dress(scene, st);
  }
  // дверь камеры IV: после удара заперта, но в ней окно — вблизи (до трёх клеток) через него видно рану в камере; до удара дверь открыта
  const w4 = wallOf(scene, "cell4"), hit = st.step >= 1, ds = hit ? DOOR.LOCKED : DOOR.OPEN, s4 = hit ? 30 : 20;
  if (w4 && (w4.ds !== ds || w4.sight !== s4)) await scene.updateEmbeddedDocuments("Wall", [{ _id: w4.id, ds, sight: s4, threshold: { light: null, sight: hit ? 15 : null, sound: null, attenuation: false } }]);
  const smoke = st.step >= 1 && st.osiy !== "fast" && hasFog() && !isNew(scene);      // на новой карте вместо тумана — потоки воздуха
  const line = smoke ? geo(scene).clear[st.step] ?? null : null;
  const weather = smoke && (canSuppress() || st.step >= 3) ? "fog" : "";       // без области «без дыма» туман покрыл бы весь блок раньше времени
  await smokeRegion(scene, weather ? line : null);
  const data = { [`flags.${MOD}.${KEY}`]: { step: st.step, osiy: st.osiy || "" } };
  if (st.step < 1 && scene.flags?.[MOD]?.[WIN]) data[`flags.${MOD}.${WIN}`] = 0;      // блок как до удара: окно снова никто не видел
  if ((scene.weather || "") !== weather) data.weather = weather;
  await scene.update(data);
  await osiyToken(scene, !!st.osiy);
}

/** Сброс игры: блок как до удара. */
export async function resetScene(scene) {
  const st = stateOf(scene);
  const dirty = st.step || st.osiy || scene.weather || (scene.regions?.contents ?? [...(scene.regions ?? [])]).some(r => r.flags?.[MOD]?.role === REGION);
  if (!dirty) return false;
  await apply(scene, { step: 0, osiy: "" });
  return true;
}

// ---------------------------------------------------------------- шаги мастера
const emit = fx => { game.socket.emit(S.SOCKET, { t: "nk.impact", fx }); play(fx); };
const ready = scene => { if (!game.user.isGM) return null; scene ??= cellsScene(); if (!scene) ui.notifications.warn("В мире нет сцены «0. Тюремный блок»: импортируйте акт I."); return scene || null; };

/** Удар: обломок входит в камеру 4. Повтор — вернуть блок как до удара.
 *  cell8 — удар вызвала вскрытая камера 8: дым приходит вместе с ним, запаса у Осия нет. */
export async function hit(scene, { cell8 = false } = {}) {
  if (!(scene = ready(scene))) return;
  const st = stateOf(scene);
  if (st.step >= 1) {
    if (!(await confirm("Вернуть блок как до удара", "<p>Камера 4 откроется, дым уйдёт, Осий исчезнет из коридора. Часы вернутся к началу.</p>"))) return;
    await apply(scene, { step: 0, osiy: "" });
    return;
  }
  const out = await evacuate(scene);
  await apply(scene, { step: cell8 ? 2 : 1, osiy: "" }, { hitNow: true });
  emit("hit");
  const near = nearDoors(scene);
  await gmNote(`<p><b>Удар.</b> Камера 4 запечатана, из вентиляции идёт дым. С востока стук: ${cell8 ? "два удара, пауза, два удара" : "три удара, пауза, три удара"}. Его слышат все, а гермодверь на карте вздрагивает кольцами.</p>`
    + `<p>Про человека за дверью не говорите. Его увидит тот, кто подойдёт к гермодвери на три клетки: вам придёт подсказка, Исповеднику — личная строка.</p>`
    + `<p>${near.length ? `У дверей 4 и 8 стояли: <b>${near.join(", ")}</b>.` : "У дверей 4 и 8 никого не было."} Кто стоял там — Ловкость Сл 12, при провале 2к6 урона и сбит с ног.</p>`
    + (out.length ? `<p>Из камеры 4 в коридор выведены: ${out.join(", ")}.</p>` : "")
    + (cell8 ? `<p>Удар вызвала камера 8: <b>дым уже на востоке</b>. Забрать гранаты и любое долгое дело там — Телосложение Сл 12, при провале 1к6 и кашель. Запаса у Осия нет: два дела — и «Тишина». Следующее нажатие — «Дым везде».</p>`
      : `<p>Следующее нажатие, «Дым на востоке», — после первого долгого дела героев или затянувшегося спора.</p>`));
  await watchWindow(scene);
}

/** Дым на востоке (n = 2) и дым везде (n = 3). Повтор — шаг назад. */
export async function smoke(scene, n) {
  if (!(scene = ready(scene))) return;
  const st = stateOf(scene);
  if (st.step < 1) return ui.notifications.warn("Сначала «Удар».");
  if (st.step >= n) { await apply(scene, { ...st, step: n - 1 }); return; }
  await apply(scene, { ...st, step: n });
  emit(n === 2 ? "smoke" : "smokeall");
  await gmNote(n === 2
    ? `<p><b>Дым на востоке.</b> Любое долгое дело у камер 3, 4, 7, 8 и у гермодвери: Телосложение Сл 12. При провале 1к6 урона и кашель — помеха на проверки, пока герой не выйдет из блока.${st.osiy ? "" : " Стук реже: два удара, пауза, два удара."}</p>`
    : `<p><b>Дым везде.</b> Телосложение Сл 13 за каждое дело, при провале 1к6. Сервиторы включают пожарный протокол и ведут героев в ниши: вырваться — Атлетика Сл 12; Техножрец отменяет словом: Интеллект Сл 12 с преимуществом.${st.osiy ? "" : " Стук — один удар. Осию осталось одно нажатие."}</p>`);
  await watchWindow(scene);
}

/** Тишина: Осий перестаёт стучать. Повтор — шаг назад. */
export async function silence(scene) {
  if (!(scene = ready(scene))) return;
  const st = stateOf(scene);
  if (st.step < 1) return ui.notifications.warn("Сначала «Удар».");
  if (st.osiy) return ui.notifications.warn("Осий уже внутри: тишина ему не грозит.");
  if (st.step >= 4) { await apply(scene, { ...st, step: 3 }); return; }
  await apply(scene, { ...st, step: 4 });
  emit("silence");
  await gmNote(isNew(scene) ? `<p><b>Тишина.</b> Осий перестал стучать: руку сорвало со скобы, за стеклом пусто.</p>`
    : `<p><b>Тишина.</b> Осий перестал стучать. Его лицо остаётся в окне.</p>`);
}

/** Осий внутри: how = "in" — чисто, через заслонку; "fast" — открыли сразу, воздух блока ушёл в пробоину. Повтор — отменить. */
export async function rescue(scene, how) {
  if (!(scene = ready(scene))) return;
  const st = stateOf(scene);
  if (st.step < 1) return ui.notifications.warn("Сначала «Удар»: до него Осия в окне нет.");
  if (st.osiy === how) { await apply(scene, { ...st, osiy: "" }); return; }
  if (st.step >= 4 && !st.osiy) return ui.notifications.warn("Осий уже не стучит. Если нажали «Тишину» по ошибке — нажмите её ещё раз.");
  await apply(scene, { ...st, osiy: how });
  emit(how === "fast" ? "blow" : "in");
  await gmNote(how === "fast"
    ? `<p><b>Быстрый путь.</b> Воздух блока рвёт в пробоину. Все в блоке: Атлетика Сл 13, при провале 2к6 урона и сбит с ног. Дым уносит. Улетает всё незакреплённое; гранаты из камеры 8 тоже, если их ещё не забрали. Осий падает внутрь.</p>`
    : `<p><b>Осий внутри.</b> Из тамбура бьёт холод: кто стоял у двери — Телосложение Сл 12, при провале 1к6 урона холодом. Старик падает на решётку и долго кашляет.</p>`);
}

/** Камеру 8 вскрыли на карте: по сценарию удар приходит в эту секунду. Спрашиваем мастера. */
export async function onWall(w, change) {
  if (!game.user.isGM || change?.ds !== DOOR.OPEN || !isDoor(w, "cell8")) return;
  const scene = w.parent;
  if (scene?.flags?.[MOD]?.scene !== "cells" || stateOf(scene).step >= 1) return;
  const lead = game.users.activeGM; if (lead && lead.id !== game.user.id) return;
  const ok = await confirm("Камера 8 вскрыта", "<p>Дверь восьмой поддалась. По сценарию в эту секунду приходит <b>удар</b>: вспышка, тряска, камера 4 запечатана, с востока — стук в гермодверь.</p><p>Ударить сейчас?</p>");
  if (ok) await hit(scene, { cell8: true });
}

/** События блока для вкладок «Карты», «Сценарий» и «Зачитки». */
export const EVENTS = [
  { id: "Удар", label: "УДАР", hint: "Обломок входит в камеру 4: вспышка и тряска у всех, дверь камеры падает, идёт дым, с востока стук в три удара. Осия видит тот, кто подойдёт к гермодвери. Повтор — вернуть блок как до удара.",
    on: s => stateOf(s).step >= 1, run: s => hit(s) },
  { id: "Дым на востоке", label: "ДЫМ НА ВОСТОКЕ", hint: "Дым занимает камеры 3, 4, 7, 8 и гермодверь: долгое дело там — Телосложение Сл 12. Стук редеет до двух ударов. Повтор — шаг назад.",
    on: s => stateOf(s).step >= 2, run: s => smoke(s, 2) },
  { id: "Дым везде", label: "ДЫМ ВЕЗДЕ", hint: "Дым во всём блоке: Телосложение Сл 13 за каждое дело, сервиторы ведут героев в ниши. Стук — один удар. Повтор — шаг назад.",
    on: s => stateOf(s).step >= 3, run: s => smoke(s, 3) },
  { id: "Тишина", label: "ТИШИНА", hint: "Осий перестаёт стучать. Повтор — шаг назад.",
    on: s => stateOf(s).step >= 4 && !stateOf(s).osiy, run: s => silence(s) },
  { id: "Осий внутри", label: "ОСИЙ ВНУТРИ", hint: "Спасли чисто: заслонку закрыли, дверь открыли. Фишка Осия встаёт в коридоре, стук смолкает. Повтор — отменить.",
    on: s => stateOf(s).osiy === "in", run: s => rescue(s, "in") },
  { id: "Воздух рвёт", label: "ВОЗДУХ РВЁТ", hint: "Быстрый путь: дверь открыли при открытой заслонке. Рёв и тряска у всех, дым уносит, Осий внутри. Повтор — отменить.",
    on: s => stateOf(s).osiy === "fast", run: s => rescue(s, "fast") },
];

const NEXT = [
  "Удара ещё не было. Он приходит в ту секунду, когда поддалась дверь камеры 8. Если восьмую не тронули — нажмите сами под конец сцены.",
  "Удар был: камера 4 запечатана, с востока стук в три удара. Кто подойдёт к гермодвери, увидит Осия. Следующее нажатие — после первого долгого дела героев или затянувшегося спора.",
  "Дым на востоке: долгое дело у камер 3, 4, 7, 8 и у гермодвери — Телосложение Сл 12, при провале 1к6 и кашель. Стук в два удара.",
  "Дым везде: Телосложение Сл 13 за каждое дело. Сервиторы ведут героев в ниши. Стук в один удар: Осию осталось одно нажатие.",
  "Тишина. Осий перестал стучать.",
];

/** Блок «Удар · часы» во вкладке «Сценарий». */
export function impactTools(rerender) {
  const scene = cellsScene();
  if (!scene) return h("div.nk-g-tools", {}, h("div.nk-g-th", {}, "УДАР · ЧАСЫ БЛОКА"), h("div.nk-g-hint", {}, "Этой сцены нет в мире: импортируйте акт I."));
  const st = stateOf(scene);
  const btn = e => h("button", { class: `nk-btn ${e.on(scene) ? "on" : ""}`, "data-impact": e.id, title: e.hint,
    onclick: async ev => { const b = ev.currentTarget; b.disabled = true; try { await e.run(scene); } catch (err) { console.error(err); ui.notifications.error(err.message); } rerender(); } },
    e.on(scene) ? `${e.label} ✓` : e.label);
  const now = st.osiy === "fast" ? "Осий внутри. Воздух блока ушёл в пробоину, дым унесло. Героям пора на запад."
    : st.osiy === "in" ? `Осий внутри, спасён чисто. ${st.step >= 3 ? "Дым везде: пора на запад." : "Дым идёт дальше своим чередом."}` : NEXT[st.step];
  return h("div.nk-g-tools", {},
    h("div.nk-g-th", {}, "УДАР · ЧАСЫ БЛОКА"),
    h("div.nk-g-row", {}, h("div.nk-g-lab", {}, "ЧАСЫ"), EVENTS.slice(0, 4).map(btn)),
    h("div.nk-g-row", {}, h("div.nk-g-lab", {}, "ОСИЙ"), EVENTS.slice(4).map(btn)),
    h("div.nk-g-small", { "data-impact-now": String(st.step) }, `Сейчас: ${now}`),
    h("div.nk-g-small", {}, "Нажатия идут по порядку, повтор возвращает шаг назад. Вспышку, тряску и звук видят и слышат все игроки. Броски мастер объявляет голосом: кому и что — приходит вам в чат шёпотом."));
}

// ---------------------------------------------------------------- у всех: вспышка, тряска, звук, стук
let AC = null, quietUntil = 0, knockT = null;
function ctx() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch { AC = null; } return AC; }
function vol() { let v = 0.7; try { const iv = Number(game.settings.get("core", "globalInterfaceVolume")); if (Number.isFinite(iv)) v *= iv; } catch { /* нет */ } return v; }

const KNOCK_AT = [0, 0.34, 0.68];
function sound(kind, n = 3) {
  const c = ctx(); if (!c) return;
  const t0 = c.currentTime + 0.03, out = c.createGain(); out.gain.value = vol(); out.connect(c.destination);
  const noise = (at, d, type, f0, f1, a, q = 0.8) => {
    const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * d)), c.sampleRate), x = b.getChannelData(0);
    for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t0 + at); fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + at + d);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(a, t0 + at + Math.min(0.05, d * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + d);
    s.connect(fl); fl.connect(g); g.connect(out); s.start(t0 + at); s.stop(t0 + at + d + 0.05);
  };
  const tone = (at, d, type, f0, f1, a, attack = 0.008) => {
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0 + at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + at + d);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(a, t0 + at + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + d);
    o.connect(g); g.connect(out); o.start(t0 + at); o.stop(t0 + at + d + 0.05);
  };
  const knock = (at, a) => { noise(at, 0.09, "bandpass", 190, 150, a, 2.5); tone(at, 0.14, "sine", 118, 84, a * 0.9, 0.004); };
  if (kind === "hit") {
    tone(0, 2.2, "sine", 62, 24, 0.95, 0.01); noise(0, 1.5, "lowpass", 900, 90, 0.8); noise(0.05, 0.5, "bandpass", 2600, 700, 0.3, 0.6);
    tone(0.5, 4.2, "sawtooth", 74, 46, 0.11, 0.6); tone(0.9, 3.6, "sawtooth", 111, 63, 0.06, 0.8);          // корпус стонет
    for (let i = 0; i < 9; i++) noise(0.4 + Math.random() * 3.6, 0.05, "bandpass", 3000 + Math.random() * 4000, 2000, 0.07, 6);   // сыплется мелочь
    noise(6.1, 0.35, "lowpass", 260, 70, 0.7); tone(6.1, 0.4, "sine", 70, 38, 0.6, 0.004);                    // гравитация вернулась: всё падает разом
    [6.9, 7.12, 7.34].forEach(at => tone(at, 0.09, "square", 1760, 1760, 0.07, 0.003));                      // ошейники пищат хором
  } else if (kind === "knock") { KNOCK_AT.slice(0, n).forEach((at, i) => knock(at, 0.3 - i * 0.03)); }
  else if (kind === "silence") { knock(0, 0.22); knock(1.1, 0.13); }
  else if (kind === "smoke") { noise(0, 3.2, "bandpass", 5200, 3800, 0.1, 0.5); noise(0.4, 2.4, "highpass", 6000, 7000, 0.04); }
  else if (kind === "smokeall") { noise(0, 4, "bandpass", 4600, 3000, 0.13, 0.5); [1.2, 1.5, 1.8].forEach(at => tone(at, 0.12, "square", 440, 430, 0.04)); }
  else if (kind === "blow") {
    noise(0, 5.2, "lowpass", 300, 1700, 0.85, 0.7); noise(0.2, 4.6, "bandpass", 900, 2600, 0.3, 0.5); tone(0, 1.2, "sine", 58, 30, 0.6);
    noise(5.1, 0.4, "lowpass", 300, 80, 0.7); tone(5.1, 0.35, "sine", 80, 40, 0.5, 0.004);                   // дверь захлопнулась
  } else if (kind === "in") {
    [0, 0.45, 0.9].forEach(at => { tone(at, 0.2, "triangle", 640, 520, 0.12, 0.003); noise(at, 0.08, "bandpass", 1800, 1200, 0.1, 3); });   // штурвал
    noise(1.5, 1.3, "bandpass", 3200, 1200, 0.16, 0.6); noise(2.4, 0.3, "lowpass", 240, 70, 0.5); tone(2.4, 0.3, "sine", 76, 40, 0.4, 0.004);
  }
}

function overlay(kind, ms) {
  document.getElementById("nk-impact")?.remove();
  const box = h("div", { id: "nk-impact", class: `nk-ui k-${kind}${game.user?.isGM ? " gm" : ""}` });
  document.body.append(box);
  setTimeout(() => box.remove(), ms);
}
/** Попадание в камеру IV крупным планом поверх экрана: герои за стенами сами бы его не увидели. */
function clip() {
  document.getElementById("nk-impact")?.remove();
  const v = document.createElement("video");
  v.src = MAPS + "cell4_hit_1536x1152.mp4"; v.muted = true; v.playsInline = true; v.autoplay = true; v.preload = "auto";
  const box = h("div", { id: "nk-impact", class: `nk-ui k-clip${game.user?.isGM ? " gm" : ""}` });
  box.append(v); document.body.append(box);
  v.play?.()?.catch?.(() => {});
  const done = () => { if (!box.isConnected || box.classList.contains("out")) return; box.classList.add("out"); setTimeout(() => box.remove(), 700); };
  v.addEventListener("ended", () => setTimeout(done, 450), { once: true });
  v.addEventListener("error", done, { once: true });
  setTimeout(done, 6500);            // страховка: ролик не загрузился или встал
}
function boardFx(cls, ms) {
  const b = document.getElementById("board"); if (!b) return;
  b.classList.remove(cls); void b.offsetWidth; b.classList.add(cls);
  setTimeout(() => b.classList.remove(cls), ms);
}

/** Проиграть эффект шага у себя. */
export function play(fx) {
  if (fx === "hit") {
    quietUntil = Date.now() + 9500;
    if (isNew(cellsScene())) {      // новая карта: попадание в камеру IV крупным планом у всех, тряска — в момент удара в ролике
      clip(); setTimeout(() => boardFx("nk-quake", 1500), 300); setTimeout(() => boardFx("nk-nograv", 5300), 1200);
      setTimeout(() => sound("hit"), 280); return;
    }
    overlay("hit", 4200); boardFx("nk-quake", 1500);
    setTimeout(() => boardFx("nk-nograv", 5300), 900);
  } else if (fx === "blow") { quietUntil = Date.now() + 6500; overlay("blow", 5600); boardFx("nk-wind", 5300); }
  else if (fx === "smoke" || fx === "smokeall") overlay("smoke", 3600);
  else if (fx === "in") quietUntil = Date.now() + 4000;
  sound(fx);
}

const knocking = () => { const sc = globalThis.canvas?.scene, st = stateOf(sc); return sc?.flags?.[MOD]?.scene === "cells" && st.step >= 1 && st.step <= 3 && !st.osiy; };
/** Сколько ударов в стуке: воздух у Осия кончается, и с каждым нажатием часов он стучит реже — три, два, один. */
export const beats = st => (st.step <= 1 ? 3 : st.step === 2 ? 2 : 1);
/** Стук видно: гермодверь на карте вздрагивает кольцами в такт ударам. Кольца лежат поверх тумана войны,
 *  поэтому их видит и тот, кто у двери ещё не был: стол понимает, откуда звук, и идёт смотреть. */
function rings(n) {
  const P = globalThis.PIXI, cv = globalThis.canvas, layer = cv?.interface ?? cv?.controls, tk = cv?.app?.ticker;
  if (!P?.Graphics || !layer?.addChild || !tk || !cv.scene) return;
  const sc = cv.scene, c = hatch(sc), x = (c[0] + c[2]) / 2, y = (c[1] + c[3]) / 2, gs = sc.grid?.size || 128;
  KNOCK_AT.slice(0, n).forEach((at, i) => setTimeout(() => {
    if (globalThis.canvas?.scene !== sc || layer.destroyed) return;          // сцену сменили, пока ждали удара
    const g = new P.Graphics(); g.eventMode = "none"; layer.addChild(g);
    const T = 1100, t0 = performance.now(), a0 = 0.8 - i * 0.12;
    const tick = () => {
      if (g.destroyed) return tk.remove(tick);
      const k = Math.min(1, (performance.now() - t0) / T), e = 1 - (1 - k) * (1 - k);
      const z = Math.max(0.05, cv.stage?.scale?.x || 1);                    // толщина линии — в пикселях экрана: кольца видно и на отдалённой карте
      g.clear();
      g.lineStyle({ width: (6 - 3 * k) / z, color: 0xdfeaff, alpha: a0 * (1 - k) }); g.drawCircle(x, y, gs * (0.3 + 2.6 * e));
      g.lineStyle({ width: 2.5 / z, color: 0xdfeaff, alpha: a0 * 0.5 * (1 - k) }); g.drawCircle(x, y, gs * (0.2 + 1.4 * e));
      if (k >= 1) { tk.remove(tick); g.destroy(); }
    };
    tk.add(tick);
  }, at * 1000));
}
/** Стук в стекло: пока Осий жив и снаружи, его слышат и видят все, кто на сцене блока. */
export function syncKnock() {
  if (!knocking()) { clearTimeout(knockT); knockT = null; return; }
  if (knockT) return;
  const tick = () => {
    if (!knocking()) { knockT = null; return; }
    if (Date.now() >= quietUntil) { const n = beats(stateOf(globalThis.canvas?.scene)); sound("knock", n); try { rings(n); } catch (e) { console.warn(`${MOD} | кольца стука`, e); } }
    knockT = setTimeout(tick, 5200 + Math.random() * 4200);
  };
  knockT = setTimeout(tick, 2600);
}

export function onSocket(msg, senderId) {
  if (!msg || msg.t !== "nk.impact") return;
  const from = game.users.get(senderId || msg.userId);
  if (from && !from.isGM) return;
  if (globalThis.canvas?.scene?.flags?.[MOD]?.scene !== "cells") return;       // эффекты — тем, кто в блоке
  play(msg.fx);
}
