/* «Непреклонный» 3.8.0 — портреты сервиторов блока. Актёру «Сервитор блока» ставится портрет с ключом и кистью,
   жетонам II, IV, VI — портрет с двумя клешнями (у остальных остаётся портрет актёра). Ничего не создаёт и не удаляет. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", T1 = `modules/${MOD}/icons/gen/act1/`, A = `${T1}servitor_a.webp`, B = `${T1}servitor_b.webp`;
  const actor = game.actors.find(a => a.flags?.[MOD]?.cast === "servitor") ?? game.actors.find(a => a.name === "Сервитор блока");
  if (!actor) { log("актёра «Сервитор блока» в мире нет"); return { ok: false }; }
  if (actor.img !== A) await actor.update({ img: A });
  const done = [];
  for (const scene of game.scenes) for (const t of scene.tokens.filter(x => x.flags?.[MOD]?.cast === "servitor")) {
    const img = (t.flags[MOD].n ?? 0) % 2 ? B : A;
    try { if (t.actor && t.actor.img !== img) await t.actor.update({ img }); done.push([t.name, img.split("/").pop()]); }
    catch (e) { done.push([t.name, `не вышло: ${e?.message ?? e}`]); }
  }
  log(`портреты: актёр и ${done.length} жетонов`);
  ui.notifications.info("Сервиторы блока: портреты поставлены.");
  return { ok: true, actor: actor.name, tokens: done };
}
