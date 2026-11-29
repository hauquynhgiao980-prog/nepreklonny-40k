// Страницы пульта мастера: «О модуле», потом сцены по порядку вечера. У сцены свои вкладки:
// алгоритм (шаги с кнопками и ссылками), сценарий (кнопки и текст), зачитки, диалоги, мини-игры.
// Тексты лежат в guide/*.html и подгружаются, когда страницу открывают.
import * as S from "./state.mjs";
import { h } from "./ui.mjs";
import { servitorTools } from "./servitor.mjs";
import { hackTools } from "./hack.mjs";
import { sceneEvents, startAct, placeHeroes } from "./director.mjs";
import { nudgeTools, showPic, hidePic, picSrc, sendNotes, sendCase, whisper, voice } from "./nudge.mjs";
import { look, calm } from "./servitor.mjs";
import { ALGO } from "./algo.mjs";
import { trustTool } from "./companions.mjs";
import { impactTools } from "./impact.mjs";

/** Кнопки событий сцены (те же, что на вкладке «Карты»): горят, если событие включено. */
function eventsTool(key, title) {
  return rerender => {
    const { scene, list } = sceneEvents(key);
    return h("div.nk-g-tools", {},
      h("div.nk-g-th", {}, title),
      scene ? h("div.nk-g-row", {}, list.map(e => h("button", { class: `nk-btn ${e.on ? "on" : ""}`, title: e.hint, "data-ev": e.id,
        onclick: async ev => { const b = ev.currentTarget; b.disabled = true; try { await e.fire(); } catch (err) { console.error(err); ui.notifications.error(err.message); } rerender(); } },
        e.on ? `${e.label} ✓` : e.label)))
        : h("div.nk-g-hint", {}, "Этой сцены нет в мире: импортируйте акт I."),
      scene ? h("div.nk-g-small", {}, list.map(e => `${e.label} — ${e.hint}`).join(" · ")) : null);
  };
}

/** Нерождённый: эффекты для того, что не бросается кнопкой листа (логово, шаг сквозь дымку, уход в разлом).
 *  Коготь и «Слово» играют сами — по броску атаки и по использованию способности. */
function unbornTools() {
  const FT = 5;
  const ctx = () => {
    const fx = game.modules.get(S.MOD)?.api?.spellFx, scene = canvas?.scene;
    if (!fx?.emit || !scene) { ui.notifications.warn("Эффекты недоступны: откройте сцену галереи."); return null; }
    if (scene.flags?.[S.MOD]?.scene !== "gallery") { ui.notifications.warn("Откройте у себя сцену смотровой галереи."); return null; }
    const g = canvas.grid.size, pt = t => ({ x: t.center.x, y: t.center.y, r: Math.min(t.w, t.h) / 2, id: t.id });
    const tok = canvas.tokens.placeables.find(t => t.actor?.name === "Нерождённый" || /^Нерождённый/.test(t.document.name));
    const riftL = scene.lights.find(l => l.flags?.[S.MOD]?.role === "rift");
    const rift = riftL ? { x: riftL.x, y: riftL.y - g * 0.45, r: g * 0.6 } : tok ? pt(tok) : { x: scene.width * 0.72, y: scene.height * 0.56, r: g * 0.6 };
    const targets = [...game.user.targets].filter(t => t.document?.parent === scene && t !== tok).map(pt);
    const send = (fx, o, extra) => fx && game.modules.get(S.MOD).api.spellFx.emit({ t: "sfx", scene: scene.id, fx, pal: "warp", o, seed: Math.floor(Math.random() * 1e9), ...extra });
    return { g, tok, pt, rift, targets, send };
  };
  const acts = [
    ["ЛОГОВО: МОЛНИЯ", "Молния с неба в отмеченные цели (клавиша T над токеном). Ловкость Сл 14, 3к8 электричеством, половина при успехе.", () => {
      const c = ctx(); if (!c) return;
      if (!c.targets.length) return ui.notifications.warn("Отметьте цели молнии: наведите на токен и нажмите T.");
      c.send("strike", {}, { from: c.rift, tos: c.targets });
    }],
    ["ЛОГОВО: ДЫМКА", "Лиловая дымка сгущается вокруг разлома: сфера 15 футов, сильно заслонена до следующего хода логова.", () => {
      const c = ctx(); if (!c) return;
      c.send("area", { kind: "void" }, { from: c.rift, tos: [], at: c.rift, radius: (15 / FT) * c.g });
    }],
    ["ШАГ СКВОЗЬ ДЫМКУ", "Легендарное действие: вспышка на месте твари. Потом перетащите токен — до 30 футов, внутри дымки у разлома.", () => {
      const c = ctx(); if (!c) return;
      if (!c.tok) return ui.notifications.warn("Токена Нерождённого на сцене нет.");
      c.send("self", { kind: "blink" }, { from: c.pt(c.tok), tos: [] });
    }],
    ["УХОД В РАЗЛОМ", "Хиты на нуле или разбиты оба сердца и оборван канал: разлом утягивает тварь. Токен спрячется сам.", async () => {
      const c = ctx(); if (!c) return;
      if (!c.tok) return ui.notifications.warn("Токена Нерождённого на сцене нет.");
      const p = c.pt(c.tok);
      c.send("area", { kind: "grasp" }, { from: p, tos: [], at: p, radius: p.r * 1.6 });
      setTimeout(() => c.send("area", { kind: "void" }, { from: p, tos: [], at: p, radius: p.r * 1.3 }), 500);
      setTimeout(() => c.tok.document.update({ hidden: true }), 1600);
    }],
  ];
  return () => h("div.nk-g-tools", {},
    h("div.nk-g-th", {}, "НЕРОЖДЁННЫЙ · ЭФФЕКТЫ ЛОГОВА И ЛЕГЕНДАРНЫХ ДЕЙСТВИЙ"),
    h("div.nk-g-row", {}, acts.map(([label, hint, fn]) => h("button.nk-btn", { title: hint, onclick: () => { try { fn(); } catch (err) { console.error(err); ui.notifications.error(err.message); } } }, label))),
    h("div.nk-g-small", {}, "Коготь и «Слово» играют сами: коготь — по броску атаки с отмеченной целью, «Слово» — при использовании (шаблон конуса или отмеченные цели). " +
      acts.map(([l, hint]) => `${l} — ${hint}`).join(" · ")));
}

/** Страницы пульта: «О модуле», потом сцены по порядку вечера. n — номер сцены по счёту мастера.
 *  drama и dialogues — заголовки групп в guide/drama.html и guide/dialogues.html; tools — блоки кнопок сцены; games — её мини-игры. */
export const PAGES = [
  { key: "about", tab: "О МОДУЛЕ", subs: [
    { id: "intro", label: "КТО, ЧТО, ЗАЧЕМ", file: "intro" },
    { id: "prep", label: "ПЕРЕД ИГРОЙ", file: "prep" },
    { id: "lore", label: "ШПАРГАЛКА ПО МИРУ", file: "lore" },
    { id: "how", label: "КАК ЧИТАТЬ ЗАЧИТКИ", drama: "КАК ЧИТАТЬ" }] },
  { key: "cells", n: 1, tab: "КАМЕРЫ", scene: "cells", file: "cells", drama: "ТЮРЕМНЫЙ БЛОК", dialogues: "0. ТЮРЕМНЫЙ БЛОК",
    tools: [nudgeTools, servitorTools, hackTools, impactTools], games: [hackTools, servitorTools] },
  { key: "post", n: 2, tab: "ПОСТ", scene: "post", file: "post", dialogues: "1. ПОСТ ОХРАНЫ",
    tools: [trustTool(["kryuk", "sol"], "ПОПУТЧИКИ · ДОВЕРИЕ (ТАЙНЫЙ СЧЁТ)")] },
  { key: "hall", n: 3, tab: "ЗАЛ", scene: "hall", file: "hall", drama: "ЗАЛ ЭТАПА", dialogues: "2. ЗАЛ ЭТАПА",
    tools: [eventsTool("hall", "ЗАЛ ЭТАПА · СОБЫТИЯ"), trustTool(["kryuk", "sol"], "ПОПУТЧИКИ · «НА КОЛЕНИ, АГНЦЫ!»", { withApply: true, callout: true })] },
  { key: "route", tab: "ПЕРЕХОД", file: "route", drama: "ПЕРЕХОД · АВАРИЙНЫЙ ТРАП" },
  { key: "boats", n: 4, tab: "ШЛЮПКИ", scene: "lifeboats", file: "boats", drama: "ШЛЮПОЧНАЯ ПАЛУБА", dialogues: "3. ШЛЮПОЧНАЯ ПАЛУБА",
    tools: [eventsTool("lifeboats", "ШЛЮПОЧНАЯ ПАЛУБА · СОБЫТИЯ"), trustTool(["varro"], "ВАРРО · ДОВЕРИЕ (ТАЙНЫЙ СЧЁТ)")] },
  { key: "gallery", n: 5, tab: "ГАЛЕРЕЯ", scene: "gallery", file: "gallery", drama: "СМОТРОВАЯ ГАЛЕРЕЯ", dialogues: "4. СМОТРОВАЯ ГАЛЕРЕЯ",
    tools: [eventsTool("gallery", "СМОТРОВАЯ ГАЛЕРЕЯ · СОБЫТИЯ"), trustTool(["varro"], "ВАРРО · ПОСЛЕ «НА КОЛЕНИ»", { withApply: true }), unbornTools()] },
  { key: "finale", tab: "ФИНАЛ", file: "finale", drama: "КОНЕЦ АКТА I" },
];
export const isPage = key => PAGES.some(p => p.key === key);
const pageOfScene = scene => PAGES.find(p => p.scene === scene);

function subsOf(P) {
  if (P.subs) return P.subs;
  const out = [];
  if (P.scene) out.push({ id: "algo", label: "АЛГОРИТМ" });
  out.push({ id: "scenario", label: "СЦЕНАРИЙ", file: P.file, tools: P.tools });
  if (P.drama) out.push({ id: "drama", label: "ЗАЧИТКИ", drama: P.drama });
  if (P.dialogues) out.push({ id: "dialogues", label: "ДИАЛОГИ", dialogues: P.dialogues });
  if (P.games) out.push({ id: "games", label: "МИНИ-ИГРЫ", tools: P.games });
  return out;
}
const subOf = {};                       // страница → открытая вкладка
let jump = null;                        // { text } — заголовок, к которому перейти после отрисовки
/** Ключ прокрутки: у каждой вкладки каждой страницы она своя. */
export const scrollKey = key => `${key}:${subOf[key] || ""}`;

const html = new Map();                 // файл → текст
const loading = new Map();              // файл → промис
const details = new Map();              // «раздел:номер» → раскрыт ли блок персонажа

function load(file) {
  if (html.has(file)) return Promise.resolve(html.get(file));
  if (!loading.has(file)) {
    const v = game.modules?.get?.(S.MOD)?.version ?? "0";
    loading.set(file, fetch(`modules/${S.MOD}/guide/${file}.html?v=${v}`, { cache: "no-cache" }).then(r => (r.ok ? r.text() : Promise.reject(new Error(`${r.status}`))))
      .then(t => { html.set(file, t); return t; })
      .catch(e => { loading.delete(file); return `<p class="nk-g-hint">Не удалось загрузить текст раздела (${e.message}). Обновите страницу.</p>`; }));
  }
  return loading.get(file);
}

/** Зачитки: кнопка события над текстом, подсветка сработавшего события, идущего испытания и его итога. */
function dramaState(root, rerender) {
  const st = S.get();
  for (const el of root.querySelectorAll(".nk-g-drama[data-ev]")) {
    const { scene, list } = sceneEvents(el.dataset.scene);
    const e = list.find(x => x.id === el.dataset.ev);
    el.classList.toggle("on", !!e?.on);
    let bar = el.querySelector(":scope > .nk-g-dbar");
    if (!bar) { bar = h("div.nk-g-dbar"); el.prepend(bar); }
    bar.replaceChildren(scene && e
      ? h("button", { class: `nk-btn small ${e.on ? "on" : ""}`, title: e.hint, "data-dev": e.id, onclick: async ev => {
          const b = ev.currentTarget; b.disabled = true;
          try { await e.fire(); } catch (err) { console.error(err); ui.notifications.error(err.message); }
          if (rerender) rerender(); else dramaState(root);
        } }, e.on ? `${e.label} ✓` : e.label)
      : h("span.nk-g-hint", {}, "сцены нет в мире"));
  }
  for (const el of root.querySelectorAll(".nk-g-drama[data-trial]")) {
    const n = Number(el.dataset.trial), live = st.trial?.n === n;
    el.classList.toggle("on", live);
    let oc = st.outcomes?.[n] || null;
    if (live) { try { oc = S.trialSum(st.trial).outcome || oc; } catch { /* нет бросков */ } }
    el.querySelectorAll("[data-oc]").forEach(x => x.classList.toggle("on", x.dataset.oc === oc));
  }
  // группа «сейчас»: идёт её испытание или сработало событие на сцене, открытой у мастера
  const cur = canvas?.scene?.flags?.[S.MOD]?.scene;
  for (const grp of root.querySelectorAll("details.nk-g-grp")) {
    const hot = [...grp.querySelectorAll(".nk-g-drama.on")].some(el => el.dataset.trial || el.dataset.scene === cur);
    if (hot) { grp.open = true; grp.classList.add("live"); }
  }
}

/** Картинки промежуточных мест: превью и кнопки «Показать игрокам», «Убрать у всех». */
function decorate(root, key, rerender) {
  for (const el of root.querySelectorAll(".nk-g-pic[data-pic]")) {
    const pic = el.dataset.pic, title = el.dataset.title || pic;
    const img = h("img", { src: picSrc(pic), alt: title, loading: "lazy" });
    img.addEventListener("error", () => el.classList.add("none"), { once: true });
    el.replaceChildren(img,
      h("div.nk-g-pic-none", {}, "Картинки пока нет · промпт для Krea — в файле «Промпты мест»"),
      h("div.nk-g-pic-btns", {},
        h("button.nk-btn.small", { "data-pic-show": pic, onclick: () => showPic(pic, title) }, "ПОКАЗАТЬ ИГРОКАМ"),
        h("button.nk-btn.small", { onclick: () => hidePic() }, "УБРАТЬ У ВСЕХ")));
  }
  root.querySelectorAll("details").forEach((d, i) => {
    const k = `${key}:${i}`;
    if (details.has(k)) d.open = details.get(k);
    d.addEventListener("toggle", () => details.set(k, d.open));
  });
  if (root.querySelector(".nk-g-drama")) dramaState(root, rerender);
  // таблицы случайностей к6: кнопка бросает втайне от игроков и подсвечивает строку
  root.querySelectorAll("table.nk-g-d6").forEach((tb, i) => {
    const k = `${key}:d6:${i}`, rows = [...tb.querySelectorAll("tbody tr")];
    const mark = n => rows.forEach((r, j) => r.classList.toggle("on", j + 1 === n));
    if (d6.has(k)) mark(d6.get(k));
    const btn = h("button.nk-btn.small", { onclick: async () => {
      const r = await new Roll("1d6").evaluate();
      try { await r.toMessage({ flavor: "Что пошло не так в этот раз", speaker: { alias: "Мастер" } }, { rollMode: "blindroll" }); } catch (e) { console.warn(e); }
      d6.set(k, r.total); mark(r.total);
    } }, "БРОСИТЬ К6");
    tb.before(h("div.nk-d6", {}, btn));
  });
}
const d6 = new Map();

function textBlock(L, rerender) {
  const d = h("div.nk-g-text");
  const fill = t => { d.innerHTML = t; decorate(d, L.key, rerender); applyJump(d); };
  if (html.has(L.file)) fill(html.get(L.file));
  else { d.append(h("div.nk-g-hint", {}, "Загружаю…")); load(L.file).then(fill); }
  return d;
}

/** Одна группа из общего файла (зачитки или диалоги сцены): содержимое без обёртки-группы. */
function groupOf(text, name) {
  const tmp = document.createElement("div"); tmp.innerHTML = text;
  const grp = [...tmp.querySelectorAll("details.nk-g-grp")].find(g => g.querySelector(":scope > summary")?.textContent.trim() === name);
  grp?.querySelector(":scope > summary")?.remove();
  return grp || null;
}
function groupBlock(file, name, key, rerender) {
  const d = h("div.nk-g-text");
  const fill = t => {
    const grp = groupOf(t, name);
    if (!grp) { d.replaceChildren(h("div.nk-g-hint", {}, "Для этой сцены здесь пусто.")); return; }
    d.replaceChildren(...grp.childNodes);
    decorate(d, key, rerender); applyJump(d);
  };
  if (html.has(file)) fill(html.get(file));
  else { d.append(h("div.nk-g-hint", {}, "Загружаю…")); load(file).then(fill); }
  return d;
}

/** Перейти к заголовку: раскрыть блоки, в которых он лежит, прокрутить и подсветить. */
function applyJump(root) {
  if (!jump || !root?.isConnected) return;
  const want = jump.text.toUpperCase();
  const el = [...root.querySelectorAll("h3, h4, summary, .nk-g-th")].find(e => e.textContent.trim().toUpperCase().startsWith(want));
  if (!el) return;                      // текст ещё грузится: попробуем после загрузки
  jump = null;
  for (let d = el.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
  el.scrollIntoView({ block: "start" });
  el.classList.add("nk-jump"); setTimeout(() => el.classList.remove("nk-jump"), 2600);
}

// ---------------------------------------------------------------- алгоритм сцены
const ACTS = {
  "start-act": { label: "НАЧАТЬ АКТ", hint: "Герои встают в ниши камер, все игроки переходят в блок", run: () => startAct() },
  notes: { label: "ЛИЧНЫЕ ЗАПИСКИ", hint: "Каждому — его записка, карточкой на экране и шёпотом в чат", run: () => sendNotes() },
  case: { label: "ДЕЛО: КТО ЕСТЬ КТО", hint: "Каждому — остальные со скамьи: обвинение и что он видел сам", run: () => sendCase() },
  whisper: { label: "ШЁПОТ", hint: "Каждый герой слышит один и тот же шёпот и думает, что только он", run: () => whisper() },
  voice: { label: "КРЮК ЗОВЁТ С ПОСТА", hint: "Хриплый голос из западного проёма — слышат все", run: () => voice() },
  "look-all": { label: "ВСЕ СЕРВИТОРЫ ОБОРАЧИВАЮТСЯ", hint: "Экран и спасбросок Мудрости у каждого героя", run: () => look() },
  calm: { label: "СНЯТЬ ИСПУГ", hint: "Снять испуг от сервиторов со всех героев", run: () => calm() },
};

function actBtn(a, rerender) {
  let label, hint = "", on = false, run, id;
  if (a.k) { ({ label, hint, run } = ACTS[a.k]); id = a.k; }
  else if (a.ev) {
    const e = sceneEvents(a.ev[0]).list.find(x => x.id === a.ev[1]); if (!e) return null;
    ({ label, hint, on } = e); run = e.fire; id = e.id;
  } else if (a.go) {
    const sc = game.scenes?.find?.(s => s.flags?.[S.MOD]?.scene === a.go[0]); if (!sc) return null;
    const nm = pageOfScene(a.go[0])?.tab || sc.name; id = a.go.join(":");
    if (a.go[1] === "place") { label = `${nm}: ГЕРОИ СЮДА`; hint = `Поставить героев игроков у входа на «${sc.name}»`; run = () => placeHeroes(sc); }
    else { label = `${nm}: ВСЕМ`; hint = `Перевести всех игроков на «${sc.name}»`; on = !!sc.active; run = () => sc.activate(); }
  }
  return h("button", { class: `nk-btn ${on ? "on" : ""}`, title: hint, "data-act": id, onclick: async ev => {
    const b = ev.currentTarget; b.disabled = true;
    try { await run(); } catch (err) { console.error(err); ui.notifications.error(err.message); }
    setTimeout(rerender, 250);
  } }, on ? `${label} ✓` : label);
}

/** Зачитка внутри шага: текст берётся из файла сцены или из её зачиток, вместе с кнопкой события. */
function readEl(P, r, rerender, key) {
  const title = r.label || r.drama || r.h;
  const body = h("div.nk-g-text", {}, h("div.nk-g-hint", {}, "Загружаю…"));
  const file = r.drama ? "drama" : r.file;
  load(file).then(t => {
    let node = null;
    if (r.drama) {
      const blk = [...(groupOf(t, P.drama)?.querySelectorAll(".nk-g-drama") ?? [])].find(b => b.querySelector(":scope > h4")?.textContent.trim() === r.drama);
      blk?.querySelector(":scope > h4")?.remove(); node = blk;
    } else {
      const tmp = document.createElement("div"); tmp.innerHTML = t;
      const hd = [...tmp.querySelectorAll("h3")].find(x => x.textContent.trim() === r.h);
      node = hd?.nextElementSibling?.tagName === "BLOCKQUOTE" ? hd.nextElementSibling : null;
    }
    body.replaceChildren(node || h("div.nk-g-hint", {}, "Текста нет."));
    if (node) decorate(body, key, rerender);
  });
  return h("details.nk-al-read", { "data-read": title }, h("summary", {}, `ЗАЧИТКА · ${title}`), body);
}

function algoBlock(P, rerender, go) {
  const steps = ALGO[P.key];
  if (!steps) return orderBlock(P, rerender);
  const part = (x, key) => {
    const acts = (x.acts || []).map(a => actBtn(a, rerender)).filter(Boolean);
    const links = (x.links || []).map(([label, sub, text]) => h("button.nk-al-link", { "data-go": `${sub}:${text || ""}`,
      onclick: () => (sub.startsWith("@") ? go(sub.slice(1)) : go(P.key, sub, text)) }, `→ ${label}`));
    return [
      x.d ? h("div.nk-al-d", {}, x.d) : null,
      acts.length ? h("div.nk-al-row", {}, acts) : null,
      (x.reads || []).map((r, j) => readEl(P, r, rerender, `${key}:r${j}`)),
      links.length ? h("div.nk-al-row.links", {}, links) : null,
    ].flat();
  };
  return h("div.nk-al", { "data-algo": P.key }, steps.map((s, i) => {
    const live = (s.acts || []).some(a => a.ev && sceneEvents(a.ev[0]).list.find(x => x.id === a.ev[1])?.on);
    return h("div", { class: `nk-al-step ${live ? "live" : ""}`, "data-step": i + 1 },
      h("div.nk-al-n", {}, String(i + 1)),
      h("div.nk-al-b", {},
        h("div.nk-al-t", {}, s.t),
        part(s, `${P.key}:algo:${i}`),
        (s.forks || []).map((f, j) => h("div.nk-al-fork", {}, h("div.nk-al-if", {}, `ЕСЛИ · ${f.if}`), part(f, `${P.key}:algo:${i}:${j}`)))));
  }));
}

/** Сцена без расписанного алгоритма: её кнопки и «Порядок сцены» из текста, шагами. */
function orderBlock(P, rerender) {
  const box = h("div.nk-al", { "data-algo": P.key }, h("div.nk-g-hint", {}, "Загружаю…"));
  load(P.file).then(t => {
    const tmp = document.createElement("div"); tmp.innerHTML = t;
    const hd = [...tmp.querySelectorAll("h3")].find(x => x.textContent.trim().startsWith("Порядок"));
    const items = hd?.nextElementSibling?.tagName === "OL" ? [...hd.nextElementSibling.children] : [];
    box.replaceChildren(...items.map((li, i) => {
      const b = h("div.nk-al-d"); b.innerHTML = li.innerHTML;
      return h("div.nk-al-step", { "data-step": i + 1 }, h("div.nk-al-n", {}, String(i + 1)), h("div.nk-al-b", {}, b));
    }));
  });
  return [...(P.tools || []).map(t => t(rerender)), box];
}

// ---------------------------------------------------------------- страница пульта
function subBody(P, sub, rerender, go) {
  const key = `${P.key}:${sub.id}`;
  if (sub.id === "algo") return algoBlock(P, rerender, go);
  if (sub.file) return [...(sub.tools || []).map(t => t(rerender)), textBlock({ key, file: sub.file }, rerender)];
  if (sub.drama) return groupBlock("drama", sub.drama, key, rerender);
  if (sub.dialogues) return groupBlock("dialogues", sub.dialogues, key, rerender);
  return (sub.tools || []).map(t => t(rerender));
}

/** Страница пульта: шапка сцены, её вкладки и содержимое. nav(key) открывает другую страницу. */
export function pageTab(key, rerender, nav) {
  const P = PAGES.find(p => p.key === key), subs = subsOf(P);
  const cur = subs.find(s => s.id === subOf[key]) || subs[0];
  subOf[key] = cur.id;
  const go = (page, sub, text) => {
    if (sub) subOf[page] = sub;
    jump = text ? { text } : null;
    if (page !== key) nav(page); else rerender();
  };
  const sc = P.scene && game.scenes?.find?.(s => s.flags?.[S.MOD]?.scene === P.scene);
  const busy = fn => async ev => { const b = ev.currentTarget; b.disabled = true; try { await fn(); } catch (e) { console.error(e); ui.notifications.error(e.message); } setTimeout(rerender, 250); };
  const head = h("div.nk-pg-head", {},
    h("div.nk-pg-title", {}, P.n ? `СЦЕНА ${P.n} · ${P.tab}` : P.tab),
    sc ? h("span.nk-pg-map", {}, `карта «${sc.name}»${sc.active ? " · сейчас у игроков" : ""}`) : null,
    h("div", { style: "flex:1" }),
    sc ? h("button.nk-btn.small.ghost", { title: "Открыть карту у себя", onclick: busy(() => sc.view()) }, "СМОТРЕТЬ КАРТУ") : null,
    sc ? h("button.nk-btn.small.ghost", { title: "Поставить героев игроков у входа на эту карту", onclick: busy(() => placeHeroes(sc)) }, "ГЕРОИ СЮДА") : null,
    sc ? h("button.nk-btn.small", { title: "Перевести всех игроков на эту карту", disabled: !!sc.active, onclick: busy(() => sc.activate()) }, "ВСЕМ") : null);
  const bar = subs.length > 1 ? h("div.nk-subtabs", {}, subs.map(s => h("button", { class: `nk-subtab ${s === cur ? "on" : ""}`, "data-sub": s.id,
    onclick: () => { subOf[key] = s.id; jump = null; rerender(); } }, s.label))) : null;
  const body = h("div.nk-pg-body", { "data-page": key, "data-subpage": cur.id }, subBody(P, cur, rerender, go));
  requestAnimationFrame(() => applyJump(body));
  return [h("div.nk-pg-top", {}, head, bar), body];
}
