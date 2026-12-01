// Поле «Терминала замка»: лабиринт 13×13 с поворотной симметрией. Чистые функции без Foundry — на них же идёт прогон баланса
// (tools/hack_balance.mjs).
// Узлы с чётными координатами — комнаты, между соседними комнатами — перемычка, узлы с двумя нечётными координатами — всегда стена.
// Перемычки открываются четвёрками (поворот на 90°), пока все комнаты не соединятся: коридоры в один узел шириной, тупики, редкие петли.
export const N = 13, CORE = [6, 6];
export const STARTS = [[2, 0], [10, 0], [0, 2], [12, 2], [0, 10], [12, 10], [2, 12], [10, 12]];
export const MINES = 14, SEALS = 3;
const LOOPS = 2;                     // сколько лишних четвёрок перемычек открыть: обходные пути, чтобы заражённый узел можно было обойти
const DMIN = 12, DMAX = 26;          // путь от старта до ядра в шагах
const DETOUR = 4;                    // чистый путь мимо заражённых узлов длиннее кратчайшего не больше чем на столько

export const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const K = (x, y) => `${x},${y}`;
export const eq = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function sample(r, arr, n) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
export const inside = ([x, y]) => x >= 0 && y >= 0 && x < N && y < N;
export function nbrs(walls, p) { return D4.map(([dx, dy]) => [p[0] + dx, p[1] + dy]).filter(q => inside(q) && !walls.has(K(...q))); }
export function bfs(walls, src, block = null) {
  const d = new Map([[K(...src), 0]]), q = [src];
  while (q.length) {
    const p = q.shift();
    for (const n of nbrs(walls, p)) { const k = K(...n); if (!d.has(k) && !(block && block.has(k))) { d.set(k, d.get(K(...p)) + 1); q.push(n); } }
  }
  return d;
}
const rot = ([x, y]) => [N - 1 - y, x];
const orbit = p => { const o = [p]; for (let i = 0; i < 3; i++) o.push(rot(o[o.length - 1])); return o; };

/** Стены лабиринта. */
export function maze(r) {
  const R = (N + 1) / 2, id = ([x, y]) => (x / 2) * R + y / 2, par = Array.from({ length: R * R }, (_, i) => i);
  const find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const ends = ([x, y]) => (x % 2 ? [[x - 1, y], [x + 1, y]] : [[x, y - 1], [x, y + 1]]);
  const seen = new Set(), orbits = [];
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
    if ((x + y) % 2 === 0 || seen.has(K(x, y))) continue;       // перемычка: ровно одна координата нечётная
    const o = orbit([x, y]); o.forEach(p => seen.add(K(...p))); orbits.push(o);
  }
  const open = new Set(), order = sample(r, orbits, orbits.length), closed = [];
  for (const o of order) {
    if (!o.some(p => { const [a, b] = ends(p); return find(id(a)) !== find(id(b)); })) { closed.push(o); continue; }
    for (const p of o) { const [a, b] = ends(p); par[find(id(a))] = find(id(b)); open.add(K(...p)); }
  }
  for (const o of closed.slice(0, LOOPS)) for (const p of o) open.add(K(...p));
  const walls = new Set();
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if ((x % 2 || y % 2) && !open.has(K(x, y))) walls.add(K(x, y));
  return walls;
}

/** Поле на nPlayers зондов: лабиринт, заражённые узлы, печати, старты зондов и кода. */
export function generate(nPlayers, seed = Date.now()) {
  const r = rng(seed);
  for (let t = 0; t < 4000; t++) {
    const walls = maze(r), dc = bfs(walls, CORE);
    const ds = STARTS.map(s => dc.get(K(...s)));
    if (ds.some(d => d == null || d < DMIN || d > DMAX)) continue;
    // код стартует не ближе к ядру, чем зонды: фора ему — только чужие ошибки
    const far = Math.max(...ds), wi = sample(r, STARTS.map((_, i) => i).filter(i => ds[i] === far), 1)[0], worm = STARTS[wi];
    const rest = STARTS.map((_, i) => i).filter(i => i !== wi && far - ds[i] <= 4);
    if (rest.length < nPlayers) continue;
    const starts = sample(r, rest, nPlayers).map(i => STARTS[i]);
    const forbid = new Set([K(...CORE), K(...worm), ...starts.map(s => K(...s)), ...starts.flatMap(s => nbrs(walls, s).map(q => K(...q)))]);
    const free = [...dc.keys()].filter(k => !forbid.has(k));
    const mines = new Set();
    for (const k of sample(r, free, free.length)) {
      if (mines.size >= MINES) break;
      mines.add(k);
      if (!starts.every(s => (bfs(walls, s, mines).get(K(...CORE)) ?? 99) <= dc.get(K(...s)) + DETOUR)) mines.delete(k);
    }
    if (mines.size < MINES) continue;
    const sc = free.filter(k => !mines.has(k) && dc.get(k) >= 3 && dc.get(k) <= 8);
    if (sc.length < SEALS) continue;
    return { walls: [...walls], mines: [...mines], seals: sample(r, sc, SEALS), starts, worm };
  }
  throw new Error("поле не собралось");
}
