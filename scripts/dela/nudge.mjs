// Тюремный блок: личные записки, дело 7714-В «кто есть кто» и два толчка, если герои никак не соберутся.
// Записки и дело приходят каждому игроку втайне (карточка на экране и копия шёпотом в чат).
// «Шёпот» — каждый слышит одно и то же и думает, что только он. «Голос с поста» — Крюк зовёт из западного проёма.
import * as S from "./state.mjs";
import { h } from "./ui.mjs";
import { g, caseList, CASE } from "./texts.mjs";


export const NOTES = {
  komissar: "По уставу, если капитан и старшие офицеры погибли, командование принимает старший из живых. Ты больше не офицер. Но устав ты помнишь.",
  shturmovik: "Последнее, что ты помнишь перед стазисом: твой взвод уводят по другому коридору. Куда — ты не знаешь.",
  ispovednik: "Перед стазисом старый надзиратель исповедался тебе: на корме, в старом ангаре, стоит шлюпка, которую он годами чинил для себя. В ней шесть мест.",
  psyker: "Во сне кто-то звал тебя по имени. Голос был ласковый и очень терпеливый.",
  tehnozhrec: "Корабль стонет. Ты слышишь это не ушами: его машинный дух напуган.",
};

// порядок героев в списках
const RING = ["komissar", "shturmovik", "tehnozhrec", "psyker", "ispovednik"];

const COUNT = ["", "один", "двое", "трое", "четверо", "пятеро", "шестеро", "семеро"];
const whisperLines = n => n > 1 ? [`…${COUNT[n] || "все"}…`, `…все ${COUNT[n] || ""} проснулись…`.replace("  ", " "), "…идите вместе. Я жду всех."]
  : ["…один…", "…ты не спишь…", "…иди. Я жду."];
const VOICE = ["Эй, особый груз! Живые есть?", "Ваши шмотки тут, на посту. Кто дойдёт первым — тот и выбирает!"];

/** Герои в игре: [{ uid, aid, hero, user }] в порядке круга. */
function cast() {
  const st = S.get();
  return Object.entries(st.roster || {}).map(([uid, aid]) => ({ uid, aid, hero: st.heroes?.[aid], user: game.users.get(uid) }))
    .filter(x => x.hero && game.actors.get(x.aid))
    .sort((a, b) => RING.indexOf(a.hero.cls) - RING.indexOf(b.hero.cls));
}
const gmIds = () => game.users.filter(u => u.isGM).map(u => u.id);
const sent = new Set();

function chatCopy(uid, title, text) {
  return ChatMessage.create({ content: `<div class="nk-note-chat"><b>${title}</b><p>${text}</p></div>`, whisper: [uid, ...gmIds()], speaker: { alias: "Непреклонный" } });
}

/** Личная строка одному герою по классу: карточкой на экране и шёпотом в чат. Вернёт имя героя или null, если такого за столом нет. */
export async function sendLine(cls, text, title = "ЛИЧНОЕ · ТОЛЬКО ТЕБЕ") {
  if (!game.user.isGM) return null;
  const x = cast().find(c => c.hero.cls === cls); if (!x) return null;
  const body = g(text, x.hero.gender);
  if (x.user?.active) game.socket.emit(S.SOCKET, { t: "nk.note", to: x.uid, kind: "note", title, text: body });
  await chatCopy(x.uid, "Личная строка", body);
  return x.hero.name;
}

/** Раздать личные записки: каждому — своя, втайне. */
export async function sendNotes() {
  if (!game.user.isGM) return;
  const list = cast(); if (!list.length) return ui.notifications.warn("Некому: назначьте игрокам героев во вкладке «Герои и вера».");
  const out = [];
  for (const x of list) {
    const text = g(NOTES[x.hero.cls] || "", x.hero.gender); if (!text) continue;
    if (x.user?.active) game.socket.emit(S.SOCKET, { t: "nk.note", to: x.uid, kind: "note", title: "ЛИЧНОЕ · ТОЛЬКО ТЕБЕ", text });
    await chatCopy(x.uid, "Личная записка", text);
    out.push(x.hero.name);
  }
  sent.add("notes");
  ui.notifications.info(`Записки ушли: ${out.join(", ")}. Копия у каждого в чате шёпотом.`);
}

/** Дело 7714-В: каждому — кто остальные, в чём их обвиняют и что он видел сам. Карточкой на экране и шёпотом в чат.
 *  То же всегда открыто на планшете игрока, кнопка «Дело». */
export async function sendCase() {
  if (!game.user.isGM) return;
  const list = cast(); if (list.length < 2) return ui.notifications.warn("Делу нужно хотя бы двое героев в игре.");
  for (const x of list) {
    const items = caseList(x.hero, list.map(o => o.hero));
    const title = `ДЕЛО ${CASE.no} · ${CASE.title}`;
    if (x.user?.active) game.socket.emit(S.SOCKET, { t: "nk.note", to: x.uid, kind: "case", title, text: CASE.intro, items });
    const html = `${CASE.intro}</p>${items.map(i => `<p><b>${i.name}</b> · ${i.label}. ${i.charge}<br><i>${i.know}</i>`).join("</p>")}`;
    await chatCopy(x.uid, title, html);
  }
  sent.add("case");
  ui.notifications.info(`Дело ушло: ${list.map(x => x.hero.name).join(", ")}. У каждого оно и на планшете, кнопка «Дело».`);
}

/** Шёпот: каждый герой слышит одно и то же и думает, что только он. */
export function whisper() {
  if (!game.user.isGM) return;
  const list = cast(); if (!list.length) return ui.notifications.warn("Некому: назначьте игрокам героев.");
  const lines = whisperLines(list.length);
  for (const x of list) if (x.user?.active) game.socket.emit(S.SOCKET, { t: "nk.say", to: x.uid, kind: "whisper", lines });
  show("whisper", lines, true);
  sent.add("whisper");
}

/** Крюк зовёт из западного проёма: слышат все в сети. */
export function voice() {
  if (!game.user.isGM) return;
  game.socket.emit(S.SOCKET, { t: "nk.say", to: null, kind: "voice", lines: VOICE });
  show("voice", VOICE, true);
  sent.add("voice");
}

// ---------------------------------------------------------------- картинки мест
export const picSrc = key => `modules/${S.MOD}/icons/gen/places/${key}.webp`;

/** Показать картинку места всем (мастер видит её же с кнопкой «Убрать у всех»). */
export function showPic(key, title = "") {
  if (!game.user.isGM) return;
  const src = picSrc(key), probe = new Image();
  probe.onload = () => {
    game.socket.emit(S.SOCKET, { t: "nk.pic", src, title });
    pic(src, title, true);
  };
  probe.onerror = () => ui.notifications.warn(`Картинки «${title}» ещё нет: сгенерируйте её по промпту и пришлите, я положу её в модуль.`);
  probe.src = src;
}
export function hidePic() {
  if (!game.user.isGM) return;
  game.socket.emit(S.SOCKET, { t: "nk.pic", hide: true });
  closePic();
}
function closePic() { const el = document.getElementById("nk-pic"); if (!el) return; el.classList.remove("on"); setTimeout(() => el.remove(), 450); }
function pic(src, title, gm = false) {
  document.getElementById("nk-pic")?.remove();
  const box = h("div", { id: "nk-pic", class: `nk-ui${gm ? " gm" : ""}` },
    h("img", { src, alt: title }),
    title ? h("div.nk-pic-t", {}, title) : "",
    gm ? h("div.nk-pic-gm", {}, h("button.nk-btn.small", { onclick: e => { e.stopPropagation(); hidePic(); } }, "УБРАТЬ У ВСЕХ"), h("span", {}, "щелчок — закрыть у себя"))
      : h("div.nk-pic-c", {}, "щелчок — закрыть"));
  box.addEventListener("click", closePic);
  document.body.append(box);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add("on")));
}

// ---------------------------------------------------------------- у игрока
export function onSocket(msg, senderId) {
  if (!msg || (msg.t !== "nk.note" && msg.t !== "nk.say" && msg.t !== "nk.pic")) return;
  const from = game.users.get(senderId || msg.userId);
  if (from && !from.isGM) return;
  if (msg.to && msg.to !== game.user.id) return;
  if (msg.t === "nk.note") note(msg.title, msg.text, msg.kind, msg.items);
  else if (msg.t === "nk.pic") { if (msg.hide) closePic(); else pic(msg.src, msg.title); }
  else show(msg.kind, msg.lines);
}

let AC = null;
function ctx() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch { AC = null; } return AC; }
function vol() { let v = 0.6; try { const iv = Number(game.settings.get("core", "globalInterfaceVolume")); if (Number.isFinite(iv)) v *= iv; } catch { /* нет */ } return v; }
function sound(kind) {
  const c = ctx(); if (!c) return;
  const t0 = c.currentTime + 0.02, out = c.createGain(); out.gain.value = vol(); out.connect(c.destination);
  const noise = (d, f, q, a, at = 0, lfo = 0) => {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * d), c.sampleRate), x = b.getChannelData(0);
    for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b; const fl = c.createBiquadFilter(); fl.type = "bandpass"; fl.frequency.value = f; fl.Q.value = q;
    const gn = c.createGain(); gn.gain.setValueAtTime(0.0001, t0 + at); gn.gain.exponentialRampToValueAtTime(a, t0 + at + d * 0.3); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + at + d);
    if (lfo) { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = lfo; og.gain.value = a * 0.8; o.connect(og); og.connect(gn.gain); o.start(t0 + at); o.stop(t0 + at + d); }
    s.connect(fl); fl.connect(gn); gn.connect(out); s.start(t0 + at);
  };
  const tone = (f, a, d, at = 0) => {
    const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f;
    const gn = c.createGain(); gn.gain.setValueAtTime(0.0001, t0 + at); gn.gain.exponentialRampToValueAtTime(a, t0 + at + 0.005); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + at + d);
    o.connect(gn); gn.connect(out); o.start(t0 + at); o.stop(t0 + at + d + 0.05);
  };
  if (kind === "whisper") { [0, 1.6, 3.4].forEach((at, i) => { noise(1.5, 3400 - i * 300, 1.6, 0.22, at, 7 + i * 2); noise(1.3, 1200, 3, 0.08, at + 0.1, 5); }); }
  else if (kind === "voice") { [0, 0.9, 1.7].forEach(at => { [523, 1187, 1913, 2731].forEach((f, j) => tone(f * (0.97 + Math.random() * 0.06), 0.12 / (j + 1), 1.4, at)); noise(0.25, 2500, 0.7, 0.3, at); }); }
  else if (kind === "note") { tone(880, 0.06, 0.25); tone(1320, 0.04, 0.3, 0.08); }
}

/** Карточка записки или слуха. Закрывается кликом. */
function note(title, text, kind = "note", items = null) {
  document.getElementById("nk-note")?.remove();
  const list = Array.isArray(items) && items.length ? h("div.nk-note-list", {}, items.map(i => h("div.nk-note-i", {},
    h("b", {}, `${i.name} · ${i.label}`), h("span", {}, ` ${i.charge}`), i.know ? h("em", {}, i.know) : null))) : null;
  const box = h("div", { id: "nk-note", class: `nk-ui k-${kind}` },
    h("div.nk-note-card", {}, h("div.nk-note-t", {}, title), h("div.nk-note-x", {}, text), list,
      h("div.nk-note-c", {}, kind === "case" ? "нажмите, чтобы закрыть · это же на планшете, кнопка «Дело»" : "нажмите, чтобы закрыть · копия в чате")));
  box.addEventListener("click", () => { box.classList.remove("on"); setTimeout(() => box.remove(), 500); });
  document.body.append(box);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add("on")));
  sound("note");
}

/** Шёпот или голос: строки по одной поверх карты. preview — у мастера, бледнее. */
function show(kind, lines, preview = false) {
  document.getElementById("nk-say")?.remove();
  const box = h("div", { id: "nk-say", class: `nk-ui k-${kind}${preview ? " preview" : ""}` });
  const step = kind === "whisper" ? 1800 : 900, hold = kind === "whisper" ? 3800 : 3400;
  document.body.append(box);
  lines.forEach((t, i) => setTimeout(() => {
    if (!box.isConnected) return;
    const ln = h("div.nk-say-l", {}, kind === "whisper" ? [...t].map((ch, j) => h("span", { style: `animation-delay:${j * 45}ms` }, ch === " " ? " " : ch)) : t);
    box.append(ln);
    requestAnimationFrame(() => ln.classList.add("on"));
  }, i * step));
  if (kind === "voice") box.append(h("div.nk-say-from", {}, preview ? "голос из западного проёма · слышат все" : "из западного проёма"));
  if (preview) box.append(h("div.nk-say-gm", {}, kind === "whisper" ? "мастеру: так это видит каждый герой" : "мастеру: так это видят все"));
  sound(kind);
  setTimeout(() => { box.classList.add("out"); setTimeout(() => box.remove(), 1600); }, (lines.length - 1) * step + hold);
}

// ---------------------------------------------------------------- кнопки для пульта
export function nudgeTools(rerender) {
  const list = cast();
  const mark = k => (sent.has(k) ? " ✓" : "");
  const btn = (k, label, title, fn) => h("button.nk-btn.small", { "data-nudge": k, title, onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await fn(); } finally { rerender(); } } }, label + mark(k));
  return h("div.nk-g-tools", {},
    h("div.nk-g-th", {}, "ЗНАКОМСТВО · ДЕЛО 7714-В"),
    list.length ? null : h("div.nk-g-hint", {}, "Сначала назначьте героев во вкладке «Герои и вера»."),
    h("div.nk-g-row", {},
      h("div.nk-g-lab", {}, "ВТАЙНЕ"),
      btn("notes", "ЛИЧНЫЕ ЗАПИСКИ", "Каждому — его записка (тексты ниже), карточкой на экране и шёпотом в чат", sendNotes),
      btn("case", "ДЕЛО: КТО ЕСТЬ КТО", "Каждому — остальные со скамьи: обвинение и что он видел сам в ту ночь. Это же у игроков на планшете, кнопка «Дело»", sendCase)),
    h("div.nk-g-row", {},
      h("div.nk-g-lab", {}, "ТОЛЧОК"),
      btn("whisper", `ШЁПОТ «${(COUNT[list.length] || "ВСЕ").toUpperCase()}»`, "Каждый герой слышит один и тот же шёпот и думает, что только он", whisper),
      btn("voice", "КРЮК ЗОВЁТ С ПОСТА", "Хриплый голос из западного проёма — слышат все", voice)));
}
