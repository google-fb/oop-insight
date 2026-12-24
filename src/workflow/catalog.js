export const NODE_CATEGORIES = [
  { id: "data", label: "資料來源與篩選", color: "#2c6f68" },
  { id: "algo", label: "演算法與統計", color: "#c97a33" },
  { id: "viz", label: "視覺化圖表", color: "#24648c" },
];

export const NODE_CATALOG = {
  dataset: {
    type: "dataset",
    category: "data",
    label: "課程資料集",
    shortLabel: "Dataset",
    color: "#2c6f68",
    inputs: [],
    outputs: ["dataset"],
    defaultParams: {},
    paramSchema: [],
    description: "載入目前學年（合成示範或本機上傳）的學習紀錄與彙總。",
  },
  filter_tasks: {
    type: "filter_tasks",
    category: "data",
    label: "題目篩選",
    shortLabel: "Filter Tasks",
    color: "#2c6f68",
    inputs: ["dataset", "tasks"],
    outputs: ["tasks"],
    defaultParams: { minStudents: 10, keyword: "", limit: 12 },
    paramSchema: [
      { key: "minStudents", label: "最低作答人數", type: "number", min: 1, max: 200 },
      { key: "keyword", label: "題名關鍵字", type: "text", placeholder: "例如 Hello World" },
      { key: "limit", label: "最多顯示題數", type: "number", min: 3, max: 50 },
    ],
    description: "依作答人數、題名關鍵字與題數上限篩選題目。",
  },
  stats_overview: {
    type: "stats_overview",
    category: "algo",
    label: "全班趨勢與截止分析",
    shortLabel: "Overview Stats",
    color: "#c97a33",
    inputs: ["dataset"],
    outputs: ["trend", "deadline"],
    defaultParams: { metric: "weeks" },
    paramSchema: [
      {
        key: "metric",
        label: "輸出重點",
        type: "select",
        options: [
          { value: "weeks", label: "每週活躍人數趨勢" },
          { value: "deadline", label: "截止時間距通過率" },
          { value: "years", label: "歷年通過率趨勢" },
        ],
      },
    ],
    description: "彙整 F01 每週活躍人數、歷年通過率與截止時間距離分桶。",
  },
  difficulty: {
    type: "difficulty",
    category: "algo",
    label: "題目難度分析",
    shortLabel: "Difficulty (F03)",
    color: "#c97a33",
    inputs: ["dataset", "tasks"],
    outputs: ["difficulty"],
    defaultParams: { groupBy: "topics", sortBy: "first_asc", limit: 10 },
    paramSchema: [
      {
        key: "groupBy",
        label: "彙總層級",
        type: "select",
        options: [
          { value: "topics", label: "依單題排行" },
          { value: "chapters", label: "依章節加權" },
        ],
      },
      {
        key: "sortBy",
        label: "排序方式",
        type: "select",
        options: [
          { value: "first_asc", label: "首次通過率由低到高" },
          { value: "first_desc", label: "首次通過率由高到低" },
          { value: "tries_desc", label: "中位嘗試數由高到低" },
        ],
      },
      { key: "limit", label: "顯示筆數", type: "number", min: 3, max: 30 },
    ],
    description: "依學生配題組加權計算首次通過率、最終通過率與嘗試中位數。",
  },
  transitions: {
    type: "transitions",
    category: "algo",
    label: "錯誤序列轉移",
    shortLabel: "Transitions (F04)",
    color: "#c97a33",
    inputs: ["dataset"],
    outputs: ["transitions"],
    defaultParams: { mode: "all" },
    paramSchema: [
      {
        key: "mode",
        label: "統計範圍",
        type: "select",
        options: [
          { value: "all", label: "全部失敗後轉移" },
          { value: "first", label: "僅首次即編譯錯誤" },
        ],
      },
    ],
    description: "計算同人同配題相鄰提交的一階錯誤狀態轉移矩陣。",
  },
  kmeans: {
    type: "kmeans",
    category: "algo",
    label: "K-Means++ 分群",
    shortLabel: "K-Means (F05)",
    color: "#c97a33",
    inputs: ["dataset"],
    outputs: ["clusters"],
    defaultParams: { k: 3, seed: 42 },
    paramSchema: [
      { key: "k", label: "分群數 K", type: "number", min: 2, max: 5 },
      { key: "seed", label: "隨機種子", type: "number", min: 1, max: 9999 },
    ],
    description: "對活躍天數、日均提交與每題嘗試進行 Z-score 標準化與 K-Means++ 分群。",
  },
  feedback: {
    type: "feedback",
    category: "algo",
    label: "評測回饋比較",
    shortLabel: "Feedback (F06)",
    color: "#c97a33",
    inputs: ["dataset"],
    outputs: ["feedback"],
    defaultParams: {},
    paramSchema: [],
    description: "比較失敗後有／無查看 viewGradingLog 回饋的重試通過率差異。",
  },
  forest: {
    type: "forest",
    category: "algo",
    label: "隨機森林預測",
    shortLabel: "Random Forest",
    color: "#c97a33",
    inputs: ["dataset"],
    outputs: ["forecast"],
    defaultParams: {},
    paramSchema: [],
    description: "檢視 F01 首 28 日活動特徵的隨機森林回歸預測摘要與誤差指標。",
  },
  chart_bar: {
    type: "chart_bar",
    category: "viz",
    label: "長條圖",
    shortLabel: "Bar Chart",
    color: "#24648c",
    inputs: ["*"],
    outputs: [],
    defaultParams: { title: "" },
    paramSchema: [
      { key: "title", label: "自訂標題", type: "text", placeholder: "留空自動產生" },
    ],
    description: "適合呈現題目難度排行、章節通過率、截止時間分桶與回饋比較。",
  },
  chart_line: {
    type: "chart_line",
    category: "viz",
    label: "折線趨勢圖",
    shortLabel: "Line Chart",
    color: "#24648c",
    inputs: ["*"],
    outputs: [],
    defaultParams: { title: "" },
    paramSchema: [
      { key: "title", label: "自訂標題", type: "text", placeholder: "留空自動產生" },
    ],
    description: "適合呈現每週活躍人數變化、歷年通過率趨勢或排序曲線。",
  },
  chart_scatter: {
    type: "chart_scatter",
    category: "viz",
    label: "散點分布圖",
    shortLabel: "Scatter Plot",
    color: "#24648c",
    inputs: ["*"],
    outputs: [],
    defaultParams: { xAxis: "days", yAxis: "avgSub", title: "" },
    paramSchema: [
      {
        key: "xAxis",
        label: "X 軸指標",
        type: "select",
        options: [
          { value: "days", label: "活躍天數" },
          { value: "n", label: "總提交量" },
          { value: "pairs", label: "作答題數" },
        ],
      },
      {
        key: "yAxis",
        label: "Y 軸指標",
        type: "select",
        options: [
          { value: "avgSub", label: "活躍日均提交" },
          { value: "tries", label: "每題平均嘗試" },
          { value: "passed", label: "通過率 (%)" },
        ],
      },
      { key: "title", label: "自訂標題", type: "text", placeholder: "留空自動產生" },
    ],
    description: "適合呈現 K-Means 分群的二維特徵投影與學生分布。",
  },
  chart_heatmap: {
    type: "chart_heatmap",
    category: "viz",
    label: "熱力矩陣圖",
    shortLabel: "Heatmap",
    color: "#24648c",
    inputs: ["*"],
    outputs: [],
    defaultParams: { title: "" },
    paramSchema: [
      { key: "title", label: "自訂標題", type: "text", placeholder: "留空自動產生" },
    ],
    description: "適合呈現錯誤序列狀態轉移矩陣或章節指標強度分布。",
  },
  chart_sankey: {
    type: "chart_sankey",
    category: "viz",
    label: "桑基流向圖",
    shortLabel: "Sankey Flow",
    color: "#24648c",
    inputs: ["*"],
    outputs: [],
    defaultParams: { title: "" },
    paramSchema: [
      { key: "title", label: "自訂標題", type: "text", placeholder: "留空自動產生" },
    ],
    description: "適合視覺化失敗狀態流向全通過或無後續提交的比例結構。",
  },
  chart_box: {
    type: "chart_box",
    category: "viz",
    label: "盒鬚分布圖",
    shortLabel: "Box Plot",
    color: "#24648c",
    inputs: ["*"],
    outputs: [],
    defaultParams: { title: "" },
    paramSchema: [
      { key: "title", label: "自訂標題", type: "text", placeholder: "留空自動產生" },
    ],
    description: "適合檢視各分群或各指標的最小值、四分位數與最大值分布。",
  },
  table_view: {
    type: "table_view",
    category: "viz",
    label: "資料檢視表",
    shortLabel: "Data Table",
    color: "#24648c",
    inputs: ["*"],
    outputs: [],
    defaultParams: { maxRows: 12 },
    paramSchema: [
      { key: "maxRows", label: "最多顯示列數", type: "number", min: 5, max: 50 },
    ],
    description: "以表格檢視任何上游演算法輸出的欄位與明細數值。",
  },
};

export const NODE_LIST = Object.values(NODE_CATALOG);

export const WORKFLOW_PRESETS = [
  {
    id: "clusters",
    name: "分群探索流程",
    description: "資料集 → K-Means++ → 散點圖 + 盒鬚圖",
    nodes: [
      { id: "n1", type: "dataset", x: 50, y: 180, params: {} },
      { id: "n2", type: "kmeans", x: 310, y: 180, params: { k: 3, seed: 42 } },
      { id: "n3", type: "chart_scatter", x: 590, y: 70, params: { xAxis: "days", yAxis: "avgSub", title: "" } },
      { id: "n4", type: "chart_box", x: 590, y: 310, params: { title: "" } },
    ],
    edges: [
      { id: "e1", from: "n1", to: "n2" },
      { id: "e2", from: "n2", to: "n3" },
      { id: "e3", from: "n2", to: "n4" },
    ],
  },
  {
    id: "difficulty",
    name: "題目難度排行",
    description: "資料集 → 題目篩選 → 題目難度 → 長條圖 + 表格",
    nodes: [
      { id: "n1", type: "dataset", x: 40, y: 180, params: {} },
      { id: "n2", type: "filter_tasks", x: 270, y: 180, params: { minStudents: 10, keyword: "", limit: 12 } },
      { id: "n3", type: "difficulty", x: 510, y: 180, params: { groupBy: "topics", sortBy: "first_asc", limit: 10 } },
      { id: "n4", type: "chart_bar", x: 760, y: 70, params: { title: "" } },
      { id: "n5", type: "table_view", x: 760, y: 310, params: { maxRows: 10 } },
    ],
    edges: [
      { id: "e1", from: "n1", to: "n2" },
      { id: "e2", from: "n2", to: "n3" },
      { id: "e3", from: "n3", to: "n4" },
      { id: "e4", from: "n3", to: "n5" },
    ],
  },
  {
    id: "transitions",
    name: "錯誤轉移診斷",
    description: "資料集 → 錯誤序列轉移 → 熱力圖 + 桑基圖",
    nodes: [
      { id: "n1", type: "dataset", x: 50, y: 180, params: {} },
      { id: "n2", type: "transitions", x: 310, y: 180, params: { mode: "all" } },
      { id: "n3", type: "chart_heatmap", x: 590, y: 70, params: { title: "" } },
      { id: "n4", type: "chart_sankey", x: 590, y: 310, params: { title: "" } },
    ],
    edges: [
      { id: "e1", from: "n1", to: "n2" },
      { id: "e2", from: "n2", to: "n3" },
      { id: "e3", from: "n2", to: "n4" },
    ],
  },
  {
    id: "overview",
    name: "全班趨勢總覽",
    description: "資料集 → 趨勢與截止分析 → 折線圖 + 回饋長條圖",
    nodes: [
      { id: "n1", type: "dataset", x: 50, y: 180, params: {} },
      { id: "n2", type: "stats_overview", x: 310, y: 90, params: { metric: "weeks" } },
      { id: "n3", type: "feedback", x: 310, y: 290, params: {} },
      { id: "n4", type: "chart_line", x: 590, y: 90, params: { title: "" } },
      { id: "n5", type: "chart_bar", x: 590, y: 290, params: { title: "" } },
    ],
    edges: [
      { id: "e1", from: "n1", to: "n2" },
      { id: "e2", from: "n1", to: "n3" },
      { id: "e3", from: "n2", to: "n4" },
      { id: "e4", from: "n3", to: "n5" },
    ],
  },
];

export function canConnect(fromType, toType) {
  const fromDef = NODE_CATALOG[fromType];
  const toDef = NODE_CATALOG[toType];
  if (!fromDef || !toDef) return false;
  if (!fromDef.outputs.length || !toDef.inputs.length) return false;
  if (toDef.inputs.includes("*")) return true;
  return fromDef.outputs.some((out) => toDef.inputs.includes(out));
}

export const PORT_LABELS = {
  dataset: "資料集",
  tasks: "題目",
  trend: "趨勢",
  deadline: "截止",
  difficulty: "難度",
  transitions: "轉移",
  clusters: "分群",
  feedback: "回饋",
  forecast: "預測",
  "*": "任意上游",
};

export function formatPorts(ports = []) {
  if (!ports || !ports.length) return "無";
  return ports.map((p) => PORT_LABELS[p] || p).join(" / ");
}
