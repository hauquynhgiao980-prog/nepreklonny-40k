/* «Непреклонный» — замер скорости на сцене поста. Мир не меняет: всё выключается только на экране мастера и возвращается обратно.
   Меряет кадры в секунду: как есть (по полсекунды целый цикл агрегата), без видео-тайлов, без слоя живых эффектов, без того и другого. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", api = game.modules.get(MOD)?.api?.dela, out = {};
  const scene = canvas.scene; out.scene = scene?.name; out.sceneSize = [scene?.width, scene?.height];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const fps = async (ms = 2500) => { let n = 0; const f = () => n++; canvas.app.ticker.add(f); const t0 = performance.now(); await wait(ms); canvas.app.ticker.remove(f); return Math.round(n / ((performance.now() - t0) / 1000)); };
  try { const gl = canvas.app.renderer.gl, e = gl.getExtension("WEBGL_debug_renderer_info"); out.gpu = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?"; } catch { out.gpu = "?"; }
  const r = canvas.app.renderer; out.screen = [r.width, r.height, r.resolution]; out.zoom = +canvas.stage.scale.x.toFixed(2);
  for (const k of ["maxFPS", "performanceMode", "lightAnimation"]) { try { out[k] = game.settings.get("core", k); } catch { out[k] = "?"; } }
  out.counts = { lights: scene.lights.size, lightsAnimated: scene.lights.filter(l => l.config?.animation?.type).length, walls: scene.walls.size, tiles: scene.tiles.size, tokens: scene.tokens.size, sounds: scene.sounds.size };
  out.fx = { code: !!api?.postfx, active: !!api?.postfx?.active?.(), state: api?.post?.state?.(scene) };
  const vids = canvas.tiles.placeables.filter(t => t.isVideo);
  out.videos = vids.map(t => { const v = t.sourceElement; return [t.document.flags?.[MOD]?.role, v?.videoWidth, v?.videoHeight, v ? !v.paused : null, String(t.document.texture.src).split("/").pop()]; });
  // как есть: по полсекунды целый цикл агрегата, с секундой цикла
  const series = [];
  for (let i = 0; i < 22; i++) { const ph = api?.post?.clock ? +api.post.clock(scene).t.toFixed(1) : null; series.push([ph, await fps(500)]); }
  out.asIs = { series, min: Math.min(...series.map(s => s[1])), max: Math.max(...series.map(s => s[1])) };
  const showVid = on => { for (const t of vids) { if (t.mesh) t.mesh.visible = on; try { on ? t.sourceElement?.play?.() : t.sourceElement?.pause?.(); } catch { /* видео нет */ } } };
  try {
    showVid(false); out.noVideo = await fps();
    api?.postfx?.destroy?.(); out.noVideoNoFx = await fps();
    showVid(true); out.noFx = await fps();
  } finally { showVid(true); api?.postfx?.sync?.(); }
  await wait(600); out.back = { fx: !!api?.postfx?.active?.(), fps: await fps(1500) };
  log(`как есть ${out.asIs.min}–${out.asIs.max} к/с, без видео ${out.noVideo}, без эффектов ${out.noFx}, без обоих ${out.noVideoNoFx}`);
  return out;
}
