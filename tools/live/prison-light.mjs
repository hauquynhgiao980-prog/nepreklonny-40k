/* «Непреклонный» 3.8.1 — тюремный блок, свет. После удара в дыму точечный свет давал круги.
   Удаляет шесть источников, которые ставились только на «после удара» (пять аварийных в коридоре и свет раны в камере IV);
   лампам убирает яркое ядро и смягчает спад; приводит свет сцены к её нынешнему шагу: после удара все источники скрыты, свет ровный. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k";
  const scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "cells" && (s.width || 0) > 6000);
  if (!scene) { log("новой сцены блока в мире нет"); return { ok: false }; }
  const role = l => l.flags?.[MOD]?.role;
  const gone = scene.lights.filter(l => role(l) === "alarm" || role(l) === "breach").map(l => l.id);
  if (gone.length) await scene.deleteEmbeddedDocuments("AmbientLight", gone);
  const lamps = scene.lights.filter(l => role(l) === "lamp");
  if (lamps.length) await scene.updateEmbeddedDocuments("AmbientLight", lamps.map(l => ({ _id: l.id, "config.bright": l.config.dim >= 18 ? 3 : 2, "config.attenuation": 0.8 })));
  const after = (scene.flags?.[MOD]?.impact?.step ?? 0) >= 1;
  const flip = scene.lights.filter(l => role(l) && !!l.hidden !== after).map(l => ({ _id: l.id, hidden: after }));
  if (flip.length) await scene.updateEmbeddedDocuments("AmbientLight", flip);
  const dark = after ? 0.35 : 0.25;
  if (Math.abs((scene.environment?.darknessLevel ?? 0) - dark) > 0.01) await scene.update({ "environment.darknessLevel": dark });
  log(`удалено источников: ${gone.length}; ламп смягчено: ${lamps.length}; сейчас ${after ? "после удара — источники скрыты" : "до удара — источники горят"}`);
  ui.notifications.info("Тюремный блок: свет поправлен. Обновите страницу (Ctrl+F5), чтобы подхватить версию 3.8.1.", { permanent: true });
  return { ok: true, removed: gone.length, lamps: lamps.length, after, lights: scene.lights.size, darkness: scene.environment.darknessLevel };
}
