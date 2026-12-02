/* «Непреклонный» 3.12.2 — лампа на манипуляторе в допросной: свет больше не обрывается по прямой на краю ролика.
   В сцене «1. Пост охраны» меняет два тайла: ролик лампы и его рамку (файл, место, размер 1000×830 вместо 680×510), рамку показывает.
   Остальное в сцене не трогает. В конце 12 секунд замера скорости: вкладку с Foundry на это время не сворачивать. */
export default async function ({ log }) {
  const MOD = "nepreklonny-40k", G = `modules/${MOD}/maps/02_guard_post/`;
  const scene = game.scenes.find(s => s.flags?.[MOD]?.scene === "post" && (s.width || 0) > 5000);
  if (!scene) throw new Error("Сцена поста на новой карте не найдена");
  const box = { x: 2645, y: 4, width: 1000, height: 830 }, report = {};
  const by = role => scene.tiles.find(t => t.flags?.[MOD]?.role === role);
  const arm = by("manipulator"), frame = by("manipulator-frame"), upd = [];
  report.before = [arm, frame].map(t => t ? [t.flags[MOD].role, t.x, t.y, t.width, t.height, t.hidden, String(t.texture.src).split("/").pop()] : null);
  if (arm) upd.push({ _id: arm.id, ...box, "texture.src": G + "manipulator_loop_1000x830.webm", video: { loop: true, autoplay: true, volume: 0 } });
  if (frame) upd.push({ _id: frame.id, ...box, "texture.src": G + "tiles/manipulator_frame_1000x830.webp", hidden: false });
  if (upd.length) await scene.updateEmbeddedDocuments("Tile", upd);
  if (!arm || !frame) log(`не найдено: ${[!arm && "ролик лампы", !frame && "рамка лампы"].filter(Boolean).join(", ")}`);
  log(`лампа на манипуляторе: тайлов обновлено ${upd.length}`);
  report.after = ["manipulator", "manipulator-frame"].map(by).map(t => t ? [t.flags[MOD].role, t.x, t.y, t.width, t.height, t.hidden, String(t.texture.src).split("/").pop()] : null);
  report.viewing = canvas.scene?.id === scene.id;
  if (!report.viewing) return report;
  const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(4000);
  const el = canvas.tiles.placeables.find(t => t.document.flags?.[MOD]?.role === "manipulator")?.sourceElement;
  report.video = el ? [el.videoWidth, el.videoHeight, Math.round(el.duration), !el.paused] : null;
  const s = [], hidden0 = document.hidden;
  for (let i = 0; i < 48; i++) { let n = 0; const f = () => n++; canvas.app.ticker.add(f); const t0 = performance.now(); await wait(250); canvas.app.ticker.remove(f); s.push(Math.round(n / ((performance.now() - t0) / 1000))); }
  report.fps = { hiddenTab: [hidden0, document.hidden], min: Math.min(...s), avg: Math.round(s.reduce((a, b) => a + b, 0) / s.length), below50: s.filter(x => x < 50).length, zero: s.filter(x => x === 0).length };
  ui.notifications.info("Лампа на манипуляторе обновлена: свет гаснет плавно, рамка показана.");
  return report;
}
