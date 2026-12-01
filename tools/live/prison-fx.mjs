/* «Непреклонный» 3.9.0 — тюремный блок без большого видео: чёткая карта и живые эффекты модуля.
   Удаляет тайл «Проба 7к». Если блок сейчас «до удара» — удаляет и тайл спокойной петли (после удара ролик остаётся).
   Сами эффекты рисует модуль 3.9.0 после обновления страницы. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k";
  const scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "cells" && (s.width || 0) > 6000);
  if (!scene) { log("новой сцены блока в мире нет"); return { ok: false }; }
  const role = d => d.flags?.[MOD]?.role;
  const after = (scene.flags?.[MOD]?.impact?.step ?? 0) >= 1;
  const gone = scene.tiles.filter(t => role(t) === "stage-test" || (role(t) === "stage" && !after)).map(t => t.id);
  if (gone.length) await scene.deleteEmbeddedDocuments("Tile", gone);
  log(`тайлов убрано: ${gone.length}; блок сейчас ${after ? "после удара" : "до удара"}`);
  ui.notifications.info(after
    ? "Блок: проба 7к убрана. Обновите страницу (Ctrl+F5), затем нажмите «Удар» ещё раз, чтобы вернуть блок, — увидите чёткую карту с живыми эффектами."
    : "Блок: большое видео убрано. Обновите страницу (Ctrl+F5) — на чёткой карте появятся живые эффекты.", { permanent: true });
  return { ok: true, removed: gone.length, after, tiles: scene.tiles.map(t => [role(t), t.hidden]) };
}
