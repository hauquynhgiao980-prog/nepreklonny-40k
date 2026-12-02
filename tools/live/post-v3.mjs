/* «Непреклонный» 3.11.0 — пост охраны на новой карте 5155×4314 (клетка 200).
   Создаёт в мире новую сцену «1. Пост охраны»: фон, тайлы-перемычки дверей, болт-пистолет и цепной меч на оружейном шкафу,
   череп-протоколист, стены и двери, свет, звуки, зоны. Прежняя сцена поста не удаляется: она получает имя «… — старая карта»
   и уходит из навигации. Повторный запуск новую сцену не плодит: разметка (стены, свет, звуки, зоны) снимается и ставится заново,
   недостающие тайлы добавляются, жетоны не трогаются. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k";
  const data = await (await fetch(`${foundry.utils.getRoute("claude-live/dl/post-v2/post.json")}?v=${Date.now()}`, { cache: "no-store" })).json();
  const strip = o => {
    if (Array.isArray(o)) return o.map(strip);
    if (o && typeof o === "object") { const r = {}; for (const [k, v] of Object.entries(o)) if (k !== "_key" && k !== "_stats") r[k] = strip(v); return r; }
    return o;
  };
  const doc = strip(data), report = { module: game.modules.get(MOD)?.version };
  const isNew = s => (s.width || 0) > 5000;
  const isOurs = d => !!d.flags?.[MOD]?.markup;

  let scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "post" && isNew(s));
  if (!scene) {
    // прежний пост: в архив, без удаления
    for (const old of game.scenes.filter(s => s.flags?.[MOD]?.scene === "post" || s.name === doc.name)) {
      const name = old.name.includes("старая карта") ? old.name : `${old.name} — старая карта`;
      await old.update({ name, navigation: false, [`flags.${MOD}.scene`]: "post-old" });
      log(`прежняя сцена сохранена как «${name}»`); report.archived = name;
    }
    scene = await Scene.create(doc, { keepId: !game.scenes.has(doc._id) });
    log(`создана сцена «${scene.name}»: ${scene.width}×${scene.height}, клетка ${scene.grid.size}`);
    report.created = true;
  } else {
    for (const [type, coll] of [["Wall", "walls"], ["AmbientLight", "lights"], ["AmbientSound", "sounds"], ["Region", "regions"]]) {
      const ids = scene[coll].filter(isOurs).map(d => d.id);
      if (ids.length) await scene.deleteEmbeddedDocuments(type, ids);
    }
    await scene.createEmbeddedDocuments("Wall", doc.walls, { keepId: true });
    await scene.createEmbeddedDocuments("AmbientLight", doc.lights, { keepId: true });
    await scene.createEmbeddedDocuments("AmbientSound", doc.sounds, { keepId: true });
    await scene.createEmbeddedDocuments("Region", doc.regions, { keepId: true });
    // тайлы: недостающие добавить, у прежних поправить файл, порядок и настройки ролика
    const roleOf = t => t.flags?.[MOD]?.role, add = [], upd = [];
    for (const w of doc.tiles) {
      const have = scene.tiles.find(t => roleOf(t) === roleOf(w));
      if (!have) add.push(w);
      else if (have.texture.src !== w.texture.src || have.sort !== w.sort || have.x !== w.x || have.y !== w.y || have.width !== w.width || have.height !== w.height)
        upd.push({ _id: have.id, "texture.src": w.texture.src, sort: w.sort, x: w.x, y: w.y, width: w.width, height: w.height, video: w.video ?? have.video });
    }
    if (upd.length) await scene.updateEmbeddedDocuments("Tile", upd);
    if (add.length) await scene.createEmbeddedDocuments("Tile", add, { keepId: true });
    report.tilesChanged = { updated: upd.length, added: add.map(roleOf) };
    await scene.update({ "background.src": doc.background.src, environment: doc.environment, thumb: doc.thumb });
    log(`сцена «${scene.name}» уже на новой карте: разметка поставлена заново`);
    report.created = false;
  }
  // раздвижные двери: в паке анимации нет
  const doors = scene.walls.filter(w => w.door);
  try {
    await scene.updateEmbeddedDocuments("Wall", doors.map(w => ({ _id: w.id, animation: { type: "slide", double: true, direction: 1, duration: 700, flip: false, strength: 1 } })));
    report.doorAnim = doors.length;
  } catch (e) { report.doorAnim = `не принято: ${e?.message ?? e}`; }
  // пожар в трубопроводах горит, поле стоит, рундуки целы
  await scene.setFlag(MOD, "post", { jet: true, field: true, burned: [], fire: 0 });

  report.scene = { id: scene.id, name: scene.name, size: [scene.width, scene.height], grid: scene.grid.size, darkness: scene.environment.darknessLevel,
    walls: scene.walls.size, doors: doors.map(w => [w.flags?.[MOD]?.role, w.ds]), lights: scene.lights.size, sounds: scene.sounds.map(s => s.flags?.[MOD]?.role),
    regions: scene.regions.size, tiles: scene.tiles.map(t => [t.flags?.[MOD]?.role, t.elevation, t.hidden, String(t.texture.src).split("/").pop()]) };
  try { await scene.view(); } catch (e) { report.view = String(e?.message ?? e); }
  // замер: 24 секунды кадров в секунду с временем обоих роликов. Вкладку с Foundry на это время не сворачивать
  const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(4000);
  const api = game.modules.get(MOD)?.api?.dela;
  report.fx = { hasCode: !!api?.postfx, fire: typeof api?.post?.fire === "function", active: !!api?.postfx?.active?.(), viewing: canvas.scene?.id === scene.id };
  const vids = canvas.tiles.placeables.filter(t => t.isVideo), el = role => vids.find(t => t.document.flags?.[MOD]?.role === role)?.sourceElement;
  const arm = el("manipulator"), skull = el("servo-skull"), jet = el("jet-video");
  report.videos = { arm: arm ? [arm.videoWidth, Math.round(arm.duration), !arm.paused] : null, skull: skull ? [skull.videoWidth, Math.round(skull.duration), !skull.paused] : null, jet: jet ? [jet.videoWidth, +jet.duration.toFixed(1), !jet.paused] : null };
  const s = [], hidden0 = document.hidden;
  for (let i = 0; i < 96; i++) { let n = 0; const f = () => n++; canvas.app.ticker.add(f); const t0 = performance.now(); await wait(250); canvas.app.ticker.remove(f);
    s.push([Math.round(n / ((performance.now() - t0) / 1000)), arm ? +arm.currentTime.toFixed(1) : null, skull ? +skull.currentTime.toFixed(1) : null]); }
  const f = s.map(x => x[0]);
  report.fps = { hiddenTab: [hidden0, document.hidden], min: Math.min(...f), avg: Math.round(f.reduce((a, b) => a + b, 0) / f.length), below50: f.filter(x => x < 50).length, zero: f.filter(x => x === 0).length, dips: s.filter(x => x[0] < 50).slice(0, 20) };
  ui.notifications.info(`Пост охраны обновлён.${typeof api?.post?.fire === "function" ? "" : " Обновите страницу (Ctrl+F5), чтобы подхватить версию 3.11.0 модуля: без неё не будет кнопок «Огонь» и «Проверка залпа»."}`, { permanent: true });
  return report;
}
