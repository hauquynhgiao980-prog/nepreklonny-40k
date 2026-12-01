/* Диагностика живых эффектов тюремного блока. Только читает состояние и просит слой эффектов перестроиться; мир не меняет. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", out = {};
  const mod = game.modules.get(MOD), api = mod?.api?.dela;
  out.version = mod?.version; out.hasBlockfx = !!api?.blockfx; out.hasPatrol = !!api?.patrol;
  out.pixi = globalThis.PIXI?.VERSION ?? null; out.foundry = game.version;
  const scene = canvas?.scene;
  out.viewed = scene ? { name: scene.name, size: [scene.width, scene.height], key: scene.flags?.[MOD]?.scene ?? null, impact: scene.flags?.[MOD]?.impact ?? null } : null;
  out.tiles = scene ? scene.tiles.map(t => [t.flags?.[MOD]?.role ?? "", t.flags?.[MOD]?.stage ?? "", t.hidden, String(t.texture.src).split("/").pop()]) : [];
  out.lights = scene ? { all: scene.lights.size, shown: scene.lights.filter(l => !l.hidden).length, byRole: scene.lights.reduce((a, l) => { const r = l.flags?.[MOD]?.role ?? "?"; a[r] = (a[r] || 0) + (l.hidden ? 0 : 1); return a; }, {}) } : null;
  out.darkness = scene?.environment?.darknessLevel; out.weather = scene?.weather ?? "";
  out.primary = canvas?.primary ? { children: canvas.primary.children.length, ctor: canvas.primary.constructor.name } : null;
  if (api?.blockfx) {
    const errs = [], orig = console.error;
    console.error = (...a) => { errs.push(a.map(x => (x && x.stack) ? String(x.stack).slice(0, 600) : String(x)).join(" ").slice(0, 900)); orig.apply(console, a); };
    try { api.blockfx.destroy(); api.blockfx.sync(); } catch (e) { errs.push("throw: " + String(e?.stack ?? e).slice(0, 600)); }
    console.error = orig;
    out.active = api.blockfx.active(); out.errors = errs;
    await new Promise(r => setTimeout(r, 1200));
    const kids = canvas.primary.children, mine = kids.filter(c => c.sortLayer === 600 && !c.document && c.children?.length > 10 && !c.isMesh);
    out.layer = mine.map(c => ({ kids: c.children.length, visible: c.visible, renderable: c.renderable, worldAlpha: c.worldAlpha, index: kids.indexOf(c), of: kids.length, elevation: c.elevation, sortLayer: c.sortLayer,
      sample: c.children.slice(0, 3).map(s => ({ x: Math.round(s.x), y: Math.round(s.y), a: +(s.alpha ?? 0).toFixed(3), w: Math.round(s.width ?? 0), blend: s.blendMode })) }));
    out.fps = Math.round(canvas.app.ticker.FPS);
  }
  log(`эффекты: код ${out.hasBlockfx ? "новый" : "старый (нужен Ctrl+F5)"}, слой ${out.active ? "стоит" : "не стоит"}, шаг часов ${out.viewed?.impact?.step ?? 0}`);
  ui.notifications.info(`Диагностика эффектов: код ${out.hasBlockfx ? "новый" : "СТАРЫЙ — нажмите Ctrl+F5"}, слой ${out.active ? "стоит" : "не стоит"}.`);
  return out;
}
