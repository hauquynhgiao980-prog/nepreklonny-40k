/* «Непреклонный» 3.10.0 — пост охраны на новой карте 5155×4314 (клетка 200).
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
    const roles = new Set(scene.tiles.map(t => t.flags?.[MOD]?.role).filter(Boolean));
    const add = doc.tiles.filter(t => !roles.has(t.flags?.[MOD]?.role));
    if (add.length) await scene.createEmbeddedDocuments("Tile", add, { keepId: true });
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
  // агрегат бьёт, поле стоит, рундуки целы; отсчёт залпов с этой секунды
  await scene.setFlag(MOD, "post", { jet: true, field: true, burned: [], t0: Math.floor(Date.now() / 1000) });

  report.scene = { id: scene.id, name: scene.name, size: [scene.width, scene.height], grid: scene.grid.size, darkness: scene.environment.darknessLevel,
    walls: scene.walls.size, doors: doors.map(w => [w.flags?.[MOD]?.role, w.ds]), lights: scene.lights.size, sounds: scene.sounds.map(s => s.flags?.[MOD]?.role),
    regions: scene.regions.size, tiles: scene.tiles.map(t => [t.flags?.[MOD]?.role, t.elevation, t.hidden, String(t.texture.src).split("/").pop()]) };
  try { await scene.view(); } catch (e) { report.view = String(e?.message ?? e); }
  await new Promise(r => setTimeout(r, 2500));
  const api = game.modules.get(MOD)?.api?.dela;
  report.fx = { hasCode: !!api?.postfx, active: !!api?.postfx?.active?.(), viewing: canvas.scene?.id === scene.id };
  ui.notifications.info(`Пост охраны: новая карта стоит.${api?.postfx ? "" : " Обновите страницу (Ctrl+F5), чтобы подхватить версию 3.10.0 модуля: без неё не будет пламени, поля и перемычек."}`, { permanent: true });
  return report;
}
