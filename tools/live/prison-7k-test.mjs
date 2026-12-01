/* Проба: спокойная петля тюремного блока в полном размере 7530×4048, VP9, 15 кадров/с.
   Кладёт поверх карты тайл «Проба 7к» (под потоками воздуха и Осием). Повторный запуск убирает этот тайл. Больше ничего не меняет. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", C = `modules/${MOD}/maps/01_prison_block/`;
  const scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "cells" && (s.width || 0) > 6000);
  if (!scene) { log("новой сцены блока в мире нет"); return { ok: false }; }
  const old = scene.tiles.filter(t => t.flags?.[MOD]?.role === "stage-test").map(t => t.id);
  if (old.length) {
    await scene.deleteEmbeddedDocuments("Tile", old);
    log("проба 7к убрана"); ui.notifications.info("Проба 7к убрана: на карте снова прежнее видео.");
    return { ok: true, test: false };
  }
  const [t] = await scene.createEmbeddedDocuments("Tile", [{ texture: { src: `${C}prison_ambient_7530x4048_15fps.webm` }, x: 0, y: 0, width: scene.width, height: scene.height,
    elevation: 0, sort: 3000, hidden: false, locked: true, alpha: 1, video: { loop: true, autoplay: true, volume: 0 }, flags: { [MOD]: { role: "stage-test" } } }]);
  try { await scene.view(); } catch (e) { /* сцена уже открыта */ }
  log("проба 7к на карте");
  ui.notifications.info("Проба 7к на карте: спокойная петля 7530×4048, 15 кадров/с. Приблизьте и подвигайте карту — смотрите резкость и плавность.", { permanent: true });
  return { ok: true, test: true, tile: t.id };
}
