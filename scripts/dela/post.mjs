// Пост охраны на новой карте (5155×4314): агрегат в хранилище, поле над оружейным шкафом, оружие на крышке шкафа.
// Состояние лежит во флаге сцены flags[MOD].post = { jet, field, burned, fire }:
//   jet    — в трубопроводах за агрегатом пожар: у порта горит голубой огонёк (true, пока клапан не перекрыт);
//   field  — стазис-поле над шкафом стоит;
//   burned — чьи рундуки уже выгорели (id актёров героев);
//   fire   — метка последнего залпа: по ней ролик пламени играет у всех, кто смотрит сцену.
// Залп и проверку мастер жмёт сам, двумя разными кнопками: «Огонь» только показывает, «Проверка залпа» только считает.
// Картинку рисует postfx.mjs; здесь правила и кнопки мастера.
import * as S from "./state.mjs";

const MOD = S.MOD;
// Струя снята с ролика: чёрный фланец порта на боку агрегата, ось струи, длина до проёма в предбанник. Ширина — с запасом на полжетона.
export const JET = { x: 1250, y: 3804, len: 1930, w0: 100, w1: 190, dur: 3.5 };
export const BURST = { x: 955, y: 3095, w: 2250, h: 1275 };          // место ролика залпа на карте
export const FIELD = { x: 2128, y: 455, w: 281, h: 349 };            // крышка оружейного шкафа в кабинете
export const ROOM = { x0: 985, y0: 3229, x1: 3590, y1: 4245 };               // хранилище вместе с предбанником
const SAVE = "Спасбросок Ловкости Сл 13: 2к6 огнём, при успехе половина.";

export const isPost = s => s?.flags?.[MOD]?.scene === "post" && (s.width || 0) > 5000;
export const postScene = () => game.scenes.find(isPost);
export const stateOf = s => ({ jet: true, field: true, burned: [], fire: 0, ...(s?.flags?.[MOD]?.post ?? {}) });
const list = c => c?.contents ?? [...(c ?? [])];
const roleOf = d => d.flags?.[MOD]?.role ?? "";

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

/** «Огонь»: струя вырывается из порта. Только картинка и звук, у всех разом; ничего не считает. */
export async function fire(scene) {
  const st = stateOf(scene);
  if (!st.jet) return ui.notifications.warn("Клапан перекрыт: огню неоткуда взяться. Нажмите «Клапан перекрыт» ещё раз, чтобы пожар вернулся.");
  // ролик залпа должен быть виден игрокам: если тайл спрятали кружком в строке «Тайлы», открыть его перед залпом
  const tile = list(scene.tiles).find(t => roleOf(t) === "jet-video");
  if (tile?.hidden && typeof tile.update === "function") await tile.update({ hidden: false });
  await scene.setFlag(MOD, "post", { ...st, fire: Date.now() });
}
export const firing = scene => Date.now() - (stateOf(scene).fire || 0) < JET.dur * 1000;

/** «Проверка залпа»: шёпот мастеру, кто под струёй и чей рундук выгорел. Рундук горит, только если кто-то из героев в хранилище. */
export async function check(scene) {
  const st = stateOf(scene), heroes = heroTokens(scene), hit = heroes.filter(h => inFlame(h.cx, h.cy)), near = heroes.filter(h => inRoom(h.cx, h.cy));
  const lines = [];
  if (!near.length) lines.push("В хранилище никого из героев: под струёй никого, рундуки целы.");
  else {
    lines.push(`<b>В хранилище:</b> ${near.map(h => h.t.name).join(", ")}.`);
    lines.push(hit.length ? `<b>Под пламенем:</b> ${hit.map(h => h.t.name).join(", ")}. ${SAVE}` : "<b>Под пламенем</b> никого.");
    const roster = [...new Set(Object.values(S.get().roster || {}))].filter(id => game.actors.get(id)), left = roster.filter(id => !st.burned.includes(id));
    if (left.length) {
      const id = left[Math.floor(Math.random() * left.length)], burned = [...st.burned, id];
      await scene.setFlag(MOD, "post", { ...st, burned });
      lines.push(`<b>Выгорел рундук:</b> ${game.actors.get(id).name}. Стимулятор и вокс-бусина пропали. Сгорело ${burned.length} из ${roster.length}.`);
    } else if (roster.length) lines.push("Гореть больше нечему: все стимуляторы и вокс-бусины пропали. Личные вещи, улики и костюмы целы.");
  }
  await whisper(`<p><b>Залп агрегата.</b></p><p>${lines.join("</p><p>")}</p>`);
}

// ---------------------------------------------------------------- кнопки мастера
async function setJet(scene, on) {
  await scene.setFlag(MOD, "post", { ...stateOf(scene), jet: on });
  for (const [type, coll, role] of [["AmbientSound", "sounds", "jet"], ["AmbientLight", "lights", "pilot"]]) {
    const upd = list(scene[coll]).filter(d => roleOf(d) === role && d.hidden !== !on).map(d => ({ _id: d.id, hidden: !on }));
    if (upd.length) await scene.updateEmbeddedDocuments(type, upd);
  }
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
  { id: "Огонь", label: "ОГОНЬ", hint: "Из порта агрегата вырывается струя пламени через всё хранилище: ролик и звук у всех, кто смотрит сцену. Ничего не считает: кто попал, покажет «Проверка залпа».",
    on: s => firing(s), run: s => fire(s) },
  { id: "Проверка", label: "ПРОВЕРКА ЗАЛПА", hint: "Шёпот вам: кто из героев в хранилище, кто стоит под струёй (спасбросок Ловкости Сл 13, 2к6 огнём, при успехе половина) и чей рундук выгорел. Рундук горит, только если кто-то из героев в хранилище.",
    on: () => false, run: s => check(s) },
  { id: "Клапан", label: "КЛАПАН ПЕРЕКРЫТ", hint: "Пожар в трубопроводах отрезан: голубой огонёк у порта гаснет, «Огонь» больше не работает. Перекрыть: Сила (Атлетика) Сл 15, Техножрец бросает с преимуществом. Повтор — пожар возвращается.",
    on: s => !stateOf(s).jet, run: s => setJet(s, !stateOf(s).jet) },
  { id: "Поле", label: "ПОЛЕ СНЯТО", hint: "Стазис-поле над оружейным шкафом гаснет. Снять: Ловкость (набор взломщика) или Сила (Атлетика) Сл 15, Техножрец бросает с преимуществом; код дежурного Осия снимает без броска. Повтор — поле стоит снова.",
    on: s => !stateOf(s).field, run: s => setField(s, !stateOf(s).field) },
  { id: "Оружие", label: "ОРУЖИЕ ЗАБРАЛИ", hint: "Болт-пистолет и цепной меч исчезают с крышки шкафа. Повтор — возвращаются.",
    on: s => taken(s), run: s => setWeapons(s, taken(s)) },
];

export function label(scene) {
  if (!isPost(scene)) return "прежняя карта";
  const st = stateOf(scene);
  return [st.jet ? "пожар в трубопроводах, у порта огонёк" : "клапан перекрыт", st.field ? "поле стоит" : "поле снято", taken(scene) ? "оружие забрали" : null,
    st.burned.length ? `сгорело рундуков: ${st.burned.length}` : null].filter(Boolean).join(", ");
}

/** Сброс игры: пожар в трубопроводах горит, поле стоит, оружие на крышке, рундуки целы. */
export async function resetScene(scene) {
  if (!isPost(scene)) return false;
  const st = stateOf(scene), dirty = !st.jet || !st.field || st.burned.length || taken(scene);
  await scene.setFlag(MOD, "post", { jet: true, field: true, burned: [], fire: 0 });
  await setWeapons(scene, true);
  for (const [type, coll, role] of [["AmbientSound", "sounds", "jet"], ["AmbientLight", "lights", "stasis"], ["AmbientLight", "lights", "pilot"]]) {
    const upd = list(scene[coll]).filter(d => roleOf(d) === role && d.hidden).map(d => ({ _id: d.id, hidden: false }));
    if (upd.length) await scene.updateEmbeddedDocuments(type, upd);
  }
  return !!dirty;
}
