import { evaluate } from "./forest.js";
import { archive } from "./archive.js";
const win = "全通過",
  comp = "編譯錯誤",
  end = "無後續提交";
const date = (s) => Date.parse(s.replace(" ", "T") + "Z"),
  day = 86400000;
const fmt = (t) => new Date(t).toISOString().slice(0, 10);
function outcome(s) {
  if (["All_Pass", "Architecture:All_Pass|Functional:All_Pass"].includes(s))
    return win;
  if (/Compiler_Error|Javac_has_compiler_error/.test(s)) return comp;
  if (s.includes("Some_Case_Not_Pass")) return "未全通過";
  if (
    /Timeout|Some_Case_Time_Out|runtime_exception|Class_Defination_Error|Class_Name_Error|Target_Class_not_found|Structure_[Tt]est_Fail/.test(
      s,
    )
  )
    return "執行或結構錯誤";
}
function group(a, key) {
  const m = new Map();
  for (const r of a) {
    const k = key(r);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return m;
}
const sum = (a) => a.reduce((x, y) => x + y, 0),
  avg = (a) => sum(a) / a.length;
const round = (v, k = 1) => {
  const n = v * 10 ** k,
    f = Math.floor(n);
  return (Math.abs(n - f - 0.5) < 1e-9 ? f + (f % 2) : Math.round(n)) / 10 ** k;
};
const pct = (a, fn) => round((100 * a.filter(fn).length) / a.length);
function quantiles(a) {
  a.sort((x, y) => x - y);
  return [0, 0.25, 0.5, 0.75, 1].map((p) => {
    const k = (a.length - 1) * p,
      i = Math.floor(k);
    return round(a[i] + (k - i) * (a[Math.ceil(k)] - a[i]), 2);
  });
}
function clusters(members) {
  const groups = [],
    distribution = [];
  const f = members.map((r) => [r[2], r[3] / r[2], r[3] / r[4]]),
    cols = [0, 1, 2];
  if (new Set(f.map(String)).size < 3) return { groups, distribution };
  const mean = cols.map((j) => avg(f.map((r) => r[j]))),
    sd = cols.map(
      (j) => Math.sqrt(avg(f.map((r) => (r[j] - mean[j]) ** 2))) || 1,
    );
  const x = f.map((r) => cols.map((j) => (r[j] - mean[j]) / sd[j]));
  const dist = (a, b) => sum(cols.map((j) => (a[j] - b[j]) ** 2));
  // Match the reference implementation's MT19937 floating point draws
  // and the three local k-means++ trials per centroid.
  const state = new Uint32Array(624);
  state[0] = 42;
  for (let i = 1; i < 624; i++)
    state[i] = Math.imul(1812433253, state[i - 1] ^ (state[i - 1] >>> 30)) + i;
  let index = 624;
  function next() {
    if (index === 624) {
      for (let i = 0; i < 624; i++) {
        const y = (state[i] & 0x80000000) | (state[(i + 1) % 624] & 0x7fffffff);
        state[i] =
          state[(i + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      index = 0;
    }
    let y = state[index++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }
  const rand = () =>
    ((next() >>> 5) * 67108864 + (next() >>> 6)) / 9007199254740992;
  let best = Infinity,
    labels;
  for (let n = 0; n < 20; n++) {
    let c = [x[Math.floor(rand() * x.length)]];
    while (c.length < 3) {
      const weights = x.map((r) => Math.min(...c.map((t) => dist(r, t))));
      let score = Infinity,
        winner = 0;
      for (let trial = 0; trial < 3; trial++) {
        let target = rand() * sum(weights);
        let idx = weights.findIndex((w) => (target -= w) <= 0);
        if (idx < 0) idx = x.length - 1;
        const cost = sum(
          x.map((r, j) => Math.min(weights[j], dist(r, x[idx]))),
        );
        if (cost < score) {
          winner = idx;
          score = cost;
        }
      }
      c.push(x[winner]);
    }
    for (let i = 0; i < 100; i++) {
      const l = x.map((r) => {
        const ds = c.map((t) => dist(t, r));
        return ds.indexOf(Math.min(...ds));
      });
      const subsets = cols.map((k) => x.filter((_, idx) => l[idx] === k));
      if (subsets.some((a) => !a.length)) break;
      const next = subsets.map((a) => cols.map((j) => avg(a.map((r) => r[j]))));
      const change = sum(cols.map((j) => dist(next[j], c[j])));
      c = next;
      if (change < 1e-12 || i === 99) {
        const error = sum(x.map((r, j) => dist(r, c[l[j]])));
        if (error < best) {
          best = error;
          labels = l;
        }
        break;
      }
    }
  }
  if (!labels) return { groups, distribution };
  const sorted = cols
    .map((k) => f.map((_, i) => i).filter((i) => labels[i] === k))
    .sort((a, b) => avg(a.map((i) => f[i][0])) - avg(b.map((i) => f[i][0])));
  sorted.forEach((ids, k) => {
    ids.forEach((i) => (members[i][1] = k + 1));
    const data = cols.map((j) => ids.map((i) => f[i][j]));
    groups.push([
      round(avg(data[0])),
      ids.length,
      round(avg(data[1])),
      round(avg(data[2])),
      round(avg(ids.map((i) => members[i][5]))),
    ]);
    const [days, daily, tries] = data.map(quantiles);
    distribution.push({ days, daily, tries });
  });
  return { groups, distribution };
}
function summarize(rows, year, views) {
  rows.sort((a, b) => a.t - b.t || a.id - b.id);
  const users = group(rows, (r) => r.student),
    members = [],
    events = [],
    pairs = [],
    weeks = [],
    trans = new Map(),
    seq = {};
  const counts = { in_year: 0, cross_year: 0, missing: 0 },
    bins = ["逾期", "24 小時內", "1–3 天", "超過 3 天"].map(() => []);
  const logs = [[], []];
  let failed = 0,
    excluded = 0;
  const ids = [...users.keys()].sort();
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const codes = new Map(ids.map((id, i) => [id, i]));
  [...users.keys()].sort().forEach((id) => {
    const i = codes.get(id);
    const code = "S" + String(i + 1).padStart(2, "0"),
      a = users.get(id),
      tasks = group(a, (r) => r.pid);
    let passed = 0;
    for (const [pid, b] of tasks) {
      const r = b[0],
        ok = b.some((x) => x.status === win);
      if (ok) passed++;
      pairs.push({ ...r, first: r.status === win, ok, n: b.length });
      const deadline = r.deadline;
      if (!(deadline > 0 && deadline < 2147483647)) counts.missing++;
      else if (
        deadline * 1000 + 8 * 3600000 < Date.UTC(year + 1911, 7, 1) ||
        deadline * 1000 + 8 * 3600000 >= Date.UTC(year + 1912, 7, 1)
      )
        counts.cross_year++;
      else {
        counts.in_year++;
        const h = (deadline * 1000 + 8 * 3600000 - r.t) / 3600000;
        bins[h < 0 ? 0 : h < 24 ? 1 : h < 72 ? 2 : 3].push(ok);
      }
      b.forEach((e, j) => {
        const next = b[j + 1],
          target = next?.status ?? end;
        events.push([
          code,
          pid,
          j + 1,
          e.stamp,
          e.status,
          next ? (next.t - e.t) / 1000 : null,
          e.id,
        ]);
        if (e.status === win) return;
        failed++;
        if (!next) excluded++;
        else if (year === 115) {
          const seen = views
            .get(e.id)
            ?.some(([s, t]) => s === id && t >= e.t && t < next.t);
          logs[seen ? 0 : 1].push(target === win);
        }
        const key = JSON.stringify([pid, e.status, target]);
        if (!trans.has(key)) trans.set(key, [pid, e.status, target, 0, 0]);
        const cell = trans.get(key);
        cell[3]++;
        if (!j && e.status === comp) {
          cell[4]++;
          seq[target] = (seq[target] || 0) + 1;
        }
      });
    }
    members.push([
      code,
      0,
      new Set(a.map((r) => r.stamp.slice(0, 10))).size,
      a.length,
      tasks.size,
      round((100 * passed) / tasks.size),
    ]);
  });
  events.sort((a, b) => a[3].localeCompare(b[3]) || a[6] - b[6]);
  const active = group(rows, (r) => Math.floor((r.t / day + 3) / 7) * 7 - 3);
  const keys = [...active.keys()];
  for (let w = Math.min(...keys); w <= Math.max(...keys); w += 7)
    weeks.push({
      week: fmt(w * day),
      count: new Set((active.get(w) || []).map((r) => r.student)).size,
    });
  function metrics(a) {
    return [
      pct(a, (r) => r.first),
      quantiles(a.map((r) => r.n))[2],
      pct(a, (r) => r.ok),
    ];
  }
  const topics = [...group(pairs, (r) => r.pid)].map(([pid, a]) => [
    pid,
    a[0].chapter,
    a[0].title,
    a.length,
    ...metrics(a),
  ]);
  const chapters = [...group(pairs, (r) => r.chapter)].map(([chapter, a]) => {
    const [first, tries, passed] = metrics(a);
    return {
      chapter,
      students: new Set(a.map((r) => r.student)).size,
      tasks: new Set(a.map((r) => r.pid)).size,
      pairs: a.length,
      first,
      tries,
      passed,
    };
  });
  const feedback = logs
    .map((a, i) => ({
      label: i ? "無查看紀錄" : "有查看",
      n: a.length,
      won: a.filter(Boolean).length,
      rate: a.length ? pct(a, Boolean) : null,
    }))
    .filter((r) => r.n);
  const timing = bins
    .map((a, i) => [
      ["逾期", "24 小時內", "1–3 天", "超過 3 天"][i],
      a.length,
      a.length ? pct(a, Boolean) : 0,
    ])
    .filter((r) => r[1]);
  const cluster = clusters(members);
  members.sort((a, b) => a[0].localeCompare(b[0]));
  return [
    {
      students: members.length,
      n: rows.length,
      pairs: pairs.length,
      passed: pct(pairs, (r) => r.ok),
      topics,
      chapters,
      seq,
      weeks,
      timing,
      timing_counts: counts,
      details: true,
      ...cluster,
      feedback: feedback.map((r) => [r.label, r.n, r.rate]),
      funnel:
        year === 115
          ? { failed, excluded, retried: failed - excluded, rows: feedback }
          : null,
    },
    { members, events, transitions: [...trans.values()] },
  ];
}
export async function analyze(file, progress = () => {}) {
  const read = await archive(file);
  const units = new Map([
    [6, 106],
    [11, 107],
    [21, 108],
    [26, 109],
    [27, 110],
    [33, 111],
    [42, 112],
    [49, 114],
    [64, 115],
  ]);
  const chapters = new Map(),
    problems = new Map(),
    titles = new Map(),
    enrolled = new Set(),
    bad = new Set(),
    views = new Map(),
    data = new Map();
  progress("核對課程與題目");
  await read("chapter", "id unit_id name valid", (id, u, name, v) => {
    if (v === "1" && units.has(+u)) chapters.set(id, { u, chapter: name });
  });
  await read(
    "chapter_problems",
    "id chap_id reference_id end_time valid",
    (id, c, ref, deadline, v) => {
      if (v === "1" && chapters.has(c))
        problems.set(id, { ...chapters.get(c), ref, deadline: +deadline });
    },
  );
  await read("problem", "id title", (id, t) => titles.set(id, t));
  await read("course", "unit_id st_id chk", (u, s, v) => {
    if (v === "1") enrolled.add(u + "/" + s);
  });
  await read("judge_jobs", "result_id status", (id, v) => {
    if (v !== "done") bad.add(id);
  });
  progress("整理提交紀錄");
  await read(
    "result",
    "id st_id pid upload_time status",
    (id, student, pid, stamp, s) => {
      const p = problems.get(pid);
      if (!p || bad.has(id) || !enrolled.has(p.u + "/" + student)) return;
      const y = units.get(+p.u),
        t = date(stamp),
        status = outcome(s);
      if (
        !status ||
        !(t >= Date.UTC(y + 1911, 7, 1) && t < Date.UTC(y + 1912, 7, 1))
      )
        return;
      if (!data.has(y)) data.set(y, []);
      data.get(y).push({
        id: +id,
        student,
        pid,
        stamp,
        t,
        status,
        chapter: p.chapter,
        title: titles.get(p.ref) || pid,
        deadline: p.deadline,
      });
    },
  );
  if (!data.size) throw Error("無符合課程與學年的有效提交。請確認 ZIP 格式。");
  progress("比對評測回饋");
  await read(
    "user_actions",
    "user_id action_type created_at context",
    (s, a, dt, c) => {
      if (a !== "viewGradingLog") return;
      const id = Number(/"result_id"\s*:\s*"?(\d+)/.exec(c)?.[1]);
      if (!id) return;
      if (!views.has(id)) views.set(id, []);
      views.get(id).push([s, date(dt)]);
    },
  );
  const reports = {},
    detail = {};
  for (const [year, a] of data) {
    progress("計算 " + year + " 學年");
    [reports[year], detail[year]] = summarize(a, year, views);
  }
  evaluate(reports, detail);
  return { reports, detail };
}
