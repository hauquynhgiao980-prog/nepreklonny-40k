// Прогон баланса «Терминала замка»: боты против кода, без Foundry. Правила хода повторяют resolve() из scripts/dela/hack.mjs.
// Запуск: node tools/hack_balance.mjs [поле.mjs] [партий]   (по умолчанию — текущее поле scripts/dela/hackfield.mjs, 3000 партий)
import path from "node:path";
import { pathToFileURL } from "node:url";
const file = process.argv[2] ?? "scripts/dela/hackfield.mjs", GAMES = Number(process.argv[3] ?? 3000);
const F = await import(pathToFileURL(path.resolve(file)).href);
const { generate, CORE, K, eq, nbrs, bfs } = F;

function play(n, { err, lag, maxTurns, miss = 0.08, seed }) {
  const b = generate(n, seed), walls = new Set(b.walls), mines = new Set(b.mines), seals = b.seals.slice();
  const dist = bfs(walls, CORE), boom = new Set(), known = new Set();
  const probes = b.starts.map(p => ({ p, prev: p, stun: 0 })), w = { p: b.worm, prev: null, sleep: lag, stun: 0 };
  const count = p => nbrs(walls, p).filter(q => mines.has(K(...q))).length;
  const reveal = p => { known.add(K(...p)); if (count(p) === 0) for (const q of nbrs(walls, p)) known.add(K(...q)); };
  probes.forEach(pr => reveal(pr.p));
  let booms = 0;
  for (let turn = 1; turn <= maxTurns; turn++) {
    for (const pr of probes) {
      if (pr.stun > 0) { pr.stun--; continue; }
      if (Math.random() < miss) continue;
      // бот из пробы мастера: ближе к ядру, по разведанным узлам охотнее, назад неохотно
      const opts = nbrs(walls, pr.p).filter(q => !boom.has(K(...q))); if (!opts.length) continue;
      const score = q => dist.get(K(...q)) + (known.has(K(...q)) ? 0 : 0.8) + (eq(q, pr.prev) ? 0.6 : 0) + Math.random() * 0.9;
      const c = opts.map(q => [score(q), q]).sort((a, b2) => a[0] - b2[0])[0][1], k = K(...c);
      if (mines.has(k)) { boom.add(k); pr.stun = 1; booms++; continue; }
      pr.prev = pr.p; pr.p = c; reveal(c);
      const si = seals.indexOf(k); if (si >= 0) { seals.splice(si, 1); w.stun++; }
      if (eq(c, CORE)) return { win: true, turn, booms };
    }
    if (w.sleep > 0) w.sleep--;
    else if (w.stun > 0) w.stun--;
    else {
      const steps = nbrs(walls, w.p), best = steps.reduce((a, c) => (dist.get(K(...c)) < dist.get(K(...a)) ? c : a));
      let next = best;
      if (Math.random() < err) {
        const alt = steps.filter(q => !eq(q, best) && !eq(q, w.prev)), alt2 = alt.length ? alt : steps.filter(q => !eq(q, best));
        if (alt2.length) next = alt2[Math.floor(Math.random() * alt2.length)];
      }
      w.prev = w.p; w.p = next;
      for (const pr of probes) if (eq(pr.p, next) && !eq(next, CORE)) { pr.p = pr.prev; pr.stun = Math.max(pr.stun, 1); }
      if (eq(next, CORE)) return { win: false, turn, booms };
    }
  }
  return { win: false, turn: maxTurns, booms, timeout: true };
}

const ERR = (process.env.ERR ?? "0.2").split(",").map(Number), MAXT = Number(process.env.MAXT ?? 40);
for (const err of ERR) for (const lag of [0, 1]) {
  const row = [];
  for (let n = 1; n <= 5; n++) {
    let win = 0, turns = 0, to = 0;
    for (let g = 0; g < GAMES; g++) { const r = play(n, { err, lag, maxTurns: MAXT, seed: 1 + g * 7919 + n * 104729 }); win += r.win; turns += r.turn; to += !!r.timeout; }
    row.push(`${n}: ${(100 * win / GAMES).toFixed(0)}% (${(turns / GAMES).toFixed(0)} х.${to ? `, ${to} по времени` : ""})`);
  }
  console.log(`ошибка кода ${err}, фора ${lag} · побед при зондах ${row.join(" · ")}`);
}
