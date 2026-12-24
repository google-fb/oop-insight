import { NODE_CATALOG } from "./catalog.js";

const AXIS_LABELS = {
  days: "活躍天數",
  n: "總提交量",
  pairs: "作答題數",
  avgSub: "活躍日均提交",
  tries: "每題平均嘗試",
  passed: "通過率 (%)",
};

function round(val, digits = 2) {
  if (!Number.isFinite(val)) return 0;
  const p = 10 ** digits;
  return Math.round(val * p) / p;
}

function clampInt(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function mulberry32(seed) {
  let a = (Number(seed) || 42) >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function fiveNumberSummary(values) {
  const clean = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!clean.length) return [0, 0, 0, 0, 0];
  return [
    round(clean[0], 2),
    round(quantile(clean, 0.25), 2),
    round(quantile(clean, 0.5), 2),
    round(quantile(clean, 0.75), 2),
    round(clean[clean.length - 1], 2),
  ];
}

function squaredDist(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return sum;
}

function runKMeansPlusPlus(vectors, k, seed = 42, restarts = 10, maxIter = 50) {
  const n = vectors.length;
  const dim = vectors[0]?.length || 0;
  if (n === 0 || dim === 0 || k < 1) {
    return { labels: [], centroids: [], inertia: 0 };
  }
  const actualK = Math.min(k, n);

  let bestLabels = new Array(n).fill(0);
  let bestCentroids = [];
  let bestInertia = Infinity;

  for (let r = 0; r < restarts; r++) {
    const rand = mulberry32(seed + r * 31);
    const centroids = [];

    // K-Means++ initialization
    const firstIdx = Math.floor(rand() * n);
    centroids.push(vectors[firstIdx].slice());

    for (let c = 1; c < actualK; c++) {
      const dists = new Array(n);
      let total = 0;
      for (let i = 0; i < n; i++) {
        let minD = Infinity;
        for (let j = 0; j < centroids.length; j++) {
          const d = squaredDist(vectors[i], centroids[j]);
          if (d < minD) minD = d;
        }
        dists[i] = minD;
        total += minD;
      }
      if (total <= 0) {
        centroids.push(vectors[Math.floor(rand() * n)].slice());
        continue;
      }
      let target = rand() * total;
      let chosen = n - 1;
      for (let i = 0; i < n; i++) {
        target -= dists[i];
        if (target <= 0) {
          chosen = i;
          break;
        }
      }
      centroids.push(vectors[chosen].slice());
    }

    const labels = new Array(n).fill(0);
    for (let iter = 0; iter < maxIter; iter++) {
      let changed = false;
      for (let i = 0; i < n; i++) {
        let bestC = 0;
        let minD = Infinity;
        for (let c = 0; c < actualK; c++) {
          const d = squaredDist(vectors[i], centroids[c]);
          if (d < minD) {
            minD = d;
            bestC = c;
          }
        }
        if (labels[i] !== bestC) {
          labels[i] = bestC;
          changed = true;
        }
      }
      if (!changed) break;

      const sums = Array.from({ length: actualK }, () => new Array(dim).fill(0));
      const counts = new Array(actualK).fill(0);
      for (let i = 0; i < n; i++) {
        const c = labels[i];
        counts[c]++;
        for (let d = 0; d < dim; d++) sums[c][d] += vectors[i][d];
      }
      for (let c = 0; c < actualK; c++) {
        if (counts[c] > 0) {
          for (let d = 0; d < dim; d++) {
            centroids[c][d] = sums[c][d] / counts[c];
          }
        }
      }
    }

    let inertia = 0;
    for (let i = 0; i < n; i++) {
      inertia += squaredDist(vectors[i], centroids[labels[i]]);
    }
    if (inertia < bestInertia) {
      bestInertia = inertia;
      bestLabels = labels;
      bestCentroids = centroids;
    }
  }

  return { labels: bestLabels, centroids: bestCentroids, inertia: bestInertia };
}

function standardize(matrix) {
  const n = matrix.length;
  const dim = matrix[0]?.length || 0;
  if (!n || !dim) return [];
  const means = new Array(dim).fill(0);
  const stds = new Array(dim).fill(0);

  for (let i = 0; i < n; i++) {
    for (let d = 0; d < dim; d++) means[d] += matrix[i][d];
  }
  for (let d = 0; d < dim; d++) means[d] /= n;

  for (let i = 0; i < n; i++) {
    for (let d = 0; d < dim; d++) {
      const diff = matrix[i][d] - means[d];
      stds[d] += diff * diff;
    }
  }
  for (let d = 0; d < dim; d++) {
    stds[d] = Math.sqrt(stds[d] / n);
  }

  return matrix.map((row) =>
    row.map((val, d) => (stds[d] > 0 ? (val - means[d]) / stds[d] : 0)),
  );
}

function makeResult(base) {
  return {
    status: "ok",
    kind: "",
    title: "",
    subtitle: "",
    summary: "",
    columns: [],
    rows: [],
    chart: null,
    ...base,
  };
}

function topoSort(nodes, edges) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map(nodes.map((n) => [n.id, 0]));
  const adj = new Map(nodes.map((n) => [n.id, []]));

  for (const e of edges) {
    if (!nodeMap.has(e.from) || !nodeMap.has(e.to)) continue;
    adj.get(e.from).push(e.to);
    inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1);
  }

  const queue = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const nxt of adj.get(id) || []) {
      const nextDeg = inDegree.get(nxt) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }

  const orderedSet = new Set(order);
  const cycleIds = nodes.filter((n) => !orderedSet.has(n.id)).map((n) => n.id);
  return { order, cycleIds };
}

function hasSankeyCycle(links) {
  const adj = new Map();
  const nodes = new Set();
  for (const l of links) {
    if (l.source === l.target) return true;
    nodes.add(l.source);
    nodes.add(l.target);
    if (!adj.has(l.source)) adj.set(l.source, []);
    adj.get(l.source).push(l.target);
  }
  const state = new Map(); // 1 = visiting, 2 = visited
  function dfs(u) {
    state.set(u, 1);
    for (const v of adj.get(u) || []) {
      const s = state.get(v) || 0;
      if (s === 1) return true;
      if (s === 0 && dfs(v)) return true;
    }
    state.set(u, 2);
    return false;
  }
  for (const u of nodes) {
    if (!state.get(u) && dfs(u)) return true;
  }
  return false;
}

function extractBarOrLine(upstream, kind, customTitle) {
  const title = customTitle || upstream.title || "統計圖表";
  if (upstream.categories?.length && upstream.series?.length) {
    return {
      kind,
      title,
      categories: upstream.categories,
      series: upstream.series,
    };
  }
  if (upstream.kind === "kmeans" && upstream.rows?.length) {
    return {
      kind,
      title,
      categories: upstream.rows.map((r) => String(r[0])),
      series: [
        { name: "人數", data: upstream.rows.map((r) => Number(r[1]) || 0) },
        {
          name: "平均通過率 (%)",
          data: upstream.rows.map((r) => Number(r[5]) || 0),
        },
      ],
    };
  }
  if (upstream.cells?.length) {
    const top = [...upstream.cells].sort((a, b) => b.n - a.n).slice(0, 12);
    return {
      kind,
      title,
      categories: top.map((c) => `${c.source} → ${c.target}`),
      series: [{ name: "轉移次數", data: top.map((c) => c.n) }],
    };
  }
  if (upstream.rows?.length && upstream.columns?.length >= 2) {
    const numIdx = upstream.columns.findIndex(
      (_, i) => i > 0 && typeof upstream.rows[0][i] === "number",
    );
    const valCol = numIdx >= 0 ? numIdx : 1;
    return {
      kind,
      title,
      categories: upstream.rows.map((r) => String(r[0])),
      series: [
        {
          name: upstream.columns[valCol] || "數值",
          data: upstream.rows.map((r) => Number(r[valCol]) || 0),
        },
      ],
    };
  }
  return { kind, title, categories: [], series: [] };
}

function extractScatter(upstream, params = {}) {
  const title = params.title || `${upstream.title || "分布"} 散點圖`;
  const xKey = params.xAxis || "days";
  const yKey = params.yAxis || "avgSub";

  if (upstream.points?.length) {
    const byGroup = new Map();
    for (const p of upstream.points) {
      const gName =
        typeof p.group === "number" ? `第 ${p.group} 群` : String(p.group || "全部");
      if (!byGroup.has(gName)) byGroup.set(gName, []);
      byGroup.get(gName).push([
        round(Number(p[xKey]) || 0, 2),
        round(Number(p[yKey]) || 0, 2),
        p.code || gName,
      ]);
    }
    const groups = [...byGroup.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, data]) => ({ name, data }));
    return {
      kind: "scatter",
      title,
      xName: AXIS_LABELS[xKey] || xKey,
      yName: AXIS_LABELS[yKey] || yKey,
      groups,
    };
  }

  if (
    (upstream.kind === "difficulty" || upstream.kind === "filter_tasks") &&
    upstream.rows?.length
  ) {
    const isTopics = upstream.columns?.length >= 7;
    const labelIdx = isTopics ? 2 : 0;
    const xIdx = isTopics ? 4 : 3;
    const yIdx = isTopics ? 5 : 4;
    return {
      kind: "scatter",
      title,
      xName: upstream.columns[xIdx] || "首次通過 %",
      yName: upstream.columns[yIdx] || "中位嘗試",
      groups: [
        {
          name: upstream.title || "題目",
          data: upstream.rows.map((r) => [
            Number(r[xIdx]) || 0,
            Number(r[yIdx]) || 0,
            String(r[labelIdx]),
          ]),
        },
      ],
    };
  }

  // Generic numeric-column fallback
  const cols = upstream.columns || [];
  const rows = upstream.rows || [];
  const numCols = cols
    .map((name, idx) => ({ name, idx }))
    .filter(({ idx }) => rows.some((r) => typeof r[idx] === "number"));
  if (numCols.length >= 2) {
    const xc = numCols[0];
    const yc = numCols[1];
    return {
      kind: "scatter",
      title,
      xName: xc.name,
      yName: yc.name,
      groups: [
        {
          name: upstream.title || "資料點",
          data: rows.map((r) => [
            Number(r[xc.idx]) || 0,
            Number(r[yc.idx]) || 0,
            String(r[0] ?? ""),
          ]),
        },
      ],
    };
  }

  return {
    kind: "scatter",
    title,
    xName: AXIS_LABELS[xKey] || xKey,
    yName: AXIS_LABELS[yKey] || yKey,
    groups: [],
  };
}

function extractHeatmap(upstream, customTitle) {
  const title = customTitle || `${upstream.title || "指標"} 熱力圖`;

  if (upstream.cells?.length) {
    const yLabels =
      upstream.yLabels?.length
        ? upstream.yLabels
        : [...new Set(upstream.cells.map((c) => c.source))];
    const xLabels =
      upstream.xLabels?.length
        ? upstream.xLabels
        : [...new Set(upstream.cells.map((c) => c.target))];
    const yIdx = new Map(yLabels.map((l, i) => [l, i]));
    const xIdx = new Map(xLabels.map((l, i) => [l, i]));
    const data = upstream.cells
      .filter((c) => xIdx.has(c.target) && yIdx.has(c.source))
      .map((c) => [xIdx.get(c.target), yIdx.get(c.source), c.n]);
    return { kind: "heatmap", title, xLabels, yLabels, data };
  }

  if (upstream.categories?.length && upstream.series?.length) {
    const xLabels = upstream.categories;
    const yLabels = upstream.series.map((s) => s.name);
    const data = [];
    upstream.series.forEach((s, yi) => {
      s.data.forEach((v, xi) => {
        data.push([xi, yi, round(Number(v) || 0, 2)]);
      });
    });
    return { kind: "heatmap", title, xLabels, yLabels, data };
  }

  const cols = upstream.columns || [];
  const rows = upstream.rows || [];
  const numCols = cols
    .map((name, idx) => ({ name, idx }))
    .filter(({ idx }) => rows.some((r) => typeof r[idx] === "number"));
  if (numCols.length && rows.length) {
    const capped = rows.slice(0, 12);
    const xLabels = numCols.map((c) => c.name);
    const yLabels = capped.map((r) => String(r[0]));
    const data = [];
    capped.forEach((r, yi) => {
      numCols.forEach((c, xi) => {
        data.push([xi, yi, round(Number(r[c.idx]) || 0, 2)]);
      });
    });
    return { kind: "heatmap", title, xLabels, yLabels, data };
  }

  return { kind: "heatmap", title, xLabels: [], yLabels: [], data: [] };
}

function extractSankey(upstream, customTitle) {
  const title = customTitle || `${upstream.title || "流向"} 桑基圖`;

  if (upstream.cells?.length) {
    const rawLinks = upstream.cells
      .filter((c) => c.n > 0)
      .sort((a, b) => b.n - a.n)
      .slice(0, 24)
      .map((c) => ({ source: c.source, target: c.target, value: c.n }));

    const cyclic = hasSankeyCycle(rawLinks);
    const links = cyclic
      ? rawLinks.map((l) => ({
          source: l.source,
          target: `${l.target} (後)`,
          value: l.value,
        }))
      : rawLinks;

    const nodeNames = new Set();
    for (const l of links) {
      nodeNames.add(l.source);
      nodeNames.add(l.target);
    }
    return {
      kind: "sankey",
      title,
      nodes: [...nodeNames].map((name) => ({ name })),
      links,
    };
  }

  if (upstream.kind === "kmeans" && upstream.rows?.length) {
    const root = "全部學生";
    const links = upstream.rows.map((r) => ({
      source: root,
      target: String(r[0]),
      value: Math.max(0, Number(r[1]) || 0),
    }));
    return {
      kind: "sankey",
      title,
      nodes: [{ name: root }, ...links.map((l) => ({ name: l.target }))],
      links,
    };
  }

  if (upstream.kind === "feedback" && upstream.rows?.length) {
    const root = "失敗後重試";
    const links = upstream.rows.map((r) => ({
      source: root,
      target: String(r[0]),
      value: Math.max(0, Number(r[1]) || 0),
    }));
    return {
      kind: "sankey",
      title,
      nodes: [{ name: root }, ...links.map((l) => ({ name: l.target }))],
      links,
    };
  }

  if (upstream.rows?.length && upstream.columns?.length >= 2) {
    const root = upstream.title || "總計";
    const numIdx = upstream.columns.findIndex(
      (_, i) => i > 0 && typeof upstream.rows[0][i] === "number",
    );
    const valCol = numIdx >= 0 ? numIdx : 1;
    const links = upstream.rows
      .slice(0, 12)
      .map((r) => ({
        source: root,
        target: String(r[0]),
        value: Math.max(0, Number(r[valCol]) || 0),
      }))
      .filter((l) => l.value > 0);
    const nodeNames = new Set([root]);
    links.forEach((l) => nodeNames.add(l.target));
    return {
      kind: "sankey",
      title,
      nodes: [...nodeNames].map((name) => ({ name })),
      links,
    };
  }

  return { kind: "sankey", title, nodes: [], links: [] };
}

function extractBox(upstream, customTitle) {
  const title = customTitle || `${upstream.title || "指標"} 盒鬚圖`;

  if (upstream.quantiles?.length) {
    return {
      kind: "box",
      title: customTitle || `${upstream.title || "分群"} 活躍天數分布`,
      categories: upstream.quantiles.map((q) => q.group),
      data: upstream.quantiles.map((q) => q.days),
    };
  }

  const cols = upstream.columns || [];
  const rows = upstream.rows || [];
  const numCols = cols
    .map((name, idx) => ({ name, idx }))
    .filter(({ idx }) => rows.some((r) => typeof r[idx] === "number"));

  if (numCols.length) {
    return {
      kind: "box",
      title,
      categories: numCols.map((c) => c.name),
      data: numCols.map((c) =>
        fiveNumberSummary(rows.map((r) => Number(r[c.idx]))),
      ),
    };
  }

  return { kind: "box", title, categories: [], data: [] };
}

export async function executeWorkflow(nodes, edges, ctx = {}) {
  const {
    year,
    report,
    trend = [],
    fetchStudents,
    fetchTransitions,
  } = ctx;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const incoming = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    if (nodeMap.has(e.from) && nodeMap.has(e.to)) {
      incoming.get(e.to).push(e.from);
    }
  }

  const { order, cycleIds } = topoSort(nodes, edges);
  const results = {};

  for (const id of cycleIds) {
    const node = nodeMap.get(id);
    const def = NODE_CATALOG[node?.type];
    results[id] = makeResult({
      status: "error",
      kind: node?.type || "unknown",
      title: def?.label || node?.type || "節點",
      summary: "偵測到循環連線",
      message: "偵測到循環連線",
    });
  }

  for (const id of order) {
    const node = nodeMap.get(id);
    if (!node) continue;
    const def = NODE_CATALOG[node.type];
    const params = { ...(def?.defaultParams || {}), ...(node.params || {}) };
    const upstreamList = (incoming.get(id) || [])
      .map((uid) => results[uid])
      .filter(Boolean);
    const primary = upstreamList[0];

    try {
      switch (node.type) {
        case "dataset": {
          if (!report) {
            results[id] = makeResult({
              status: "empty",
              kind: "dataset",
              title: "課程資料集",
              summary: "尚無學年資料",
              message: "尚無學年資料",
            });
            break;
          }
          const rows = [
            ["學年", year ?? "—", "目前選取的資料學年"],
            ["活躍學生數", report.students ?? 0, "有提交紀錄的不重複學生"],
            ["有效提交數", report.n ?? 0, "納入統計的評測提交總數"],
            ["學生 × 配題", report.pairs ?? 0, "同人同配題只計一次"],
            ["曾通過率 (%)", report.passed ?? 0, "至少全通過一次的配題組占比"],
            ["題目數", report.topics?.length ?? 0, "本學年涵蓋題目數量"],
            ["章節數", report.chapters?.length ?? 0, "本學年涵蓋章節數量"],
            ["活躍週數", report.weeks?.length ?? 0, "有提交紀錄的週次數量"],
          ];
          results[id] = makeResult({
            kind: "dataset",
            title: `${year ? year + " 學年 " : ""}課程資料集`,
            subtitle: `${report.students ?? 0} 位學生 · ${report.n ?? 0} 筆提交`,
            summary: `共 ${report.students ?? 0} 人、${report.n ?? 0} 次提交，曾通過率 ${report.passed ?? 0}%。`,
            columns: ["指標", "數值", "說明"],
            rows,
          });
          break;
        }

        case "filter_tasks": {
          if (!report?.topics?.length) {
            results[id] = makeResult({
              status: "empty",
              kind: "filter_tasks",
              title: "題目篩選",
              summary: "資料集中沒有題目彙總資料",
              message: "資料集中沒有題目彙總資料",
            });
            break;
          }
          const minStudents = clampInt(params.minStudents, 1, 10000, 10);
          const keyword = String(params.keyword || "").trim().toLowerCase();
          const limit = clampInt(params.limit, 1, 100, 12);
          const sourceTasks = primary?.tasks || report.topics;

          const filtered = sourceTasks
            .filter((t) => {
              const stu = Number(t[3]) || 0;
              if (stu < minStudents) return false;
              if (!keyword) return true;
              return `${t[0]} ${t[1]} ${t[2]}`.toLowerCase().includes(keyword);
            })
            .slice(0, limit);

          results[id] = makeResult({
            status: filtered.length ? "ok" : "empty",
            kind: "filter_tasks",
            title: "題目篩選結果",
            subtitle: `門檻 ≥ ${minStudents} 人${keyword ? ` · 關鍵字「${params.keyword}」` : ""}`,
            summary: filtered.length
              ? `篩選出 ${filtered.length} 道題目（上限 ${limit}）。`
              : "查無符合篩選條件的題目。",
            columns: [
              "題號",
              "章節",
              "題名",
              "作答人數",
              "首次通過 %",
              "中位嘗試",
              "最終通過 %",
            ],
            rows: filtered,
            tasks: filtered,
            categories: filtered.map((t) => t[2]),
            series: [
              { name: "首次通過率 (%)", data: filtered.map((t) => t[4]) },
              { name: "最終通過率 (%)", data: filtered.map((t) => t[6]) },
            ],
            message: filtered.length ? undefined : "查無符合篩選條件的題目。",
          });
          break;
        }

        case "stats_overview": {
          const metric = params.metric || "weeks";
          if (metric === "weeks") {
            const weeks = report?.weeks || [];
            if (!weeks.length) {
              results[id] = makeResult({
                status: "empty",
                kind: "stats_overview",
                title: "每週活躍人數趨勢",
                summary: "此學年無每週活躍資料",
                message: "此學年無每週活躍資料",
              });
              break;
            }
            const categories = weeks.map((w) =>
              w.week.slice(5).replace("-", "/"),
            );
            const data = weeks.map((w) => w.count);
            const peak = Math.max(...data);
            results[id] = makeResult({
              kind: "stats_overview",
              title: "每週活躍人數趨勢",
              subtitle: `共 ${weeks.length} 週 · 最高 ${peak} 人`,
              summary: `觀察 ${weeks.length} 週，單週最高活躍 ${peak} 人。`,
              columns: ["週次起始日", "活躍人數"],
              rows: weeks.map((w) => [w.week, w.count]),
              categories,
              series: [{ name: "活躍人數", data }],
            });
          } else if (metric === "deadline") {
            const timing = report?.timing || [];
            if (!timing.length) {
              results[id] = makeResult({
                status: "empty",
                kind: "stats_overview",
                title: "截止時間距通過率",
                summary: "此學年無截止時間分桶資料",
                message: "此學年無截止時間分桶資料",
              });
              break;
            }
            results[id] = makeResult({
              kind: "stats_overview",
              title: "截止時間距通過率",
              subtitle: `共 ${timing.length} 個時間區間`,
              summary: timing
                .map(([label, n, v]) => `${label} ${v}%（${n} 組）`)
                .join("、"),
              columns: ["距截止時間", "配題組數", "曾通過率 %"],
              rows: timing,
              categories: timing.map((r) => r[0]),
              series: [{ name: "曾通過率 (%)", data: timing.map((r) => r[2]) }],
            });
          } else {
            if (!trend.length) {
              results[id] = makeResult({
                status: "empty",
                kind: "stats_overview",
                title: "歷年通過率趨勢",
                summary: "尚無跨學年趨勢資料",
                message: "尚無跨學年趨勢資料",
              });
              break;
            }
            results[id] = makeResult({
              kind: "stats_overview",
              title: "歷年通過率趨勢",
              subtitle: `共 ${trend.length} 個學年`,
              summary: trend
                .map((t) => `${t.year} 學年 ${t.passed}%`)
                .join("、"),
              columns: ["學年", "學生數", "有效提交", "配題組數", "曾通過率 %"],
              rows: trend.map((t) => [
                t.year,
                t.students,
                t.n,
                t.pairs,
                t.passed,
              ]),
              categories: trend.map((t) => `${t.year} 學年`),
              series: [
                { name: "曾通過率 (%)", data: trend.map((t) => t.passed) },
              ],
            });
          }
          break;
        }

        case "difficulty": {
          const groupBy = params.groupBy || "topics";
          const sortBy = params.sortBy || "first_asc";
          const limit = clampInt(params.limit, 1, 50, 10);

          if (groupBy === "chapters") {
            const chapters = [...(report?.chapters || [])];
            if (!chapters.length) {
              results[id] = makeResult({
                status: "empty",
                kind: "difficulty",
                title: "章節難度分析",
                summary: "尚無章節彙總資料",
                message: "尚無章節彙總資料",
              });
              break;
            }
            chapters.sort((a, b) => {
              if (sortBy === "first_desc") return b.first - a.first;
              if (sortBy === "tries_desc") return b.tries - a.tries;
              return a.first - b.first;
            });
            const sliced = chapters.slice(0, limit);
            results[id] = makeResult({
              kind: "difficulty",
              title: "章節難度分析",
              subtitle: `依章節加權 · ${sliced.length} 章`,
              summary: sliced
                .map((c) => `${c.chapter} 首次通過 ${c.first}%`)
                .join("、"),
              columns: [
                "章節",
                "題數",
                "配題組數",
                "首次通過 %",
                "中位嘗試",
                "最終通過 %",
              ],
              rows: sliced.map((c) => [
                c.chapter,
                c.tasks,
                c.pairs,
                c.first,
                c.tries,
                c.passed,
              ]),
              categories: sliced.map((c) => c.chapter),
              series: [
                { name: "首次通過率 (%)", data: sliced.map((c) => c.first) },
                { name: "最終通過率 (%)", data: sliced.map((c) => c.passed) },
              ],
            });
          } else {
            const source = [
              ...(primary?.tasks?.length ? primary.tasks : report?.topics || []),
            ];
            if (!source.length) {
              results[id] = makeResult({
                status: "empty",
                kind: "difficulty",
                title: "題目難度分析",
                summary: "查無可分析的題目資料",
                message: "查無可分析的題目資料",
              });
              break;
            }
            source.sort((a, b) => {
              if (sortBy === "first_desc") return b[4] - a[4];
              if (sortBy === "tries_desc") return b[5] - a[5] || a[4] - b[4];
              return a[4] - b[4] || String(a[0]).localeCompare(String(b[0]));
            });
            const sliced = source.slice(0, limit);
            results[id] = makeResult({
              kind: "difficulty",
              title: "題目難度分析",
              subtitle: `依單題排行 · ${sliced.length} 題`,
              summary: `最難題目為「${sliced[0][2]}」（首次通過 ${sliced[0][4]}%）。`,
              columns: [
                "題號",
                "章節",
                "題名",
                "作答人數",
                "首次通過 %",
                "中位嘗試",
                "最終通過 %",
              ],
              rows: sliced,
              categories: sliced.map((r) => r[2]),
              series: [
                { name: "首次通過率 (%)", data: sliced.map((r) => r[4]) },
                { name: "最終通過率 (%)", data: sliced.map((r) => r[6]) },
              ],
            });
          }
          break;
        }

        case "transitions": {
          const mode = params.mode === "first" ? "first" : "all";
          let cells = [];
          let usedFallback = false;

          if (typeof fetchTransitions === "function") {
            try {
              const res = await fetchTransitions(mode);
              if (Array.isArray(res?.cells) && res.cells.length) {
                cells = res.cells.map((c) => ({
                  source: String(c.source),
                  target: String(c.target),
                  n: Number(c.n) || 0,
                }));
              }
            } catch {
              // Fallback to report.seq below
            }
          }

          if (!cells.length && report?.seq) {
            usedFallback = true;
            cells = Object.entries(report.seq)
              .filter(([, n]) => Number(n) > 0)
              .map(([target, n]) => ({
                source: "首次編譯錯誤",
                target,
                n: Number(n),
              }));
          }

          if (!cells.length) {
            results[id] = makeResult({
              status: "empty",
              kind: "transitions",
              title: "錯誤序列轉移",
              summary: "查無可顯示的錯誤轉移紀錄",
              message: "查無可顯示的錯誤轉移紀錄",
            });
            break;
          }

          cells.sort((a, b) => b.n - a.n);
          const yLabels = [...new Set(cells.map((c) => c.source))];
          const xLabels = [...new Set(cells.map((c) => c.target))];
          const total = cells.reduce((s, c) => s + c.n, 0);

          results[id] = makeResult({
            kind: "transitions",
            title: mode === "first" ? "首次編譯錯誤後轉移" : "錯誤序列轉移矩陣",
            subtitle: `${cells.length} 條轉移路徑 · 共 ${total} 次${usedFallback ? "（彙總回退）" : ""}`,
            summary: `最高頻轉移：「${cells[0].source} → ${cells[0].target}」（${cells[0].n} 次）。`,
            columns: ["起始狀態", "下一狀態", "次數"],
            rows: cells.map((c) => [c.source, c.target, c.n]),
            cells,
            xLabels,
            yLabels,
          });
          break;
        }

        case "kmeans": {
          const k = clampInt(params.k, 2, 5, 3);
          const seed = clampInt(params.seed, 1, 999999, 42);
          let students = [];

          if (typeof fetchStudents === "function") {
            try {
              const res = await fetchStudents();
              if (Array.isArray(res)) students = res;
            } catch {
              // Fallback to report.groups below
            }
          }

          if (students.length >= k) {
            const enriched = students.map((s) => {
              const days = Number(s.days) || 0;
              const n = Number(s.n) || 0;
              const pairs = Number(s.pairs) || 0;
              const passed = Number(s.passed) || 0;
              return {
                code: s.code,
                days,
                n,
                pairs,
                passed,
                avgSub: days > 0 ? round(n / days, 2) : 0,
                tries: pairs > 0 ? round(n / pairs, 2) : 0,
              };
            });

            const rawVectors = enriched.map((s) => [s.days, s.avgSub, s.tries]);
            const scaled = standardize(rawVectors);
            const { labels } = runKMeansPlusPlus(scaled, k, seed, 10, 50);

            // Group raw items by cluster label, then sort clusters by mean days ascending
            const buckets = new Map();
            enriched.forEach((s, idx) => {
              const c = labels[idx];
              if (!buckets.has(c)) buckets.set(c, []);
              buckets.get(c).push(s);
            });

            const sortedClusters = [...buckets.values()].sort((a, b) => {
              const avgA = a.reduce((acc, x) => acc + x.days, 0) / a.length;
              const avgB = b.reduce((acc, x) => acc + x.days, 0) / b.length;
              return avgA - avgB;
            });

            const points = [];
            const rows = [];
            const quantiles = [];

            sortedClusters.forEach((members, idx) => {
              const groupNum = idx + 1;
              const groupName = `第 ${groupNum} 群`;
              const count = members.length;
              const avgDays = round(
                members.reduce((acc, x) => acc + x.days, 0) / count,
                1,
              );
              const avgDaily = round(
                members.reduce((acc, x) => acc + x.avgSub, 0) / count,
                2,
              );
              const avgTries = round(
                members.reduce((acc, x) => acc + x.tries, 0) / count,
                2,
              );
              const avgPassed = round(
                members.reduce((acc, x) => acc + x.passed, 0) / count,
                1,
              );

              rows.push([
                groupName,
                count,
                avgDays,
                avgDaily,
                avgTries,
                avgPassed,
              ]);
              quantiles.push({
                group: groupName,
                days: fiveNumberSummary(members.map((m) => m.days)),
                avgSub: fiveNumberSummary(members.map((m) => m.avgSub)),
                tries: fiveNumberSummary(members.map((m) => m.tries)),
              });
              for (const m of members) {
                points.push({
                  code: m.code,
                  group: groupNum,
                  days: m.days,
                  avgSub: m.avgSub,
                  tries: m.tries,
                  n: m.n,
                  pairs: m.pairs,
                  passed: m.passed,
                });
              }
            });

            results[id] = makeResult({
              kind: "kmeans",
              title: `K-Means++ 分群（K=${sortedClusters.length}）`,
              subtitle: `即時運算 · ${enriched.length} 位學生 · seed=${seed}`,
              summary: rows
                .map((r) => `${r[0]} ${r[1]} 人（均活躍 ${r[2]} 天）`)
                .join("、"),
              columns: [
                "群組",
                "人數",
                "平均活躍天數",
                "日均提交",
                "每題平均嘗試",
                "平均通過率 %",
              ],
              rows,
              points,
              quantiles,
              categories: rows.map((r) => r[0]),
              series: [
                { name: "人數", data: rows.map((r) => r[1]) },
                { name: "平均通過率 (%)", data: rows.map((r) => r[5]) },
              ],
            });
            break;
          }

          // Fallback to precomputed report.groups & report.distribution
          const groups = report?.groups || [];
          if (!groups.length) {
            results[id] = makeResult({
              status: "empty",
              kind: "kmeans",
              title: "K-Means++ 分群",
              summary: "學生明細與分群彙總皆不可用，無法執行分群",
              message: "學生明細與分群彙總皆不可用，無法執行分群",
            });
            break;
          }

          const dist = report?.distribution || [];
          const rows = groups.map((g, i) => [
            `第 ${i + 1} 群`,
            g[1],
            g[0],
            g[2],
            g[3],
            g[4],
          ]);
          const points = groups.map((g, i) => ({
            code: `第 ${i + 1} 群質心`,
            group: i + 1,
            days: g[0],
            avgSub: g[2],
            tries: g[3],
            n: Math.round((g[0] || 0) * (g[2] || 0)),
            pairs: 0,
            passed: g[4],
          }));
          const quantiles = dist.map((d, i) => ({
            group: `第 ${i + 1} 群`,
            days: d.days || [0, 0, 0, 0, 0],
            avgSub: d.daily || [0, 0, 0, 0, 0],
            tries: d.tries || [0, 0, 0, 0, 0],
          }));

          results[id] = makeResult({
            kind: "kmeans",
            title: `K-Means++ 分群（預先計算 ${groups.length} 群）`,
            subtitle: "未取得個人明細，使用後端分群彙總",
            summary: rows
              .map((r) => `${r[0]} ${r[1]} 人（均活躍 ${r[2]} 天）`)
              .join("、"),
            columns: [
              "群組",
              "人數",
              "平均活躍天數",
              "日均提交",
              "每題平均嘗試",
              "平均通過率 %",
            ],
            rows,
            points,
            quantiles,
            categories: rows.map((r) => r[0]),
            series: [
              { name: "人數", data: rows.map((r) => r[1]) },
              { name: "平均通過率 (%)", data: rows.map((r) => r[5]) },
            ],
          });
          break;
        }

        case "feedback": {
          const funnelRows = report?.funnel?.rows;
          const fb = report?.feedback || [];
          if (!funnelRows?.length && !fb.length) {
            results[id] = makeResult({
              status: "empty",
              kind: "feedback",
              title: "評測回饋比較",
              summary: "此學年無可比較的評測回饋查看紀錄",
              message: "此學年無可比較的評測回饋查看紀錄",
            });
            break;
          }

          if (funnelRows?.length) {
            const rows = funnelRows.map((r) => [r.label, r.n, r.won, r.rate]);
            results[id] = makeResult({
              kind: "feedback",
              title: "評測回饋查看與重試通過率",
              subtitle: `失敗 ${report.funnel.failed ?? 0} 筆 · 重試 ${report.funnel.retried ?? 0} 筆`,
              summary:
                funnelRows
                  .map((r) => `${r.label} ${r.n} 筆（通過率 ${r.rate}%）`)
                  .join("、") + "。僅供關聯參考。",
              columns: ["分組", "重試筆數", "通過筆數", "下次通過率 %"],
              rows,
              categories: funnelRows.map((r) => r.label),
              series: [
                {
                  name: "下次通過率 (%)",
                  data: funnelRows.map((r) => r.rate),
                },
              ],
            });
          } else {
            results[id] = makeResult({
              kind: "feedback",
              title: "評測回饋查看與重試通過率",
              subtitle: "viewGradingLog 比較",
              summary:
                fb
                  .map(([label, n, rate]) => `${label} ${n} 筆（${rate}%）`)
                  .join("、") + "。僅供關聯參考。",
              columns: ["分組", "重試筆數", "下次通過率 %"],
              rows: fb,
              categories: fb.map((r) => r[0]),
              series: [{ name: "下次通過率 (%)", data: fb.map((r) => r[2]) }],
            });
          }
          break;
        }

        case "forest": {
          const model = report?.forecast ?? report?.model;
          if (!model) {
            results[id] = makeResult({
              status: "empty",
              kind: "forest",
              title: "隨機森林預測",
              summary: "無較早學年可供訓練或缺少測試樣本",
              message: "無較早學年可供訓練或缺少測試樣本",
            });
            break;
          }

          let trainN;
          let testN;
          let mae;
          let baseline;
          if (Array.isArray(model)) {
            [trainN, testN, mae, baseline] = model;
          } else {
            trainN = model.train ?? model.trainN ?? 0;
            testN = model.test ?? model.testN ?? 0;
            mae = model.mae ?? 0;
            baseline = model.baseline ?? 0;
          }

          const better = mae < baseline;
          results[id] = makeResult({
            kind: "forest",
            title: "隨機森林回歸預測",
            subtitle: `訓練 ${trainN} 人次 · 測試 ${testN} 人`,
            summary: `隨機森林 MAE ${mae}，平均值基準 ${baseline} 百分點（${better ? "誤差較基準低" : "未優於基準"}）。`,
            columns: ["模型 / 基準", "平均絕對誤差 MAE (百分點)"],
            rows: [
              ["隨機森林", mae],
              ["平均值基準", baseline],
            ],
            categories: ["隨機森林", "平均值基準"],
            series: [{ name: "MAE (百分點)", data: [mae, baseline] }],
          });
          break;
        }

        case "chart_bar":
        case "chart_line":
        case "chart_scatter":
        case "chart_heatmap":
        case "chart_sankey":
        case "chart_box":
        case "table_view": {
          if (!primary) {
            results[id] = makeResult({
              status: "empty",
              kind: node.type,
              title: def?.label || node.type,
              summary: "請先連接上游資料或演算法節點",
              message: "請先連接上游資料或演算法節點",
            });
            break;
          }
          if (primary.status === "error") {
            results[id] = makeResult({
              status: "error",
              kind: node.type,
              title: def?.label || node.type,
              summary: `上游節點錯誤：${primary.message || primary.summary}`,
              message: primary.message || primary.summary,
            });
            break;
          }
          if (primary.status === "empty") {
            results[id] = makeResult({
              status: "empty",
              kind: node.type,
              title: def?.label || node.type,
              summary: primary.message || primary.summary || "上游無資料",
              message: primary.message || primary.summary || "上游無資料",
            });
            break;
          }

          if (node.type === "table_view") {
            const maxRows = clampInt(params.maxRows, 1, 100, 12);
            const slicedRows = (primary.rows || []).slice(0, maxRows);
            results[id] = makeResult({
              kind: "table",
              title: params.title || `${primary.title || "資料"} 明細表`,
              subtitle: `顯示 ${slicedRows.length} / ${primary.rows?.length || 0} 列`,
              summary: primary.summary,
              columns: primary.columns || [],
              rows: slicedRows,
              chart: null,
            });
            break;
          }

          let chart = null;
          if (node.type === "chart_bar") {
            chart = extractBarOrLine(primary, "bar", params.title);
          } else if (node.type === "chart_line") {
            chart = extractBarOrLine(primary, "line", params.title);
          } else if (node.type === "chart_scatter") {
            chart = extractScatter(primary, params);
          } else if (node.type === "chart_heatmap") {
            chart = extractHeatmap(primary, params.title);
          } else if (node.type === "chart_sankey") {
            chart = extractSankey(primary, params.title);
          } else if (node.type === "chart_box") {
            chart = extractBox(primary, params.title);
          }

          results[id] = makeResult({
            kind: chart.kind,
            title: chart.title || def?.label || node.type,
            subtitle: primary.subtitle || "",
            summary: primary.summary || "",
            columns: primary.columns || [],
            rows: primary.rows || [],
            chart,
          });
          break;
        }

        default: {
          results[id] = makeResult({
            status: "error",
            kind: node.type,
            title: def?.label || node.type,
            summary: `不支援的節點類型：${node.type}`,
            message: `不支援的節點類型：${node.type}`,
          });
        }
      }
    } catch (err) {
      results[id] = makeResult({
        status: "error",
        kind: node.type,
        title: def?.label || node.type,
        summary: err?.message || "節點執行失敗",
        message: err?.message || "節點執行失敗",
      });
    }
  }

  return { results };
}
