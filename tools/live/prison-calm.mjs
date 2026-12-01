/* Вернуть тюремный блок в состояние «до удара» — то же, что повторное нажатие «Удар» в пульте (модуль сам переспросит), —
   и проверить, что слой живых эффектов встал на карту. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", api = game.modules.get(MOD)?.api?.dela, out = {};
  const scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "cells" && (s.width || 0) > 6000);
  if (!scene || !api?.impact || !api?.blockfx) { log("нет сцены блока или код модуля старый (нужен Ctrl+F5)"); return { ok: false, hasBlockfx: !!api?.blockfx }; }
  if (canvas.scene?.id !== scene.id) await scene.view();
  out.before = api.impact.state(scene);
  if (out.before.step >= 1) await api.impact.hit(scene);            // модуль спросит «вернуть блок как до удара?»
  await new Promise(r => setTimeout(r, 2500));
  out.after = api.impact.state(scene);
  const errs = [], orig = console.error;
  console.error = (...a) => { errs.push(a.map(x => (x && x.stack) ? String(x.stack).slice(0, 600) : String(x)).join(" ").slice(0, 900)); orig.apply(console, a); };
  try { api.blockfx.sync(); } catch (e) { errs.push("throw: " + String(e?.stack ?? e).slice(0, 600)); }
  console.error = orig;
  await new Promise(r => setTimeout(r, 1500));
  out.active = api.blockfx.active(); out.errors = errs;
  out.tiles = scene.tiles.map(t => [t.flags?.[MOD]?.role ?? "", t.flags?.[MOD]?.stage ?? "", t.hidden]);
  const kids = canvas.primary.children, mine = kids.filter(c => c.sortLayer === 600 && !c.document && c.children?.length > 10);
  out.layer = mine.map(c => ({ kids: c.children.length, visible: c.visible, renderable: c.renderable, worldAlpha: c.worldAlpha, index: kids.indexOf(c), of: kids.length }));
  out.fps = Math.round(canvas.app.ticker.FPS);
  log(`блок: шаг ${out.before.step} → ${out.after.step}; слой эффектов ${out.active ? "стоит" : "не стоит"}`);
  ui.notifications.info(out.after.step >= 1 ? "Блок остался после удара: возврат не подтверждён." : `Блок как до удара. Слой живых эффектов ${out.active ? "на карте" : "НЕ встал"}.`);
  return { ok: true, ...out };
}
