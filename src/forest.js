// Chronological holdout. Each in-browser tree bootstraps the training rows.
// CART splits use squared error, all four features and a minimum leaf of five.
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
function train(rows, rand) {
  const leaf = () => {
    const value = mean(rows.map((r) => r[4]));
    return () => value;
  };
  if (rows.length < 10) return leaf();
  let best = 0,
    feature,
    cut;
  const total = rows.reduce((s, r) => s + r[4], 0),
    n = rows.length;
  for (let f = 0; f < 4; f++) {
    rows.sort((a, b) => a[f] - b[f]);
    let left = 0;
    for (let i = 1; i <= n - 5; i++) {
      left += rows[i - 1][4];
      if (i < 5 || rows[i - 1][f] === rows[i][f]) continue;
      const gain =
        left ** 2 / i + (total - left) ** 2 / (n - i) - total ** 2 / n;
      if (gain > best + 1e-12) {
        best = gain;
        feature = f;
        cut = (rows[i - 1][f] + rows[i][f]) / 2;
      }
    }
  }
  if (!best) return leaf();
  const l = train(
      rows.filter((r) => r[feature] <= cut),
      rand,
    ),
    r = train(
      rows.filter((r) => r[feature] > cut),
      rand,
    );
  return (row) => (row[feature] <= cut ? l(row) : r(row));
}
export function evaluate(reports, detail) {
  let seed = 42;
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const past = [];
  for (const y of Object.keys(reports)) {
    const a = detail[y].events,
      cut = Date.parse(a[0][3].slice(0, 10)) + 28 * 86400000;
    const people = new Map();
    for (const [code, pid, , dt, outcome] of a) {
      if (!people.has(code))
        people.set(code, {
          days: new Set(),
          tasks: new Set(),
          late: new Map(),
          n: 0,
          win: 0,
        });
      const p = people.get(code),
        day = dt.slice(0, 10);
      if (Date.parse(day) < cut) {
        p.days.add(day);
        p.tasks.add(pid);
        p.n++;
        p.win += Number(outcome === "全通過");
      } else if (!p.tasks.has(pid))
        p.late.set(pid, Number(p.late.get(pid) || outcome === "全通過"));
    }
    const test = [...people.values()]
      .filter((p) => p.n && p.late.size)
      .map((p) => [
        p.days.size,
        p.n,
        p.win / p.n,
        p.tasks.size,
        mean([...p.late.values()]),
      ]);
    if (past.length && test.length) {
      const baseline = mean(past.map((r) => r[4]));
      const trees = Array.from({ length: 100 }, () =>
        train(
          past.map(() => past[Math.floor(rand() * past.length)]),
          rand,
        ),
      );
      const mae = (predict) =>
        Number(
          (100 * mean(test.map((r) => Math.abs(r[4] - predict(r))))).toFixed(2),
        );
      reports[y].model = [
        past.length,
        test.length,
        mae((r) => mean(trees.map((t) => t(r)))),
        mae(() => baseline),
      ];
    }
    if (+y <= 112) past.push(...test);
  }
}
