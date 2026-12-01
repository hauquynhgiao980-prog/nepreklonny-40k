/* «Непреклонный» 3.8.2 — тюремный блок: свет как до удара, туман снят, вместо него потоки воздуха.
   Показывает все источники света сцены и возвращает тьму 0,25; снимает погодный туман и область «без дыма»;
   кладёт в коридор прозрачный тайл потоков воздуха (виден после удара). Удаляет только служебную область дыма, если она есть. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", C = `modules/${MOD}/maps/01_prison_block/`;
  const scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "cells" && (s.width || 0) > 6000);
  if (!scene) { log("новой сцены блока в мире нет"); return { ok: false }; }
  const role = d => d.flags?.[MOD]?.role;
  const after = (scene.flags?.[MOD]?.impact?.step ?? 0) >= 1;
  const lit = scene.lights.filter(l => role(l) && l.hidden).map(l => ({ _id: l.id, hidden: false }));
  if (lit.length) await scene.updateEmbeddedDocuments("AmbientLight", lit);
  const fog = scene.regions.filter(r => role(r) === "smoke-clear").map(r => r.id);
  if (fog.length) await scene.deleteEmbeddedDocuments("Region", fog);
  const upd = {};
  if (Math.abs((scene.environment?.darknessLevel ?? 0) - 0.25) > 0.01) upd["environment.darknessLevel"] = 0.25;
  if (scene.weather) upd.weather = "";
  if (Object.keys(upd).length) await scene.update(upd);
  const osiy = scene.tiles.filter(t => role(t) === "osiy" && t.sort < 5000).map(t => ({ _id: t.id, sort: 5000 }));
  if (osiy.length) await scene.updateEmbeddedDocuments("Tile", osiy);
  let air = scene.tiles.find(t => role(t) === "air");
  if (!air) {
    [air] = await scene.createEmbeddedDocuments("Tile", [{ texture: { src: `${C}air_flow_3256x336.webm` }, x: 424, y: 1690, width: 6512, height: 672,
      elevation: 0, sort: 4000, hidden: !after, locked: true, alpha: 1, video: { loop: true, autoplay: after, volume: 0 }, flags: { [MOD]: { role: "air" } } }]);
  } else if (!!air.hidden === after) await air.update({ hidden: !after, "video.autoplay": after }, { playVideo: after, offset: 0 });
  log(`источников показано: ${lit.length}; туман ${"weather" in upd ? "снят" : "не стоял"}; тайл воздуха ${after ? "виден" : "ждёт удара"}`);
  ui.notifications.info("Тюремный блок: лампы возвращены, туман снят, в коридоре потоки воздуха. Обновите страницу (Ctrl+F5) — версия 3.8.2.", { permanent: true });
  return { ok: true, shown: lit.length, after, weather: scene.weather || "", darkness: scene.environment.darknessLevel, air: [air.id, air.hidden] };
}
