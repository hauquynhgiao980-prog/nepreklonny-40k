// Створки дверей на картах из 3D (Gothic Navy): каждая створка — отдельный тайл с флагом
//   flags["nepreklonny-40k"].leaf = { door: "L1", kind: "slide" | "closed" | "open", lift: [dx, dy] }
// и идёт за дверью-стеной той же сцены с флагом flags["nepreklonny-40k"].door = "L1".
//   slide  — створка камеры: видна, пока дверь закрыта или заперта; при открытии уезжает вверх в рамку (сдвиг lift) и гаснет;
//   closed — закрытый люк: виден, пока дверь закрыта; при открытии гаснет;
//   open   — распахнутый люк: виден, только пока дверь открыта.
// Документы не меняются: каждый клиент сам плавно ведёт прозрачность и сдвиг тайла по состоянию двери (звук двери — штатный Foundry).
import * as S from "./state.mjs";

const MOD = S.MOD, SPEED = 6;           // скорость сближения с целью, 1/с: около полсекунды на открытие
let fx = null;
const list = c => c?.contents ?? [...(c ?? [])];
const leafOf = d => d.flags?.[MOD]?.leaf ?? null;

function doorOpen(scene, name) {
  const w = list(scene.walls).find(x => x.flags?.[MOD]?.door === name);
  return !!w && w.ds === CONST.WALL_DOOR_STATES.OPEN;
}
const target = (scene, L) => { const open = doorOpen(scene, L.door); return L.kind === "open" ? (open ? 1 : 0) : (open ? 0 : 1); };

function build(scene) {
  const leaves = list(scene.tiles).filter(leafOf).map(doc => { const L = leafOf(doc); return { doc, L, a: target(scene, L), set: null, base: null }; });
  if (!leaves.length) return;
  const tick = () => {
    const dt = Math.min(0.1, (canvas.app.ticker.deltaMS || 16.7) / 1000);
    for (const q of leaves) {
      const mesh = q.doc.object?.mesh ?? canvas.tiles?.get?.(q.doc.id)?.mesh; if (!mesh) continue;
      q.a += (target(scene, q.L) - q.a) * Math.min(1, dt * SPEED);
      if (Math.abs(q.a - Math.round(q.a)) < 0.003) q.a = Math.round(q.a);
      // Foundry сам ставит положение тайла при перерисовке: тогда берём его за основу заново
      if (!q.set || mesh.position.x !== q.set.x || mesh.position.y !== q.set.y) q.base = { x: mesh.position.x, y: mesh.position.y };
      const [lx, ly] = q.L.kind === "slide" ? (q.L.lift ?? [0, 0]) : [0, 0], k = 1 - q.a;
      const e = 1 - (1 - k) * (1 - k);                          // уезжает быстро, гаснет к концу хода
      mesh.position.set(q.base.x + lx * e, q.base.y + ly * e); q.set = { x: mesh.position.x, y: mesh.position.y };
      mesh.alpha = (q.L.kind === "slide" ? Math.min(1, q.a * 1.6) : q.a) * (q.doc.alpha ?? 1);
      mesh.visible = mesh.alpha > 0.002;
    }
  };
  canvas.app.ticker.add(tick);
  fx = { sceneId: scene.id, tick, key: keyOf(scene) };
}

const keyOf = scene => list(scene.tiles).filter(leafOf).map(d => `${d.id}:${d.x},${d.y}`).join("|");

export function destroy() {
  if (!fx) return;
  try { canvas.app?.ticker?.remove(fx.tick); } catch (e) { /* холст уже разобран */ }
  fx = null;
}

/** Поставить или убрать слой створок под сцену на холсте. Зовётся при готовности холста и при правке тайлов. */
export function sync() {
  try {
    const scene = globalThis.canvas?.ready ? canvas.scene : null;
    const want = !!scene && list(scene.tiles).some(leafOf) && !!canvas.app;
    if (!want) return destroy();
    if (fx && fx.sceneId === scene.id && fx.key === keyOf(scene)) return;
    destroy(); build(scene);
  } catch (e) { console.error(`${MOD} | створки дверей`, e); destroy(); }
}
export const active = () => !!fx;
