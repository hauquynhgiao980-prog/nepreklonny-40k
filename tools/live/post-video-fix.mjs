/* «Непреклонный» 3.10.3 — пост охраны: ролики без рывка на перезапуске петли, потом замер.
   Меняет в мире: у тайлов манипулятора и черепа новые файлы роликов (по минуте вместо 10 секунд), добавляет неподвижную рамку вокруг лампы.
   Потом 24 секунды меряет кадры в секунду. Вкладку с Foundry на это время не сворачивать: в свёрнутой вкладке браузер кадры не рисует. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", api = game.modules.get(MOD)?.api?.dela, out = {};
  const data = await (await fetch(`${foundry.utils.getRoute("claude-live/dl/post-v2/post.json")}?v=${Date.now()}`, { cache: "no-store" })).json();
  const scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "post" && (s.width || 0) > 5000);
  if (!scene) throw new Error("Сцены поста на новой карте нет: сначала действие post-v2.");
  const strip = o => { if (Array.isArray(o)) return o.map(strip); if (o && typeof o === "object") { const r = {}; for (const [k, v] of Object.entries(o)) if (k !== "_key" && k !== "_stats") r[k] = strip(v); return r; } return o; };
  const want = strip(data.tiles), roleOf = t => t.flags?.[MOD]?.role, upd = [], add = [];
  for (const w of want) {
    const have = scene.tiles.find(t => roleOf(t) === roleOf(w));
    if (!have) add.push(w);
    else if (have.texture.src !== w.texture.src || have.sort !== w.sort) upd.push({ _id: have.id, "texture.src": w.texture.src, sort: w.sort });
  }
  if (upd.length) await scene.updateEmbeddedDocuments("Tile", upd);
  if (add.length) await scene.createEmbeddedDocuments("Tile", add, { keepId: true });
  out.changed = { updated: upd.length, added: add.map(roleOf) };
  out.tiles = scene.tiles.map(t => [roleOf(t), t.sort, String(t.texture.src).split("/").pop()]);
  if (canvas.scene?.id !== scene.id) { try { await scene.view(); } catch (e) { out.view = String(e?.message ?? e); } }
  const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(4000);
  const vids = canvas.tiles.placeables.filter(t => t.isVideo), el = role => vids.find(t => roleOf(t.document) === role)?.sourceElement;
  const arm = el("manipulator"), skull = el("servo-skull");
  out.videos = [arm, skull].map(v => v ? [v.videoWidth, v.videoHeight, Math.round(v.duration), !v.paused] : null);
  out.hiddenTab = document.hidden;
  const s = [];
  for (let i = 0; i < 96; i++) { let n = 0; const f = () => n++; canvas.app.ticker.add(f); const t0 = performance.now(); await wait(250); canvas.app.ticker.remove(f);
    s.push([Math.round(n / ((performance.now() - t0) / 1000)), arm ? +arm.currentTime.toFixed(1) : null, skull ? +skull.currentTime.toFixed(1) : null, api?.post?.clock ? +api.post.clock(scene).t.toFixed(1) : null]); }
  const f = s.map(x => x[0]);
  out.fps = { min: Math.min(...f), avg: Math.round(f.reduce((a, b) => a + b, 0) / f.length), below50: f.filter(x => x < 50).length, zero: f.filter(x => x === 0).length, dips: s.filter(x => x[0] < 50).slice(0, 24) };
  out.hiddenTabAfter = document.hidden;
  log(`ролики заменены: ${upd.length}, добавлено: ${add.length}; кадров в секунду в среднем ${out.fps.avg}, худшее ${out.fps.min}, провалов ниже 50: ${out.fps.below50} из 96`);
  return out;
}
