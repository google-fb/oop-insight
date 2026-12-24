import { NODE_CATALOG, canConnect } from "./catalog.js";

const LAYOUT_DX = 260;
const LAYOUT_DY = 200;
const LAYOUT_START_X = 40;
const LAYOUT_START_Y = 50;

const CN_NUM = {
  一: 1,
  二: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

const CHART_MATCHERS = [
  { type: "chart_bar", label: "長條圖", pattern: /長條圖|柱狀圖|bar\s*chart|\bbar\b/i },
  { type: "chart_line", label: "折線圖", pattern: /折線圖|趨勢圖|line\s*chart|\bline\b/i },
  { type: "chart_scatter", label: "散點圖", pattern: /散點圖|散布圖|scatter/i },
  { type: "chart_heatmap", label: "熱力圖", pattern: /熱力圖|熱圖|heatmap/i },
  { type: "chart_sankey", label: "桑基圖", pattern: /桑基圖|流向圖|sankey/i },
  { type: "chart_box", label: "盒鬚圖", pattern: /盒鬚圖|箱型圖|box\s*plot|\bbox\b/i },
  { type: "table_view", label: "表格", pattern: /表格|資料表|檢視表|table/i },
];

const CHART_UPSTREAM_AFFINITY = {
  chart_scatter: ["kmeans", "difficulty", "stats_overview"],
  chart_box: ["kmeans", "difficulty", "feedback"],
  chart_heatmap: ["transitions", "difficulty", "stats_overview"],
  chart_sankey: ["transitions"],
  chart_line: ["stats_overview", "difficulty", "forest"],
  chart_bar: ["difficulty", "feedback", "stats_overview", "kmeans", "forest"],
  table_view: ["difficulty", "kmeans", "transitions", "feedback", "stats_overview", "forest", "filter_tasks"],
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function parseCnNumber(token) {
  if (!token) return null;
  if (/^\d+$/.test(token)) return Number(token);
  if (token === "十") return 10;
  if (token.startsWith("十")) return 10 + (CN_NUM[token[1]] ?? 0);
  if (token.endsWith("十")) return (CN_NUM[token[0]] ?? 0) * 10;
  if (token.includes("十")) {
    const [tens, ones] = token.split("十");
    return (CN_NUM[tens] ?? 1) * 10 + (CN_NUM[ones] ?? 0);
  }
  return CN_NUM[token] ?? null;
}

function extractK(text) {
  const patterns = [
    /\bk\s*[:=為是]?\s*(\d+)/i,
    /(\d+)\s*群/,
    /([二兩三四五])\s*群/,
    /(\d+)\s*clusters?/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const n = parseCnNumber(m[1]);
      if (Number.isFinite(n)) return clamp(Math.round(n), 2, 5);
    }
  }
  return null;
}

function extractMinStudents(text) {
  const patterns = [
    /(?:至少|最低|大於|>=?)\s*(\d+)\s*(?:人|位|名|students?)/i,
    /(\d+)\s*(?:人|位|名|students?)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > 0) return clamp(Math.round(n), 1, 200);
    }
  }
  return null;
}

function extractLimit(text) {
  const patterns = [
    /(?:前|最多|列出|顯示|取)\s*(\d+)\s*(?:道?題|筆|個|items?|tasks?)/i,
    /(\d+)\s*(?:道?題|筆|items?|tasks?)/i,
    /(?:前|最多|列出|顯示|取)\s*([一二兩三四五六七八九十]+)\s*(?:道?題|筆)/,
    /([一二兩三四五六七八九十]+)\s*(?:道?題|筆)/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const n = parseCnNumber(m[1]);
      if (Number.isFinite(n) && n > 0) return clamp(Math.round(n), 3, 50);
    }
  }
  return null;
}

function extractKeyword(text) {
  if (/hello\s*world/i.test(text)) return "Hello World";
  const quoted = text.match(/[「『"'`]([^」』"'`]{1,40})[」』"'`]/);
  if (quoted) return quoted[1].trim();
  const explicit = text.match(/(?:關鍵字|搜尋|包含|名稱為)\s*[:：為是]?\s*([A-Za-z0-9_+#.-]+(?:\s+[A-Za-z0-9_+#.-]+)?)/i);
  if (explicit) return explicit[1].trim();
  return "";
}

function cloneNodes(nodes) {
  if (!Array.isArray(nodes)) return [];
  return nodes.map((n) => ({
    ...n,
    params: n?.params && typeof n.params === "object" ? { ...n.params } : {},
  }));
}

function cloneEdges(edges) {
  if (!Array.isArray(edges)) return [];
  return edges.map((e) => ({ ...e }));
}

function nextId(prefix, items) {
  const used = new Set(items.map((x) => x.id));
  let i = 1;
  while (used.has(`${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}

function sanitizeParams(type, rawParams) {
  const def = NODE_CATALOG[type];
  const base = { ...(def?.defaultParams || {}) };
  if (!rawParams || typeof rawParams !== "object") return base;

  const schemaMap = new Map((def?.paramSchema || []).map((s) => [s.key, s]));
  for (const [key, val] of Object.entries(rawParams)) {
    const field = schemaMap.get(key);
    if (!field) continue;
    if (field.type === "number") {
      const num = Number(val);
      if (!Number.isFinite(num)) continue;
      const min = field.min ?? -Infinity;
      const max = field.max ?? Infinity;
      base[key] = clamp(Math.round(num), min, max);
    } else if (field.type === "select") {
      const allowed = new Set((field.options || []).map((o) => o.value));
      if (allowed.has(val)) base[key] = val;
    } else if (field.type === "text") {
      if (typeof val === "string") base[key] = val.slice(0, 80);
    } else {
      base[key] = val;
    }
  }
  return base;
}

/**
 * Compute clean left-to-right topological column layout with generous spacing.
 */
export function autoLayout(nodes = [], edges = []) {
  if (!Array.isArray(nodes) || nodes.length === 0) return [];
  const safeNodes = cloneNodes(nodes);
  const safeEdges = Array.isArray(edges) ? edges : [];

  const indexMap = new Map();
  const nodeIds = new Set();
  safeNodes.forEach((n, idx) => {
    indexMap.set(n.id, idx);
    nodeIds.add(n.id);
  });

  const depth = new Map();
  const inDegree = new Map();
  const outgoing = new Map();
  for (const n of safeNodes) {
    depth.set(n.id, 0);
    inDegree.set(n.id, 0);
    outgoing.set(n.id, []);
  }

  for (const e of safeEdges) {
    if (!nodeIds.has(e?.from) || !nodeIds.has(e?.to) || e.from === e.to) continue;
    outgoing.get(e.from).push(e.to);
    inDegree.set(e.to, inDegree.get(e.to) + 1);
  }

  // Kahn's topological traversal with depth relaxation (safe against cycles).
  const queue = [];
  for (const n of safeNodes) {
    if (inDegree.get(n.id) === 0) queue.push(n.id);
  }

  const visited = new Set();
  while (queue.length > 0) {
    const id = queue.shift();
    visited.add(id);
    const d = depth.get(id);
    for (const next of outgoing.get(id)) {
      if (depth.get(next) < d + 1) depth.set(next, d + 1);
      inDegree.set(next, inDegree.get(next) - 1);
      if (inDegree.get(next) === 0) queue.push(next);
    }
  }

  // Place any nodes left inside a cycle without infinite looping.
  if (visited.size < safeNodes.length) {
    const maxKnown = Math.max(0, ...depth.values());
    for (const n of safeNodes) {
      if (!visited.has(n.id)) {
        depth.set(n.id, Math.max(depth.get(n.id), maxKnown));
      }
    }
  }

  const columns = new Map();
  for (const n of safeNodes) {
    const col = depth.get(n.id);
    if (!columns.has(col)) columns.set(col, []);
    columns.get(col).push(n);
  }

  const colSizes = [...columns.values()].map((list) => list.length);
  const maxRows = colSizes.length ? Math.max(...colSizes) : 1;

  const posMap = new Map();
  for (const [col, list] of columns.entries()) {
    list.sort((a, b) => (indexMap.get(a.id) ?? 0) - (indexMap.get(b.id) ?? 0));
    const offsetY = Math.round(((maxRows - list.length) * LAYOUT_DY) / 2);
    list.forEach((n, row) => {
      posMap.set(n.id, {
        x: LAYOUT_START_X + col * LAYOUT_DX,
        y: LAYOUT_START_Y + offsetY + row * LAYOUT_DY,
      });
    });
  }

  return safeNodes.map((n) => {
    const pos = posMap.get(n.id);
    return {
      ...n,
      x: pos ? pos.x : LAYOUT_START_X,
      y: pos ? pos.y : LAYOUT_START_Y,
    };
  });
}

/**
 * Sanitize LLM-returned workflow JSON against NODE_CATALOG and canConnect rules.
 */
export function validateWorkflow(rawNodes = [], rawEdges = []) {
  const nodes = [];
  const usedNodeIds = new Set();
  const idRemap = new Map();

  if (Array.isArray(rawNodes)) {
    for (const raw of rawNodes) {
      if (!raw || typeof raw !== "object") continue;
      const type = raw.type;
      if (!type || !Object.prototype.hasOwnProperty.call(NODE_CATALOG, type)) {
        continue;
      }
      const origId = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : null;
      let id = origId && !usedNodeIds.has(origId) ? origId : nextId("n", nodes);
      usedNodeIds.add(id);
      if (origId && !idRemap.has(origId)) idRemap.set(origId, id);

      nodes.push({
        id,
        type,
        x: Number.isFinite(raw.x) ? raw.x : 0,
        y: Number.isFinite(raw.y) ? raw.y : 0,
        params: sanitizeParams(type, raw.params),
      });
    }
  }

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const edges = [];
  const seenPairs = new Set();

  if (Array.isArray(rawEdges)) {
    for (const raw of rawEdges) {
      if (!raw || typeof raw !== "object") continue;
      const from = idRemap.get(raw.from) ?? raw.from;
      const to = idRemap.get(raw.to) ?? raw.to;
      if (!from || !to || from === to) continue;
      const fromNode = nodeById.get(from);
      const toNode = nodeById.get(to);
      if (!fromNode || !toNode) continue;
      if (!canConnect(fromNode.type, toNode.type)) continue;
      const pairKey = `${from}->${to}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const id =
        typeof raw.id === "string" && raw.id.trim() && !edges.some((e) => e.id === raw.id.trim())
          ? raw.id.trim()
          : nextId("e", edges);
      edges.push({ id, from, to });
    }
  }

  return {
    nodes: autoLayout(nodes, edges),
    edges,
  };
}

function buildWorkflow(nodeSpecs, edgePairs) {
  const nodes = nodeSpecs.map((spec, i) => ({
    id: spec.id || `n${i + 1}`,
    type: spec.type,
    x: 0,
    y: 0,
    params: sanitizeParams(spec.type, spec.params),
  }));
  const edges = edgePairs.map(([from, to], i) => ({
    id: `e${i + 1}`,
    from,
    to,
  }));
  return {
    nodes: autoLayout(nodes, edges),
    edges,
  };
}

function findBestUpstreamNode(nodes, chartType) {
  const preferred = CHART_UPSTREAM_AFFINITY[chartType] || [];
  for (const type of preferred) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      if (nodes[i].type === type && canConnect(nodes[i].type, chartType)) {
        return nodes[i];
      }
    }
  }
  for (let i = nodes.length - 1; i >= 0; i--) {
    if (NODE_CATALOG[nodes[i].type]?.category === "algo" && canConnect(nodes[i].type, chartType)) {
      return nodes[i];
    }
  }
  for (let i = nodes.length - 1; i >= 0; i--) {
    if (canConnect(nodes[i].type, chartType)) {
      return nodes[i];
    }
  }
  return null;
}

/**
 * Deterministic, zero-API-key Traditional Chinese & English natural-language workflow planner.
 */
export function planWorkflowLocal(prompt, currentNodes = [], currentEdges = []) {
  const text = String(prompt ?? "").trim();
  const lower = text.toLowerCase();
  const safeNodes = cloneNodes(currentNodes);
  const safeEdges = cloneEdges(currentEdges);

  if (!text) {
    return {
      mode: "local",
      reply: "請輸入你想建立或調整的分析流程，例如：「做 4 群 K-Means 分群」、「分析首次通過率最低的 5 題」、「查看錯誤轉移熱力圖與桑基圖」。",
      nodes: safeNodes,
      edges: safeEdges,
      summary: "未提供指令",
    };
  }

  // 1. Reset / clear canvas
  if (/清空|重設|清除|\breset\b|\bclear\b/i.test(text)) {
    return {
      mode: "local",
      reply: "已清空畫布上的所有節點與連線。你可以隨時告訴我新的分析需求。",
      nodes: [],
      edges: [],
      summary: "清空畫布",
    };
  }

  // 2. Modify existing node params (e.g., canvas already has kmeans and user says "改成 4 群" / "k=5")
  const hasKmeans = safeNodes.some((n) => n.type === "kmeans");
  const isModifyIntent = /改成|改為|調整|修改|換成|設成|設為|更新|\bchange\b|\bupdate\b|\bset\b/i.test(text);
  const extractedK = extractK(text);

  if (hasKmeans && extractedK !== null && (isModifyIntent || /^\s*k\s*[:=]\s*\d+\s*$/i.test(text))) {
    const updated = safeNodes.map((n) =>
      n.type === "kmeans"
        ? { ...n, params: sanitizeParams("kmeans", { ...n.params, k: extractedK }) }
        : n,
    );
    return {
      mode: "local",
      reply: `已將現有的 K-Means++ 節點分群數更新為 K = ${extractedK}。`,
      nodes: autoLayout(updated, safeEdges),
      edges: safeEdges,
      summary: `更新 K-Means K=${extractedK}`,
    };
  }

  const hasTransitions = safeNodes.some((n) => n.type === "transitions");
  if (hasTransitions && isModifyIntent && /首錯|首次|全部/.test(text)) {
    const nextMode = /首錯|首次/.test(text) ? "first" : "all";
    const updated = safeNodes.map((n) =>
      n.type === "transitions"
        ? { ...n, params: sanitizeParams("transitions", { ...n.params, mode: nextMode }) }
        : n,
    );
    return {
      mode: "local",
      reply: `已將錯誤序列轉移節點統計範圍切換為「${nextMode === "first" ? "僅首次即編譯錯誤" : "全部失敗後轉移"}」。`,
      nodes: autoLayout(updated, safeEdges),
      edges: safeEdges,
      summary: `更新錯誤轉移 mode=${nextMode}`,
    };
  }

  // 3. Incremental add chart node
  if (/新增|加一個|加上|多加|加入|\badd\b/i.test(text)) {
    const matchedChart = CHART_MATCHERS.find((m) => m.pattern.test(text));
    if (matchedChart) {
      const nextNodes = cloneNodes(safeNodes);
      const nextEdges = cloneEdges(safeEdges);
      let upstream = findBestUpstreamNode(nextNodes, matchedChart.type);

      if (!upstream && nextNodes.length === 0) {
        const dsNode = {
          id: nextId("n", nextNodes),
          type: "dataset",
          x: 0,
          y: 0,
          params: {},
        };
        nextNodes.push(dsNode);
        upstream = dsNode;
      }

      const newNode = {
        id: nextId("n", nextNodes),
        type: matchedChart.type,
        x: 0,
        y: 0,
        params: sanitizeParams(matchedChart.type, {}),
      };
      nextNodes.push(newNode);

      let connectNote = "";
      if (upstream && canConnect(upstream.type, newNode.type)) {
        nextEdges.push({
          id: nextId("e", nextEdges),
          from: upstream.id,
          to: newNode.id,
        });
        connectNote = `並連接至「${NODE_CATALOG[upstream.type].label}」(${upstream.id})`;
      }

      return {
        mode: "local",
        reply: `已新增「${matchedChart.label}」節點${connectNote}，並重新排列版面。`,
        nodes: autoLayout(nextNodes, nextEdges),
        edges: nextEdges,
        summary: `新增${matchedChart.label}`,
      };
    }
  }

  // 4. K-Means / clustering workflow
  if (/分群|kmeans|k-means|散點|cluster/i.test(text)) {
    const k = extractedK ?? 3;
    const { nodes, edges } = buildWorkflow(
      [
        { id: "n1", type: "dataset" },
        { id: "n2", type: "kmeans", params: { k, seed: 42 } },
        { id: "n3", type: "chart_scatter", params: { xAxis: "days", yAxis: "avgSub" } },
        { id: "n4", type: "chart_box" },
      ],
      [
        ["n1", "n2"],
        ["n2", "n3"],
        ["n2", "n4"],
      ],
    );
    return {
      mode: "local",
      reply: `已建立 K-Means++ 分群流程（K = ${k}）：課程資料集 → K-Means++ 分群 → 散點分布圖 + 盒鬚分布圖。`,
      nodes,
      edges,
      summary: `K-Means++ 分群 (K=${k})`,
    };
  }

  // 5. Difficulty / tasks / search workflow
  if (/難度|題目|搜尋|首次通過|hello\s*world|difficulty|task/i.test(text)) {
    const minStudents = extractMinStudents(text) ?? 10;
    const limit = extractLimit(text);
    const keyword = extractKeyword(text);
    const filterLimit = limit ? clamp(limit, 3, 50) : 12;
    const diffLimit = limit ? clamp(limit, 3, 30) : 10;
    const groupBy = /章節|chapter/i.test(text) ? "chapters" : "topics";
    const sortBy = /嘗試|tries/i.test(text)
      ? "tries_desc"
      : /由高到低|最高|最簡單|desc/i.test(text)
        ? "first_desc"
        : "first_asc";

    const { nodes, edges } = buildWorkflow(
      [
        { id: "n1", type: "dataset" },
        { id: "n2", type: "filter_tasks", params: { minStudents, keyword, limit: filterLimit } },
        { id: "n3", type: "difficulty", params: { groupBy, sortBy, limit: diffLimit } },
        { id: "n4", type: "chart_bar" },
        { id: "n5", type: "table_view", params: { maxRows: Math.max(5, Math.min(50, diffLimit)) } },
      ],
      [
        ["n1", "n2"],
        ["n2", "n3"],
        ["n3", "n4"],
        ["n3", "n5"],
      ],
    );

    const details = [`最低作答 ${minStudents} 人`, `顯示 ${diffLimit} 筆`];
    if (keyword) details.push(`關鍵字「${keyword}」`);
    return {
      mode: "local",
      reply: `已建立題目難度分析流程（${details.join("、")}）：課程資料集 → 題目篩選 → 題目難度分析 → 長條圖 + 資料檢視表。`,
      nodes,
      edges,
      summary: `題目難度分析 (${details.join("、")})`,
    };
  }

  // 6. Error transitions workflow
  if (/錯誤|轉移|編譯|熱力|桑基|sankey|heatmap|transition/i.test(text)) {
    const mode = /首錯|首次|first/i.test(text) ? "first" : "all";
    const { nodes, edges } = buildWorkflow(
      [
        { id: "n1", type: "dataset" },
        { id: "n2", type: "transitions", params: { mode } },
        { id: "n3", type: "chart_heatmap" },
        { id: "n4", type: "chart_sankey" },
      ],
      [
        ["n1", "n2"],
        ["n2", "n3"],
        ["n2", "n4"],
      ],
    );
    const modeLabel = mode === "first" ? "僅首次即編譯錯誤" : "全部失敗後轉移";
    return {
      mode: "local",
      reply: `已建立錯誤序列轉移診斷流程（${modeLabel}）：課程資料集 → 錯誤序列轉移 → 熱力矩陣圖 + 桑基流向圖。`,
      nodes,
      edges,
      summary: `錯誤轉移分析 (${modeLabel})`,
    };
  }

  // 7. Overview / trend / deadline / forest workflow
  if (/趨勢|活躍|每週|折線|截止|預測|森林|trend|overview|deadline|forest|forecast/i.test(text)) {
    const wantsDeadline = /截止|deadline/i.test(text);
    const wantsYears = /歷年|學年|years?/i.test(text);
    const wantsForest = /預測|森林|forest|forecast/i.test(text);
    const wantsFeedback = /回饋|viewgradinglog|feedback/i.test(lower);

    const metric = wantsDeadline ? "deadline" : wantsYears ? "years" : "weeks";
    const statsChart = wantsDeadline ? "chart_bar" : "chart_line";

    const specs = [
      { id: "n1", type: "dataset" },
      { id: "n2", type: "stats_overview", params: { metric } },
      { id: "n3", type: statsChart },
    ];
    const pairs = [
      ["n1", "n2"],
      ["n2", "n3"],
    ];

    const parts = ["全班趨勢與截止分析"];
    if (wantsFeedback) {
      specs.push({ id: "n4", type: "feedback" });
      specs.push({ id: "n5", type: "chart_bar" });
      pairs.push(["n1", "n4"], ["n4", "n5"]);
      parts.push("評測回饋比較");
    }
    if (wantsForest) {
      const fId = `n${specs.length + 1}`;
      const cId = `n${specs.length + 2}`;
      specs.push({ id: fId, type: "forest" });
      specs.push({ id: cId, type: "chart_bar" });
      pairs.push(["n1", fId], [fId, cId]);
      parts.push("隨機森林預測");
    }

    const { nodes, edges } = buildWorkflow(specs, pairs);
    const metricLabel =
      metric === "deadline" ? "截止時間距通過率" : metric === "years" ? "歷年通過率趨勢" : "每週活躍人數趨勢";
    return {
      mode: "local",
      reply: `已建立「${parts.join(" + ")}」流程（焦點：${metricLabel}），並搭配${statsChart === "chart_line" ? "折線趨勢圖" : "長條圖"}呈現。`,
      nodes,
      edges,
      summary: `${parts.join(" + ")} (${metricLabel})`,
    };
  }

  // 8. Feedback workflow
  if (/回饋|viewgradinglog|feedback/i.test(lower)) {
    const { nodes, edges } = buildWorkflow(
      [
        { id: "n1", type: "dataset" },
        { id: "n2", type: "feedback" },
        { id: "n3", type: "chart_bar" },
        { id: "n4", type: "table_view", params: { maxRows: 12 } },
      ],
      [
        ["n1", "n2"],
        ["n2", "n3"],
        ["n2", "n4"],
      ],
    );
    return {
      mode: "local",
      reply: "已建立評測回饋比較流程：課程資料集 → 評測回饋比較 → 長條圖 + 資料檢視表。",
      nodes,
      edges,
      summary: "評測回饋比較",
    };
  }

  // 9. Unknown prompt
  return {
    mode: "local",
    reply:
      "目前無法判斷這個指令，畫布維持不變。你可以試試：\n" +
      "• 「做 4 群 K-Means 分群」或「改成 5 群」\n" +
      "• 「找出至少 20 人作答、首次通過率最低的 5 題」\n" +
      "• 「查看首錯的錯誤轉移熱力圖與桑基圖」\n" +
      "• 「看每週活躍趨勢與隨機森林預測」\n" +
      "• 「比較 viewGradingLog 評測回饋」\n" +
      "• 「新增一個表格」或「清空畫布」",
    nodes: safeNodes,
    edges: safeEdges,
    summary: "未匹配指令（畫布未變更）",
  };
}
