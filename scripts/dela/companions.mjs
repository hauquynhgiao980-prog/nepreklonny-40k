// Доверие попутчиков: Крюк, Тихий Сол, Варро. Тайный счёт мастера на пульте (в «Деле»), от нуля.
// По счёту в ключевой момент — свой исход: предаст, встанет на колени и не ударит, или останется с героями.
// Кнопки исхода меняют токен попутчика на открытой сцене: враг, ушёл (спрятан) или союзник.
import * as S from "./state.mjs";
import { h } from "./ui.mjs";
import { points } from "./texts.mjs";

const MOD = S.MOD;

export const COMPANIONS = {
  kryuk: {
    name: "Крюк", moment: "на «На колени, агнцы!»",
    plus: "оружие или костюм; заступились; Комиссар обещал прощение или взял под команду; поделились стимулятором",
    minus: "угрожали, обыскивали грубо, держали на прицеле; погнали первым под огонь; при нём говорили, что сдадут или пристрелят",
    outcome: v => v <= 0 ? { k: "h", label: "предаст" } : v <= 2 ? { k: "n", label: "встанет на колени, не ударит" } : { k: "l", label: "не встанет — с вами" },
  },
  sol: {
    name: "Тихий Сол", moment: "на «На колени, агнцы!»",
    plus: "Исповедник отпустил грехи или помолился с ним (+2); заступились, когда над ним смеялись; Псайкер заглушил голос в нём; перевязали, дали воды",
    minus: "отняли чётки, грубо обыскали; угрожали ему или Крюку; нашли звезду на запястье и ударили (−2)",
    outcome: v => v <= 1 ? { k: "h", label: "предаст" } : v === 2 ? { k: "n", label: "встанет на колени, не ударит" } : { k: "l", label: "не встанет — с вами" },
  },
  varro: {
    name: "Варро", moment: "после «На колени» в галерее",
    plus: "стимулятор или лечение; прикрыли собой; оставили образок; Исповедник выслушал исповедь; сдержали слово",
    minus: "угрожали; погнали первым под огонь; отняли образок; бросили",
    outcome: v => v >= 2 ? { k: "l", label: "сорвёт образок — с вами" } : { k: "h", label: "встанет на колени, ударит в спину" },
  },
};

export const trustOf = (st, id) => Number(st.trust?.[id] ?? 0);

/** Токены попутчика на открытой сцене (по флагу cast). */
const tokensOf = id => (canvas?.scene?.tokens ?? []).filter(t => t.flags?.[MOD]?.cast === id);

async function apply(id, how) {
  const toks = tokensOf(id);
  if (!toks.length) return ui.notifications.warn(`${COMPANIONS[id].name}: на открытой сцене токена нет. Покажите его во вкладке «Карты» → «Персонажи».`);
  const D = CONST.TOKEN_DISPOSITIONS;
  const upd = toks.map(t => how === "gone" ? { _id: t.id, hidden: true } : { _id: t.id, hidden: false, disposition: how === "foe" ? D.HOSTILE : D.FRIENDLY });
  await canvas.scene.updateEmbeddedDocuments("Token", upd);
  ui.notifications.info(`${COMPANIONS[id].name}: ${how === "foe" ? "теперь враг" : how === "gone" ? "ушёл, токен спрятан" : "теперь с героями"}.`);
}

/** Блок для сценария: счёт, исход, кнопки. withApply — показать кнопки исхода (зал, галерея). */
export function trustTool(ids, title, { withApply = false, callout = false } = {}) {
  return rerender => {
    const st = S.get();
    const set = (id, v) => S.update(s => { s.trust = { ...(s.trust || {}) }; s.trust[id] = v; }).then(rerender);
    const rows = ids.map(id => {
      const C = COMPANIONS[id], v = trustOf(st, id), out = C.outcome(v);
      return h("div.nk-g-row", { "data-trust": id },
        h("div.nk-g-lab", {}, C.name.toUpperCase()),
        h("button.nk-btn.small", { title: "Доверие −1", onclick: () => set(id, v - 1) }, "−"),
        h("b.nk-trust-v", {}, String(v)),
        h("button.nk-btn.small", { title: "Доверие +1", onclick: () => set(id, v + 1) }, "+"),
        h("span", { class: `nk-trust-o ${out.k}` }, `${C.moment}: ${out.label}`),
        withApply ? h("span.nk-trust-a", {},
          h("button.nk-btn.small", { title: "Токен становится врагом", onclick: () => apply(id, "foe").then(rerender) }, "ПРЕДАЛ"),
          h("button.nk-btn.small", { title: "Токен прячется: ушёл к своим", onclick: () => apply(id, "gone").then(rerender) }, "УШЁЛ"),
          h("button.nk-btn.small", { title: "Токен становится союзником", onclick: () => apply(id, "ally").then(rerender) }, "С ВАМИ")) : null);
    });
    // зов вожака: кто из героев склонился к Ереси
    let call = null;
    if (callout) {
      const lean = Object.values(st.roster || {}).map(aid => st.heroes?.[aid]).filter(Boolean).filter(x => { const p = points(x, 3, true); return p.h > p.l; }).map(x => x.name);
      call = h("div.nk-g-small", {}, lean.length ? `Зов вожака: ${lean.join(", ")} — Ереси больше, чем Света. Вожак зовёт по имени (см. «Зов вожака» ниже).` : "Зов вожака: сейчас никто из героев не склонился к Ереси — вожак никого не зовёт.");
    }
    return h("div.nk-g-tools", {},
      h("div.nk-g-th", {}, title), ...rows, call,
      h("div.nk-g-small", {}, ids.map(id => `${COMPANIONS[id].name}: +1 — ${COMPANIONS[id].plus}; −1 — ${COMPANIONS[id].minus}.`).join(" ")));
  };
}
