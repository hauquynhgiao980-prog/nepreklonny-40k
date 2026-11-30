/* «Непреклонный» 3.8.0 — тюремный блок на новой карте 7530×4048 (клетка 200).
   Создаёт в мире новую сцену «0. Тюремный блок»: фон, тайл живой карты, тайл Осия, стены и двери, свет, звуки, зоны,
   семь жетонов сервиторов на постах. Прежняя сцена блока не удаляется: она получает имя «… — старая карта» и уходит из навигации.
   Повторный запуск новую сцену не плодит: разметка (стены, свет, звуки, зоны) снимается и ставится заново, жетоны и тайлы не трогаются. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", T1 = `modules/${MOD}/icons/gen/act1/`;
  const data = await (await fetch(`${foundry.utils.getRoute("claude-live/dl/prison-v2/cells.json")}?v=${Date.now()}`, { cache: "no-store" })).json();
  const strip = o => {
    if (Array.isArray(o)) return o.map(strip);
    if (o && typeof o === "object") { const r = {}; for (const [k, v] of Object.entries(o)) if (k !== "_key" && k !== "_stats") r[k] = strip(v); return r; }
    return o;
  };
  const doc = strip(data), report = {};
  const isNew = s => (s.width || 0) > 6000;
  const isOurs = d => !!d.flags?.[MOD]?.markup;

  let scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "cells" && isNew(s));
  if (!scene) {
    // прежний блок: в архив, без удаления
    for (const old of game.scenes.filter(s => s.flags?.[MOD]?.scene === "cells" || s.name === doc.name)) {
      const name = old.name.includes("старая карта") ? old.name : `${old.name} — старая карта`;
      await old.update({ name, navigation: false, [`flags.${MOD}.scene`]: "cells-old" });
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

  // сервиторы: актёр и семь жетонов на постах (маршруты ведёт модуль, кнопка «Включить сервиторов» в пульте)
  const MAP_H = 4048, CELL_X = [870, 2465, 4059, 5654], ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
  const P = (n, x, y, face) => ({ p: [x + CELL_X[(n - 1) % 4] - CELL_X[0], n >= 5 ? MAP_H - y : y], face: n >= 5 ? (540 - face) % 360 : face });
  const CELL = [[1310, 690, 180], [1330, 930, 90], [1600, 1040, 0], [1790, 955, 180]];
  const POST = [P(1, ...CELL[0]), P(2, ...CELL[1]), P(3, ...CELL[3]), P(4, ...CELL[0]), P(5, ...CELL[2]),
    { p: [2864, 2235], face: 0 }, { p: [4459, 2235], face: 0 }];
  const FACE = [1, 2, 3, 4, 1, 2, 3], MIRROR = [false, false, false, false, true, true, true];
  const have = new Set(scene.tokens.filter(t => t.flags?.[MOD]?.cast === "servitor").map(t => t.flags[MOD].n));
  const miss = POST.map((_, n) => n).filter(n => !have.has(n));
  if (miss.length) {
    let actor = game.actors.find(a => a.flags?.[MOD]?.cast === "servitor") ?? game.actors.find(a => a.name === "Сервитор блока");
    if (!actor) {
      let folder = game.folders.find(f => f.type === "Actor" && f.name === "Акт I — персонажи мастера");
      folder ??= await Folder.create({ name: "Акт I — персонажи мастера", type: "Actor", color: "#3a0f3a" });
      const ab = v => ({ value: v });
      actor = await Actor.create({ name: "Сервитор блока", type: "npc", img: `${T1}servitor.webp`, folder: folder.id,
        system: {
          abilities: { str: ab(15), dex: ab(8), con: ab(15), int: ab(3), wis: ab(8), cha: ab(1) },
          attributes: { hp: { value: 22, max: 22, formula: "3d8 + 9" }, ac: { calc: "flat", flat: 13 }, movement: { walk: "20", units: "ft" } },
          details: { cr: 0.5, alignment: "Без мировоззрения", type: { value: "construct", subtype: "сервитор" },
            biography: { value: "<p>Сервитор блока 12-Т: плоть осуждённого, железо и один протокол. Обслуживает стазис-камеры и пульты коридора. На героев не нападает; при пожарной тревоге ведёт их в ниши.</p>" } },
          traits: { size: "med" },
        },
        prototypeToken: { name: "Сервитор", displayName: 20, actorLink: false, disposition: 0, width: 1, height: 1, lockRotation: false,
          texture: { src: `${T1}token_servitor_1.webp`, scaleX: 1.1, scaleY: 1.1 }, displayBars: 0 },
        flags: { [MOD]: { cast: "servitor" } } });
      log(`создан актёр «${actor.name}»`);
    }
    const gs = scene.grid.size, docs = [];
    for (const n of miss) {
      const base = (await actor.getTokenDocument({ x: 0, y: 0 })).toObject(), w = POST[n];
      docs.push({ ...base, name: `Сервитор ${ROMAN[n]}`, x: Math.round(w.p[0] - gs / 2), y: Math.round(w.p[1] - gs / 2), rotation: w.face,
        width: 1, height: 1, hidden: false, lockRotation: false, disposition: 0, displayName: 20, displayBars: 0,
        texture: { ...(base.texture || {}), src: `${T1}token_servitor_${FACE[n]}.webp`, scaleX: MIRROR[n] ? -1.1 : 1.1, scaleY: 1.1 },
        flags: { ...(base.flags || {}), [MOD]: { ...(base.flags?.[MOD] || {}), cast: "servitor", n } } });
    }
    await scene.createEmbeddedDocuments("Token", docs);
    log(`сервиторов на постах: ${docs.length}`);
  }
  report.scene = { id: scene.id, name: scene.name, size: [scene.width, scene.height], grid: scene.grid.size, darkness: scene.environment.darknessLevel,
    walls: scene.walls.size, doors: doors.map(w => [w.flags?.[MOD]?.role, w.ds]), lights: scene.lights.size, sounds: scene.sounds.size, regions: scene.regions.size,
    tiles: scene.tiles.map(t => [t.flags?.[MOD]?.role, t.hidden, String(t.texture.src).split("/").pop()]),
    servitors: scene.tokens.filter(t => t.flags?.[MOD]?.cast === "servitor").map(t => [t.name, t.x, t.y]) };
  try { await scene.view(); } catch (e) { report.view = String(e?.message ?? e); }
  ui.notifications.info("Тюремный блок: новая карта стоит. Обновите страницу (Ctrl+F5), чтобы подхватить версию 3.8.0 модуля.", { permanent: true });
  return report;
}
