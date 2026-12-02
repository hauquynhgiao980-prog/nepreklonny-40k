// Пост охраны на новой карте (5155×4314): агрегат в хранилище, поле над оружейным шкафом, оружие на крышке шкафа.
// Состояние лежит во флаге сцены flags[MOD].post = { jet, field, burned, t0 }:
//   jet    — агрегат бьёт пламенем (true, пока клапан не перекрыт);
//   field  — стазис-поле над шкафом стоит;
//   burned — чьи рундуки уже выгорели (id актёров героев);
//   t0     — начало отсчёта залпов, чтобы у всех пламя шло в одну и ту же секунду.
// Картинку рисует postfx.mjs; здесь правила и кнопки мастера.
import * as S from "./state.mjs";

const MOD = S.MOD;
// Залп: шипение → разгорается запальник → струя через всю комнату → дым. Считаемый ритм, как стук Осия в блоке.
export const JET = { x: 1262, y: 3890, len: 1800, w0: 55, w1: 205, period: 10, pilot: 5.0, blast: 6.2, end: 7.9 };
export const FIELD = { x: 2128, y: 455, w: 281, h: 349 };            // крышка оружейного шкафа в кабинете
const ROOM = { x0: 985, y0: 3229, x1: 3590, y1: 4245 };               // хранилище вместе с предбанником
const SAVE = "Спасбросок Ловкости Сл 13: 2к6 огнём, при успехе половина.";

export const isPost = s => s?.flags?.[MOD]?.scene === "post" && (s.width || 0) > 5000;
export const postScene = () => game.scenes.find(isPost);
export const stateOf = s => ({ jet: true, field: true, burned: [], t0: 0, ...(s?.flags?.[MOD]?.post ?? {}) });
const list = c => c?.contents ?? [...(c ?? [])];
const roleOf = d => d.flags?.[MOD]?.role ?? "";

/** Секунда внутри цикла залпа и номер цикла: одни и те же у всех, кто смотрит сцену. */
export function clock(scene, now = Date.now()) {
  const t = now / 1000 - (stateOf(scene).t0 || 0), n = Math.floor(t / JET.period);
  return { n, t: t - n * JET.period };
}
/** Точка под струёй: конус от сопла вправо. */
export function inFlame(x, y) {
  const d = x - JET.x; if (d < 0 || d > JET.len) return false;
  return Math.abs(y - JET.y) <= JET.w0 + (JET.w1 - JET.w0) * (d / JET.len);
}
const inRoom = (x, y) => x >= ROOM.x0 && x <= ROOM.x1 && y >= ROOM.y0 && y <= ROOM.y1;

function heroTokens(scene) {
  const ids = new Set(Object.values(S.get().roster || {})), gs = scene.grid?.size || 200;
  return list(scene.tokens).filter(t => ids.has(t.actorId) && !t.hidden)
    .map(t => ({ t, cx: t.x + ((t.width || 1) * gs) / 2, cy: t.y + ((t.height || 1) * gs) / 2 }));
}
function whisper(html) {
  const gm = ChatMessage.getWhisperRecipients("GM").map(u => u.id);
  return ChatMessage.create({ content: html, whisper: gm, speaker: { alias: "Непреклонный" } });
}

/** Залп начался. Зовёт слой эффектов; считает только один мастер, чтобы сообщение не двоилось. */
export async function onBlast(scene, n) {
  if (!game.users.activeGM?.isSelf || !isPost(scene)) return;
  const st = stateOf(scene); if (!st.jet) return;
  const heroes = heroTokens(scene), hit = heroes.filter(h => inFlame(h.cx, h.cy)), near = heroes.filter(h => inRoom(h.cx, h.cy));
  if (!near.length) return;                                            // в хранилище никого: рундуки не трогаем
  const lines = [];
  if (hit.length) lines.push(`<b>Под пламенем:</b> ${hit.map(h => h.t.name).join(", ")}. ${SAVE}`);
  const roster = [...new Set(Object.values(S.get().roster || {}))].filter(id => game.actors.get(id)), left = roster.filter(id => !st.burned.includes(id));
  if (left.length) {
    const id = left[Math.floor(Math.random() * left.length)], burned = [...st.burned, id];
    await scene.setFlag(MOD, "post", { ...st, burned });
    lines.push(`<b>Выгорел рундук:</b> ${game.actors.get(id).name}. Стимулятор и вокс-бусина пропали. Сгорело ${burned.length} из ${roster.length}.`);
  } else if (roster.length) lines.push("Гореть больше нечему: все стимуляторы и вокс-бусины пропали. Личные вещи, улики и костюмы целы.");
  if (lines.length) await whisper(`<p><b>Залп агрегата.</b></p><p>${lines.join("</p><p>")}</p>`);
}

// ---------------------------------------------------------------- кнопки мастера
async function setJet(scene, on) {
  const st = stateOf(scene);
  await scene.setFlag(MOD, "post", { ...st, jet: on, t0: on ? Math.floor(Date.now() / 1000) : st.t0 });
  const upd = list(scene.sounds).filter(s => roleOf(s) === "jet" && s.hidden !== !on).map(s => ({ _id: s.id, hidden: !on }));
  if (upd.length) await scene.updateEmbeddedDocuments("AmbientSound", upd);
}
async function setField(scene, on) {
  await scene.setFlag(MOD, "post", { ...stateOf(scene), field: on });
  const upd = list(scene.lights).filter(l => roleOf(l) === "stasis" && l.hidden !== !on).map(l => ({ _id: l.id, hidden: !on }));
  if (upd.length) await scene.updateEmbeddedDocuments("AmbientLight", upd);
}
const weapons = scene => list(scene.tiles).filter(t => ["bolt-pistol", "chainsword"].includes(roleOf(t)));
async function setWeapons(scene, there) {
  const upd = weapons(scene).filter(t => t.hidden !== !there).map(t => ({ _id: t.id, hidden: !there }));
  if (upd.length) await scene.updateEmbeddedDocuments("Tile", upd);
}
const taken = scene => { const w = weapons(scene); return w.length > 0 && w.every(t => t.hidden); };

export const EVENTS = [
  { id: "Клапан", label: "КЛАПАН ПЕРЕКРЫТ", hint: "Агрегат в хранилище замолкает: пламени и шипения больше нет. Перекрыть: Сила (Атлетика) Сл 15, Техножрец бросает с преимуществом. Повтор — агрегат снова бьёт.",
    on: s => !stateOf(s).jet, run: s => setJet(s, !stateOf(s).jet) },
  { id: "Поле", label: "ПОЛЕ СНЯТО", hint: "Стазис-поле над оружейным шкафом гаснет. Снять: Ловкость (набор взломщика) или Сила (Атлетика) Сл 15, Техножрец бросает с преимуществом; код дежурного Осия снимает без броска. Повтор — поле стоит снова.",
    on: s => !stateOf(s).field, run: s => setField(s, !stateOf(s).field) },
  { id: "Оружие", label: "ОРУЖИЕ ЗАБРАЛИ", hint: "Болт-пистолет и цепной меч исчезают с крышки шкафа. Повтор — возвращаются.",
    on: s => taken(s), run: s => setWeapons(s, taken(s)) },
];

export function label(scene) {
  if (!isPost(scene)) return "прежняя карта";
  const st = stateOf(scene);
  return [st.jet ? "агрегат бьёт пламенем" : "клапан перекрыт", st.field ? "поле стоит" : "поле снято", taken(scene) ? "оружие забрали" : null,
    st.burned.length ? `сгорело рундуков: ${st.burned.length}` : null].filter(Boolean).join(", ");
}

/** Сброс игры: агрегат бьёт, поле стоит, оружие на крышке, рундуки целы. */
export async function resetScene(scene) {
  if (!isPost(scene)) return false;
  const st = stateOf(scene), dirty = !st.jet || !st.field || st.burned.length || taken(scene);
  await scene.setFlag(MOD, "post", { jet: true, field: true, burned: [], t0: Math.floor(Date.now() / 1000) });
  await setWeapons(scene, true);
  for (const [type, coll, role] of [["AmbientSound", "sounds", "jet"], ["AmbientLight", "lights", "stasis"]]) {
    const upd = list(scene[coll]).filter(d => roleOf(d) === role && d.hidden).map(d => ({ _id: d.id, hidden: false }));
    if (upd.length) await scene.updateEmbeddedDocuments(type, upd);
  }
  return !!dirty;
}
