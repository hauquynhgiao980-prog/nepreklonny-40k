/* «Непреклонный» — склепы, проба в Foundry: карта 5400×2800, свет, стены, тайлы проходов, сервиторы на обходе, живой слой.
   mode "build": создаёт отдельную сцену «Склепы — проба» (флаг scene: "crypts") или ставит её разметку заново; другие сцены не трогает.
     Стены: обычные по внешнему краю склепов, у проходов и проёма; невидимые (только движение) по краю пола и вокруг шести саркофагов —
     сквозь саркофаг не пройти. Свет в духе поста: свечи, саркофаги, когитаторы, люмен-полосы (барахлящая — без света).
     Жетоны пробы: герой и четыре сервитора; сервиторы ходят по маршрутам в обход саркофагов, пока открыта страница.
   mode "rec": пишет два ролика прямо с холста Foundry (средний склеп с камерой за героем и вся карта), сохраняет их в загрузки
     браузера и кладёт копию на сервер в claude-live/rec. Пока идёт запись, вкладку с Foundry не сворачивать и мышью по карте не водить. */
export default async function ({ cue, log, sleep }) {
  const MOD = "nepreklonny-40k", ROOT = `modules/${MOD}/maps/crypts`, T1 = `modules/${MOD}/icons/gen/act1/`;
  const mode = cue?.mode ?? "build", report = { mode, module: game.modules.get(MOD)?.version };
  const route = p => foundry.utils.getRoute(p);
  const { CRYPT } = await import(route(`modules/${MOD}/scripts/dela/crypt-layout.mjs`));
  const G = (globalThis.nkCryptTest ??= { gen: 0 });

  // ------------------------------------------------------------ разметка
  const GAP = [1110, 1560], o = r => 1800 * (r - 1), M = role => ({ [MOD]: { markup: true, role } });
  const walls = [];
  const W = (x1, y1, x2, y2, kind = "wall") => walls.push({ c: [x1, y1, x2, y2].map(Math.round), move: 20,
    light: kind === "move" ? 0 : 20, sight: kind === "move" ? 0 : 20, sound: kind === "move" ? 0 : 20,
    dir: 0, door: kind === "door" ? 1 : 0, ds: 0, flags: M(kind) });
  for (const r of [0, 1, 2]) {
    const X0 = 78 + 1800 * r, X1 = 1727 + 1800 * r, Y0 = 34, Y1 = 2765, L = r > 0, R = r < 2;
    W(X0, Y0, X1, Y0);
    if (L) { W(X0, Y0, X0, GAP[0]); W(X0, GAP[1], X0, Y1); } else W(X0, Y0, X0, Y1);
    if (R) { W(X1, Y0, X1, GAP[0]); W(X1, GAP[1], X1, Y1); } else W(X1, Y0, X1, Y1);
    if (r === 1) { W(X0, Y1, 2550, Y1); W(2860, Y1, X1, Y1); W(2550, Y1, 2860, Y1, "door"); W(2550, 2500, 2550, Y1); W(2860, 2500, 2860, Y1); }
    else W(X0, Y1, X1, Y1);
    // край пола: стены лишь для движения — стены-проекции видны, но на них не встать
    const F0 = 2150 + o(r), F1 = 3260 + o(r), FT = 520, FB = 2500;
    W(F0, FT, F1, FT, "move");
    if (L) { W(F0, FT, F0, GAP[0], "move"); W(F0, GAP[1], F0, FB, "move"); } else W(F0, FT, F0, FB, "move");
    if (R) { W(F1, FT, F1, GAP[0], "move"); W(F1, GAP[1], F1, FB, "move"); } else W(F1, FT, F1, FB, "move");
    if (r === 1) { W(F0, FB, 2550, FB, "move"); W(2860, FB, F1, FB, "move"); } else W(F0, FB, F1, FB, "move");
    // саркофаги — препятствие
    for (const [a, b] of [[2330, 2595], [2815, 3080]]) {
      const x0 = a + o(r), x1 = b + o(r), y0 = 1060, y1 = 1975;
      W(x0, y0, x1, y0, "move"); W(x1, y0, x1, y1, "move"); W(x1, y1, x0, y1, "move"); W(x0, y1, x0, y0, "move");
    }
  }
  for (const k of [0, 1]) { const a = 1460 + 1800 * k, b = 2150 + 1800 * k; W(a, GAP[0], b, GAP[0]); W(a, GAP[1], b, GAP[1]); }

  const lights = [];
  const Lt = (x, y, role, cfg) => lights.push({ x: Math.round(x), y: Math.round(y), rotation: 0, walls: true, vision: false, hidden: false,
    config: { angle: 360, coloration: 1, luminosity: 0.5, saturation: 0, contrast: 0, shadows: 0, negative: false, priority: 0, darkness: { min: 0, max: 1 }, ...cfg },
    flags: M(role) });
  const FAULTY = [0, -1, 1];
  CRYPT.rooms.forEach((R, r) => {
    for (const [x, y] of R.candles) Lt(x, y, "candle", y > 2500
      ? { dim: 7, bright: 2, color: "#ff9438", alpha: 0.3, attenuation: 0.5, animation: { type: "flame", speed: 4, intensity: 3, reverse: false } }
      : { dim: 5, bright: 1.5, color: "#ffa550", alpha: 0.26, attenuation: 0.5, animation: { type: "flame", speed: 4, intensity: 3, reverse: false } });
    for (const [x, y, w, h] of R.capsules) Lt(x + w / 2, y + h / 2, "capsule",
      { dim: 8, bright: 2, color: "#5fb4ff", alpha: 0.2, attenuation: 0.8, animation: { type: "pulse", speed: 1, intensity: 1, reverse: false } });
    const sx = R.screens.reduce((s, v) => s + v[0], 0) / R.screens.length, sy = R.screens.reduce((s, v) => s + v[1], 0) / R.screens.length;
    Lt(sx, sy + 40, "screen", { dim: 5, bright: 1.5, color: "#62f0c8", alpha: 0.22, attenuation: 0.5, animation: { type: "pulse", speed: 1, intensity: 1, reverse: false } });
    const bad = R.strips.at(FAULTY[r]);
    for (const s of R.strips) if (s !== bad && s[3] >= 300) Lt(s[0], s[1], "lamp",
      { dim: 9, bright: 2, color: "#d9ecff", alpha: 0.14, attenuation: 0.8, animation: { type: "torch", speed: 1, intensity: 1, reverse: false } });
  });

  const ROLE = { door_M: "lintel-door", pass_L: "lintel-pass-l", pass_R: "lintel-pass-r" };
  const tiles = CRYPT.tiles.map(t => ({ texture: { src: `${ROOT}/tiles/${t.name}.webp` }, x: t.x, y: t.y, width: t.w, height: t.h,
    elevation: 1, sort: 100, locked: true, hidden: false, alpha: 1, occlusion: { mode: 0, alpha: 0 }, restrictions: { light: false, weather: false },
    flags: { [MOD]: { role: ROLE[t.name] } } }));

  // ------------------------------------------------------------ жетоны пробы: центр, поворот (0 вниз, 90 влево, 180 вверх, 270 вправо), пауза
  const SERV = [
    { name: "Сервитор склепа I", face: 1, mirror: false, route: [[3160, 800, 270, 2.5], [3165, 2200, 270, 2], [2960, 2240, 180, 3]] },
    { name: "Сервитор склепа II", face: 2, mirror: false, route: [[2705, 2300, 0, 2.5], [2705, 1500, 90, 2], [2705, 1500, 270, 2], [2705, 2300, 0, 1], [2290, 2330, 90, 3]] },
    { name: "Сервитор склепа III", face: 3, mirror: true, route: [[905, 700, 180, 3], [905, 1500, 90, 2], [905, 2300, 0, 2.5], [1360, 2250, 270, 2]] },
    { name: "Сервитор склепа IV", face: 4, mirror: true, route: [[4505, 2300, 0, 2], [4505, 900, 180, 3], [4960, 850, 270, 2.5]] },
  ];
  const HERO_PATH = [[2600, 720], [2240, 900], [2240, 1335], [1860, 1335], [1370, 1335]];
  const servActor = game.actors.find(a => a.flags?.[MOD]?.cast === "servitor") ?? game.actors.find(a => a.name === "Сервитор блока");
  const heroActor = game.actors.find(a => a.type === "character" && a.hasPlayerOwner) ?? game.actors.find(a => a.type === "character");
  async function tokenDocs() {
    const out = [];
    for (const s of SERV) {
      const [cx, cy, face] = s.route[0];
      const base = servActor ? (await servActor.getTokenDocument({ x: 0, y: 0 })).toObject() : {};
      out.push({ ...base, name: s.name, x: cx - 100, y: cy - 100, rotation: face, width: 1, height: 1, hidden: false, lockRotation: false,
        disposition: 0, displayName: 20, displayBars: 0, actorLink: false,
        texture: { ...(base.texture || {}), src: `${T1}token_servitor_${s.face}.webp`, scaleX: s.mirror ? -1.1 : 1.1, scaleY: 1.1 },
        flags: { ...(base.flags || {}), [MOD]: { cryptTest: "servitor", route: s.route } } });
    }
    if (heroActor) {
      const base = (await heroActor.getTokenDocument({ x: 0, y: 0 })).toObject(), [cx, cy] = HERO_PATH[0];
      out.push({ ...base, x: cx - 100, y: cy - 100, hidden: false, flags: { ...(base.flags || {}), [MOD]: { ...(base.flags?.[MOD] || {}), cryptTest: "hero" } } });
    }
    return out;
  }

  // ------------------------------------------------------------ сцена
  const env = { darknessLevel: 0.25, globalLight: { enabled: true, alpha: 0.5, bright: false, color: null, coloration: 1, luminosity: 0, saturation: 0, contrast: 0, shadows: 0, darkness: { min: 0, max: 0.6 } } };
  const sceneData = { name: "Склепы — проба", navigation: true, width: 5400, height: 2800, padding: 0, backgroundColor: "#000000",
    background: { src: `${ROOT}/crypt_row_5400x2800.webp` },
    grid: { type: 1, size: 200, distance: 5, units: "ft", style: "solidLines", thickness: 1, color: "#000000", alpha: 0.15 },
    tokenVision: true, environment: env, initial: { x: 2700, y: 1400, scale: 0.35 }, flags: { [MOD]: { scene: "crypts" } } };
  let scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "crypts");
  const test = () => scene.tokens.filter(t => t.flags?.[MOD]?.cryptTest);

  if (mode === "build") {
    G.gen++;                                                       // прежние обходы, если были, останавливаются
    if (!scene) {
      scene = await Scene.create({ ...sceneData, walls, lights, tiles, tokens: await tokenDocs() });
      log(`создана сцена «${scene.name}»`); report.created = true;
    } else {
      await scene.update({ background: sceneData.background, environment: env, grid: sceneData.grid, padding: 0, width: 5400, height: 2800 });
      for (const [type, coll] of [["Wall", "walls"], ["AmbientLight", "lights"]]) {
        const ids = scene[coll].filter(d => d.flags?.[MOD]?.markup).map(d => d.id); if (ids.length) await scene.deleteEmbeddedDocuments(type, ids);
      }
      const tIds = scene.tiles.filter(t => String(t.flags?.[MOD]?.role ?? "").startsWith("lintel")).map(t => t.id);
      if (tIds.length) await scene.deleteEmbeddedDocuments("Tile", tIds);
      const kIds = test().map(t => t.id); if (kIds.length) await scene.deleteEmbeddedDocuments("Token", kIds);
      await scene.createEmbeddedDocuments("Wall", walls); await scene.createEmbeddedDocuments("AmbientLight", lights);
      await scene.createEmbeddedDocuments("Tile", tiles); await scene.createEmbeddedDocuments("Token", await tokenDocs());
      log(`сцена «${scene.name}» уже была: разметка и жетоны пробы поставлены заново`); report.created = false;
    }
    try { const t = await scene.createThumbnail(); if (t?.thumb) await scene.update({ thumb: t.thumb }); } catch (e) { report.thumb = String(e?.message ?? e); }
  }
  if (!scene) return { ...report, error: "сцены склепов нет: сначала mode build" };

  // ------------------------------------------------------------ на холст, живой слой
  if (canvas.scene?.id !== scene.id) { await scene.view(); await sleep(2500); }
  for (let i = 0; i < 40 && !(canvas.ready && canvas.scene?.id === scene.id); i++) await sleep(250);
  let FX = game.modules.get(MOD)?.api?.dela?.cryptfx;               // модуль новой версии ставит слой сам
  if (!FX) {
    FX = globalThis.nkCryptFx ?? await import(route(`modules/${MOD}/scripts/dela/cryptfx.mjs`));
    if (!globalThis.nkCryptFx) {
      for (const hk of ["canvasReady", "updateScene", "createTile", "updateTile", "deleteTile"]) Hooks.on(hk, () => globalThis.nkCryptFx?.sync());
      Hooks.on("canvasTearDown", () => globalThis.nkCryptFx?.destroy());
    }
    globalThis.nkCryptFx = FX;
  }
  FX.sync(); await sleep(300);
  canvas.tokens.activate(); canvas.tokens.releaseAll();

  // ------------------------------------------------------------ обход сервиторов: пока открыта страница
  const norm = a => ((a % 360) + 360) % 360, rand = (a, b) => a + Math.random() * (b - a);
  async function turn(doc, to) {
    const cur = doc.rotation || 0, d = ((norm(to) - norm(cur) + 540) % 360) - 180;
    if (Math.abs(d) < 3) return;
    await doc.update({ rotation: cur + d }, { animation: { duration: 450 }, animate: true }); await sleep(480);
  }
  async function walk(tid, my) {
    let i = 0, dir = 1;
    await sleep(rand(300, 1500));
    while (G.gen === my) {
      const doc = scene.tokens.get(tid), rt = doc?.flags?.[MOD]?.route; if (!rt) return;
      if (i + dir >= rt.length || i + dir < 0) dir = -dir; i += dir;
      const [cx, cy, face, wait] = rt[i], x = cx - 100, y = cy - 100, dist = Math.hypot(x - doc.x, y - doc.y);
      try {
        if (dist > 6) {
          await turn(doc, Math.atan2(y - doc.y, x - doc.x) * 180 / Math.PI - 90); if (G.gen !== my) return;
          const ms = Math.round(dist / (1.1 * 200) * 1000);
          await doc.update({ x, y }, { animation: { duration: ms }, animate: true }); await sleep(ms + 150); if (G.gen !== my) return;
        }
        await turn(doc, face);
      } catch (e) { console.warn("склепы | сервитор", e); await sleep(1500); }
      await sleep(wait * 1000);
    }
  }
  async function resetTokens() {
    G.gen++;
    const upd = [];
    for (const t of test()) {
      const f = t.flags[MOD];
      if (f.cryptTest === "servitor") { const [cx, cy, face] = f.route[0]; upd.push({ _id: t.id, x: cx - 100, y: cy - 100, rotation: face }); }
      else { const [cx, cy] = HERO_PATH[0]; upd.push({ _id: t.id, x: cx - 100, y: cy - 100 }); }
    }
    if (upd.length) await scene.updateEmbeddedDocuments("Token", upd, { animate: false, teleport: true });
    await sleep(700);
  }
  const startWalkers = () => { const my = ++G.gen; for (const t of test().filter(t => t.flags[MOD].cryptTest === "servitor")) walk(t.id, my); };

  report.scene = { id: scene.id, name: scene.name, walls: scene.walls.size, doors: scene.walls.filter(w => w.door).length, lights: scene.lights.size,
    tiles: scene.tiles.map(t => t.flags?.[MOD]?.role), tokens: test().map(t => t.name) };
  report.actors = { servitor: servActor?.name ?? "нет — жетоны без актёра", hero: heroActor?.name ?? "нет героя" };
  report.fx = { active: !!FX.active?.(), source: game.modules.get(MOD)?.api?.dela?.cryptfx ? "модуль" : "файл слоя" };

  if (mode === "build") {
    await resetTokens(); startWalkers();
    canvas.pan({ x: 2700, y: 1400, scale: Math.min(canvas.screenDimensions[0] / 5600, canvas.screenDimensions[1] / 2950) });
    ui.notifications.info("Склепы — проба: сцена готова, сервиторы ходят. Ролики пишет следующий шаг.");
    return report;
  }

  // ------------------------------------------------------------ запись
  const hero = test().find(t => t.flags[MOD].cryptTest === "hero");
  const heroGo = async (k, cps = 2) => {
    if (!hero) return; const [cx, cy] = HERO_PATH[k], x = cx - 100, y = cy - 100, ms = Math.round(Math.hypot(x - hero.x, y - hero.y) / (cps * 200) * 1000);
    await hero.update({ x, y }, { animation: { duration: ms }, animate: true }); await sleep(ms + 100);
  };
  const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  try { await FP.createDirectory("data", "claude-live/rec", {}); } catch (e) { /* папка уже есть */ }
  const TYPES = ["video/mp4;codecs=avc1.640033", "video/mp4;codecs=avc1", "video/webm;codecs=h264", "video/webm;codecs=vp9", "video/webm"];
  const mime = TYPES.find(t => globalThis.MediaRecorder?.isTypeSupported?.(t));
  const stamp = new Date().toISOString().slice(5, 16).replace(/[-:T]/g, "");
  async function record(name, secs, script) {
    const stream = canvas.app.view.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 30_000_000 }), chunks = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    let frames = 0, slow = 0, last = performance.now();
    const meter = () => { frames++; const n = performance.now(); if (n - last > 50) slow++; last = n; };
    canvas.app.ticker.add(meter);
    rec.start(500); const t0 = performance.now(), hidden0 = document.hidden;
    script();
    await sleep(secs * 1000);
    await new Promise(r => { rec.onstop = r; rec.stop(); });
    canvas.app.ticker.remove(meter); stream.getTracks().forEach(t => t.stop());
    const dt = (performance.now() - t0) / 1000, ext = mime.includes("mp4") ? "mp4" : "webm";
    const file = new File(chunks, `crypts_${name}_${stamp}.${ext}`, { type: mime.split(";")[0] });
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 120000);
    let up;
    try { const r = await FP.upload("data", "claude-live/rec", file, {}, { notify: false }); up = r?.path ?? (r ? "загружен" : "сервер не принял"); }
    catch (e) { up = `не вышло: ${e?.message ?? e}`; }
    return { file: file.name, mb: +(file.size / 1048576).toFixed(1), fps: Math.round(frames / dt), stalls: slow, hidden: [hidden0, document.hidden], server: up };
  }
  const [SW, SH] = canvas.screenDimensions;
  report.canvas = { px: [canvas.app.view.width, canvas.app.view.height], screen: [SW, SH], resolution: canvas.app.renderer.resolution, mime,
    perf: (() => { try { return game.settings.get("core", "performanceMode"); } catch { return null; } })() };
  if (!mime) return { ...report, error: "браузер не умеет MediaRecorder" };

  // 1) средний склеп: камера близко, идёт за героем к левому проходу, потом возвращается вниз зала
  await resetTokens(); startWalkers();
  const S1 = Math.min(1, SW / 1900, SH / 1100);
  await canvas.animatePan({ x: 2702, y: 760, scale: S1, duration: 400 }); await sleep(1500);
  report.room = await record("room", 22, async () => {
    await sleep(2500);
    canvas.animatePan({ x: 2600, y: 1150, duration: 3500 });
    await heroGo(1); await heroGo(2);
    canvas.animatePan({ x: 2150, y: 1350, duration: 2500 });
    await heroGo(3); await sleep(1200);
    canvas.animatePan({ x: 1900, y: 1400, duration: 2000 });
    await heroGo(4); await sleep(800);
    await canvas.animatePan({ x: 2702, y: 1700, duration: 4000 });
    await canvas.animatePan({ x: 2702, y: 2150, duration: 3000 });
  });

  // 2) вся карта
  await resetTokens(); startWalkers();
  await canvas.animatePan({ x: 2700, y: 1400, scale: Math.min(SW / 5500, SH / 2900), duration: 400 }); await sleep(1500);
  report.map = await record("map", 18, async () => {
    await sleep(3000); await heroGo(1); await heroGo(2); await heroGo(3); await sleep(1500); await heroGo(4);
  });
  report.origin = location.origin;
  ui.notifications.info("Склепы — проба: оба ролика записаны и сохранены в загрузки браузера.", { permanent: true });
  return report;
}
