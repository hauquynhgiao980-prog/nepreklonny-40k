/* «Непреклонный» — второй замер на посту: что именно даёт рывок, когда ролик начинает петлю заново.
   Мир не меняет: ролики ставятся на паузу только на экране мастера, пробные ролики живут 12 секунд и убираются. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", api = game.modules.get(MOD)?.api?.dela, out = {};
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const tiles = canvas.tiles.placeables.filter(t => t.isVideo), by = role => tiles.find(t => t.document.flags?.[MOD]?.role === role);
  const arm = by("manipulator"), skull = by("servo-skull");
  const set = (t, on) => { if (!t) return; if (t.mesh) t.mesh.visible = on; try { on ? t.sourceElement?.play?.() : t.sourceElement?.pause?.(); } catch { /* нет ролика */ } };
  let long = 0; const po = new PerformanceObserver(l => { for (const e of l.getEntries()) long += e.duration; }); try { po.observe({ entryTypes: ["longtask"] }); } catch { /* нет */ }
  // серия: каждые 250 мс — кадры в секунду и время роликов; итог — худшее значение, среднее и где был провал
  const run = async (sec, vids) => {
    const s = []; long = 0;
    for (let i = 0; i < sec * 4; i++) { let n = 0; const f = () => n++; canvas.app.ticker.add(f); const t0 = performance.now(); await wait(250); canvas.app.ticker.remove(f);
      s.push([Math.round(n / ((performance.now() - t0) / 1000)), ...vids.map(v => v ? +v.currentTime.toFixed(1) : null)]); }
    const f = s.map(x => x[0]), min = Math.min(...f), at = s[f.indexOf(min)];
    return { min, avg: Math.round(f.reduce((a, b) => a + b, 0) / f.length), below50: f.filter(x => x < 50).length, worstAt: at.slice(1), longtaskMs: Math.round(long), dips: s.filter(x => x[0] < 50) };
  };
  const probe = async (file, sec = 12) => {       // пробный ролик тем же способом, что тайлы: текстура из видео, обновляется каждый кадр
    const v = document.createElement("video"); v.src = `${foundry.utils.getRoute(file)}?v=${Date.now()}`; v.loop = true; v.muted = true; v.playsInline = true; v.crossOrigin = "anonymous";
    await new Promise((ok, bad) => { v.oncanplay = ok; v.onerror = () => bad(new Error("ролик не открылся: " + file)); v.load(); });
    await v.play(); const tex = PIXI.Texture.from(v), sp = new PIXI.Sprite(tex); const d = arm?.document ?? { x: 2805, y: 154, width: 680, height: 510 };
    sp.position.set(d.x, d.y); sp.width = d.width; sp.height = d.height; sp.elevation = 0; sp.sortLayer = 600; canvas.primary.addChild(sp);
    try { return await run(sec, [v]); } finally { canvas.primary.removeChild(sp); v.pause(); sp.destroy(); tex.destroy(true); v.removeAttribute("src"); v.load(); }
  };
  try {
    out.both = await run(12, [arm?.sourceElement, skull?.sourceElement]);
    set(skull, false); out.armOnly = await run(12, [arm?.sourceElement]);
    set(skull, true); set(arm, false); out.skullOnly = await run(12, [skull?.sourceElement]);
    set(skull, false); out.noVideo = await run(6, []);
    try { out.opaqueVp9 = await probe("claude-live/dl/post-v2/manip_test_opaque.webm"); } catch (e) { out.opaqueVp9 = String(e.message ?? e); }
    try { out.h264 = await probe("claude-live/dl/post-v2/manip_test_h264.mp4"); } catch (e) { out.h264 = String(e.message ?? e); }
    api?.postfx?.destroy?.(); out.noVideoNoFx = await run(6, []);
  } finally { set(arm, true); set(skull, true); api?.postfx?.sync?.(); try { po.disconnect(); } catch { /* нет */ } }
  log(`оба ролика: худшее ${out.both.min}; только манипулятор ${out.armOnly.min}; только череп ${out.skullOnly.min}; без роликов ${out.noVideo.min}`);
  return out;
}
