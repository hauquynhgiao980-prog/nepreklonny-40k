/* «Непреклонный» 3.11.1 — пост охраны: убрать постоянный звук у агрегата. Огонь слышно, только когда он вырывается (звук идёт из ролика залпа). */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "post" && (s.width || 0) > 5000);
  if (!scene) throw new Error("Сцены поста на новой карте нет.");
  const ids = scene.sounds.filter(s => s.flags?.[MOD]?.role === "jet").map(s => s.id);
  if (ids.length) await scene.deleteEmbeddedDocuments("AmbientSound", ids);
  log(`звуков у агрегата убрано: ${ids.length}`);
  const api = game.modules.get(MOD)?.api?.dela;
  return { removed: ids.length, sounds: scene.sounds.map(s => [s.flags?.[MOD]?.role, s.radius, s.volume, s.hidden]), code: { fire: typeof api?.post?.fire === "function", active: !!api?.postfx?.active?.() },
    jetVideo: (() => { const t = canvas.tiles?.placeables.find(x => x.document.flags?.[MOD]?.role === "jet-video"), v = t?.sourceElement; return v ? { paused: v.paused, muted: v.muted, loop: v.loop, volume: v.volume, alpha: +(t.mesh?.alpha ?? -1).toFixed(2) } : null; })() };
}
