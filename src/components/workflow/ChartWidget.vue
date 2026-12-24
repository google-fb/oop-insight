<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import {
  BarChart,
  LineChart,
  ScatterChart,
  HeatmapChart,
  SankeyChart,
  BoxplotChart,
} from "echarts/charts";
import {
  TitleComponent,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  VisualMapComponent,
} from "echarts/components";

echarts.use([
  CanvasRenderer,
  BarChart,
  LineChart,
  ScatterChart,
  HeatmapChart,
  SankeyChart,
  BoxplotChart,
  TitleComponent,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  VisualMapComponent,
]);

const PALETTE = ["#14635c", "#dc8a44", "#24648c", "#419387", "#8b5e83"];

const props = defineProps({
  result: {
    type: Object,
    default: null,
  },
  height: {
    type: Number,
    default: 220,
  },
  compact: {
    type: Boolean,
    default: false,
  },
});

const chartContainer = ref(null);
let chartInstance = null;
let resizeObserver = null;

const isEmpty = computed(() => !props.result || props.result.status === "empty");
const isError = computed(() => props.result?.status === "error");

const isTable = computed(() => {
  if (isEmpty.value || isError.value) return false;
  if (props.result?.chart?.kind === "table") return true;
  if (!props.result?.chart && Array.isArray(props.result?.columns) && Array.isArray(props.result?.rows)) {
    return true;
  }
  return false;
});

const chartKind = computed(() => {
  if (isEmpty.value || isError.value || isTable.value) return null;
  const kind = props.result?.chart?.kind;
  return ["bar", "line", "scatter", "heatmap", "sankey", "box"].includes(kind) ? kind : null;
});

const tableColumns = computed(() => {
  const raw = props.result?.chart?.columns ?? props.result?.columns;
  if (!Array.isArray(raw)) return [];
  return raw.map((col, idx) => {
    if (col && typeof col === "object") {
      return {
        key: col.key ?? col.field ?? String(idx),
        label: col.label ?? col.title ?? col.name ?? String(col.key ?? col.field ?? idx),
      };
    }
    return { key: String(idx), label: String(col ?? "") };
  });
});

const tableRows = computed(() => {
  const raw = props.result?.chart?.rows ?? props.result?.rows;
  if (!Array.isArray(raw)) return [];
  const cols = tableColumns.value;
  return raw.map((row) => {
    if (Array.isArray(row)) {
      return cols.map((_, idx) => formatCell(row[idx]));
    }
    if (row && typeof row === "object") {
      return cols.map((col, idx) => formatCell(row[col.key] ?? row[col.label] ?? row[idx]));
    }
    return cols.map((_, idx) => (idx === 0 ? formatCell(row) : ""));
  });
});

function formatCell(val) {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") {
    return Number.isFinite(val) ? (Number.isInteger(val) ? val : Number(val.toFixed(2))) : "—";
  }
  return String(val);
}

function toFiniteNumber(val, fallback = 0) {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeSeriesList(chart, defaultType) {
  if (Array.isArray(chart.series) && chart.series.length > 0) {
    return chart.series
      .filter((s) => s !== null && s !== undefined)
      .map((s, idx) => {
        if (typeof s === "object" && !Array.isArray(s)) {
          const data = Array.isArray(s.data) ? s.data : Array.isArray(s.values) ? s.values : [];
          return {
            name: s.name ? String(s.name) : `數列 ${idx + 1}`,
            type: defaultType,
            data,
            color: s.color || PALETTE[idx % PALETTE.length],
          };
        }
        return {
          name: chart.seriesName || `數列 ${idx + 1}`,
          type: defaultType,
          data: Array.isArray(s) ? s : [],
          color: PALETTE[idx % PALETTE.length],
        };
      });
  }
  const flatData = Array.isArray(chart.data)
    ? chart.data
    : Array.isArray(chart.values)
      ? chart.values
      : [];
  return [
    {
      name: chart.seriesName || chart.yLabel || "數值",
      type: defaultType,
      data: flatData,
      color: PALETTE[0],
    },
  ];
}

function buildOption(chart) {
  if (!chart || typeof chart !== "object") return null;
  const kind = chart.kind;
  const compact = props.compact;
  const titleText = compact ? "" : chart.title || "";
  const titleOpt = titleText
    ? {
        text: titleText,
        left: 8,
        top: 2,
        textStyle: {
          color: "#103f3b",
          fontSize: 13,
          fontWeight: 700,
        },
      }
    : undefined;

  const baseTextStyle = {
    fontFamily: "system-ui, -apple-system, sans-serif",
    color: "#163a37",
  };

  if (kind === "bar") {
    const categories = Array.isArray(chart.categories)
      ? chart.categories.map(String)
      : Array.isArray(chart.labels)
        ? chart.labels.map(String)
        : Array.isArray(chart.x)
          ? chart.x.map(String)
          : [];
    const seriesList = normalizeSeriesList(chart, "bar");
    const hasLegend = !compact && seriesList.length > 1;
    const horizontal = Boolean(chart.horizontal);

    const catAxis = {
      type: "category",
      data: categories,
      axisLine: { lineStyle: { color: "#c8d5ce" } },
      axisTick: { show: false },
      axisLabel: {
        color: "#536864",
        fontSize: compact ? 10 : 11,
        hideOverlap: true,
        width: horizontal ? (compact ? 58 : 88) : compact ? 44 : 76,
        overflow: "truncate",
      },
    };
    const valAxis = {
      type: "value",
      splitLine: { lineStyle: { color: "#edf4f0" } },
      axisLabel: { color: "#536864", fontSize: compact ? 10 : 11 },
      name: compact ? "" : chart.yLabel || chart.unit || "",
      nameLocation: horizontal ? "middle" : "end",
      nameGap: horizontal ? 24 : 10,
      nameTextStyle: { color: "#536864", fontSize: 11 },
    };

    const topExtra = !compact && valAxis.name && !horizontal ? 18 : 0;
    return {
      color: PALETTE,
      textStyle: baseTextStyle,
      title: titleOpt,
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: "rgba(255,255,255,0.96)",
        borderColor: "#c8d5ce",
        textStyle: { color: "#103f3b", fontSize: 12 },
      },
      legend: hasLegend
        ? {
            type: "scroll",
            top: titleText ? 22 : 2,
            left: 8,
            right: 8,
            itemWidth: 10,
            itemHeight: 10,
            textStyle: { color: "#536864", fontSize: 11 },
          }
        : undefined,
      grid: {
        left: compact ? 6 : 12,
        right: compact ? 10 : 18,
        top:
          (titleText ? (hasLegend ? 48 : 30) : hasLegend ? 28 : compact ? 10 : 16) +
          topExtra,
        bottom: compact ? 8 : horizontal && valAxis.name ? 32 : 12,
        containLabel: true,
      },
      xAxis: horizontal ? valAxis : catAxis,
      yAxis: horizontal ? catAxis : valAxis,
      series: seriesList.map((s) => ({
        name: s.name,
        type: "bar",
        barMaxWidth: compact ? 18 : 28,
        itemStyle: {
          color: s.color,
          borderRadius: horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0],
        },
        data: (Array.isArray(s.data) ? s.data : []).map((d) =>
          d && typeof d === "object" && !Array.isArray(d) ? d : toFiniteNumber(d)
        ),
      })),
    };
  }

  if (kind === "line") {
    const categories = Array.isArray(chart.categories)
      ? chart.categories.map(String)
      : Array.isArray(chart.labels)
        ? chart.labels.map(String)
        : Array.isArray(chart.x)
          ? chart.x.map(String)
          : [];
    const seriesList = normalizeSeriesList(chart, "line");
    const hasLegend = !compact && seriesList.length > 1;

    return {
      color: PALETTE,
      textStyle: baseTextStyle,
      title: titleOpt,
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(255,255,255,0.96)",
        borderColor: "#c8d5ce",
        textStyle: { color: "#103f3b", fontSize: 12 },
      },
      legend: hasLegend
        ? {
            type: "scroll",
            top: titleText ? 22 : 2,
            left: 8,
            right: 8,
            itemWidth: 12,
            itemHeight: 8,
            textStyle: { color: "#536864", fontSize: 11 },
          }
        : undefined,
      grid: {
        left: compact ? 8 : 14,
        right: compact ? 12 : 20,
        top:
          (titleText ? (hasLegend ? 48 : 30) : hasLegend ? 28 : compact ? 10 : 16) +
          (!compact && (chart.yLabel || chart.unit) ? 18 : 0),
        bottom: compact ? 8 : 12,
        containLabel: true,
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: categories,
        axisLine: { lineStyle: { color: "#c8d5ce" } },
        axisLabel: { color: "#536864", fontSize: compact ? 10 : 11, hideOverlap: true },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#edf4f0" } },
        axisLabel: { color: "#536864", fontSize: compact ? 10 : 11 },
        name: compact ? "" : chart.yLabel || chart.unit || "",
        nameGap: 10,
        nameTextStyle: { color: "#536864", fontSize: 11 },
      },
      series: seriesList.map((s) => ({
        name: s.name,
        type: "line",
        smooth: true,
        symbolSize: compact ? 4 : 6,
        lineStyle: { width: 2.2, color: s.color },
        itemStyle: { color: s.color },
        areaStyle:
          seriesList.length === 1
            ? {
                color: "rgba(65, 147, 135, 0.14)",
              }
            : undefined,
        data: (Array.isArray(s.data) ? s.data : []).map((d) => toFiniteNumber(d)),
      })),
    };
  }

  if (kind === "scatter") {
    const rawSeries =
      Array.isArray(chart.series) && chart.series.length > 0
        ? chart.series
        : Array.isArray(chart.groups) && chart.groups.length > 0
          ? chart.groups
          : [{ name: chart.seriesName || "資料點", data: chart.points || chart.data || [] }];

    const normalized = rawSeries
      .filter((s) => s && typeof s === "object")
      .map((s, idx) => {
        const pts = Array.isArray(s.data) ? s.data : Array.isArray(s.points) ? s.points : [];
        const safePts = pts
          .map((p) => {
            if (Array.isArray(p) && p.length >= 2) {
              const x = Number(p[0]);
              const y = Number(p[1]);
              if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
              return p.length >= 3 ? [x, y, String(p[2] ?? "")] : [x, y];
            }
            if (p && typeof p === "object") {
              const x = Number(p.x);
              const y = Number(p.y);
              if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
              const label = p.label ?? p.name ?? "";
              return label ? [x, y, String(label)] : [x, y];
            }
            return null;
          })
          .filter(Boolean);
        return {
          name: s.name ? String(s.name) : `群組 ${idx + 1}`,
          type: "scatter",
          symbolSize: compact ? 6 : 8,
          itemStyle: {
            color: s.color || PALETTE[idx % PALETTE.length],
            opacity: 0.85,
          },
          data: safePts,
        };
      });

    const hasLegend = !compact && normalized.length > 1;
    const xName = chart.xLabel || chart.xName || "";
    const yName = chart.yLabel || chart.yName || "";

    return {
      color: PALETTE,
      textStyle: baseTextStyle,
      title: titleOpt,
      tooltip: {
        trigger: "item",
        backgroundColor: "rgba(255,255,255,0.96)",
        borderColor: "#c8d5ce",
        textStyle: { color: "#103f3b", fontSize: 12 },
        formatter(params) {
          const val = Array.isArray(params.value) ? params.value : [];
          const label = val[2] ? `<b>${escapeHtml(val[2])}</b><br/>` : "";
          const xText = xName ? `${escapeHtml(xName)}: ` : "X: ";
          const yText = yName ? `${escapeHtml(yName)}: ` : "Y: ";
          return `${label}${escapeHtml(params.seriesName)}<br/>${xText}${formatCell(val[0])}<br/>${yText}${formatCell(val[1])}`;
        },
      },
      legend: hasLegend
        ? {
            type: "scroll",
            top: titleText ? 22 : 2,
            left: 8,
            right: 8,
            itemWidth: 10,
            itemHeight: 10,
            textStyle: { color: "#536864", fontSize: 11 },
          }
        : undefined,
      grid: {
        left: compact ? 8 : 14,
        right: compact ? 14 : 20,
        top:
          (titleText ? (hasLegend ? 48 : 30) : hasLegend ? 28 : compact ? 10 : 16) +
          (!compact && yName ? 18 : 0),
        bottom: compact ? 8 : xName ? 28 : 12,
        containLabel: true,
      },
      xAxis: {
        type: "value",
        name: compact ? "" : xName,
        nameLocation: "middle",
        nameGap: 24,
        nameTextStyle: { color: "#536864", fontSize: 11 },
        splitLine: { lineStyle: { color: "#edf4f0" } },
        axisLabel: { color: "#536864", fontSize: compact ? 10 : 11 },
      },
      yAxis: {
        type: "value",
        name: compact ? "" : yName,
        nameGap: 10,
        nameTextStyle: { color: "#536864", fontSize: 11 },
        splitLine: { lineStyle: { color: "#edf4f0" } },
        axisLabel: { color: "#536864", fontSize: compact ? 10 : 11 },
      },
      series: normalized,
    };
  }

  if (kind === "heatmap") {
    const xLabels = Array.isArray(chart.xLabels)
      ? chart.xLabels.map(String)
      : Array.isArray(chart.x)
        ? chart.x.map(String)
        : Array.isArray(chart.columns)
          ? chart.columns.map(String)
          : [];
    const yLabels = Array.isArray(chart.yLabels)
      ? chart.yLabels.map(String)
      : Array.isArray(chart.y)
        ? chart.y.map(String)
        : Array.isArray(chart.rows)
          ? chart.rows.map(String)
          : [];

    let dataPoints = [];
    const rawData = Array.isArray(chart.data)
      ? chart.data
      : Array.isArray(chart.values)
        ? chart.values
        : [];

    if (rawData.length > 0 && Array.isArray(rawData[0]) && rawData[0].length === 3) {
      dataPoints = rawData
        .filter((d) => Array.isArray(d) && d.length >= 3)
        .map((d) => [toFiniteNumber(d[0]), toFiniteNumber(d[1]), toFiniteNumber(d[2])]);
    } else if (rawData.length > 0 && Array.isArray(rawData[0])) {
      rawData.forEach((row, yi) => {
        if (!Array.isArray(row)) return;
        row.forEach((val, xi) => {
          dataPoints.push([xi, yi, toFiniteNumber(val)]);
        });
      });
    }

    const values = dataPoints.map((d) => d[2]);
    const minVal = values.length ? Math.min(...values) : 0;
    const maxVal = values.length ? Math.max(...values) : 1;

    return {
      textStyle: baseTextStyle,
      title: titleOpt,
      tooltip: {
        position: "top",
        backgroundColor: "rgba(255,255,255,0.96)",
        borderColor: "#c8d5ce",
        textStyle: { color: "#103f3b", fontSize: 12 },
        formatter(params) {
          const [xi, yi, val] = Array.isArray(params.value) ? params.value : [0, 0, 0];
          const xText = xLabels[xi] ?? xi;
          const yText = yLabels[yi] ?? yi;
          return `${escapeHtml(yText)} → ${escapeHtml(xText)}<br/><b>${formatCell(val)}</b>`;
        },
      },
      grid: {
        left: compact ? 6 : 12,
        right: compact ? 8 : 66,
        top: titleText ? 34 : compact ? 8 : 16,
        bottom: compact ? 6 : 12,
        containLabel: true,
      },
      xAxis: {
        type: "category",
        data: xLabels,
        splitArea: { show: true },
        axisLabel: {
          color: "#536864",
          fontSize: compact ? 9 : 11,
          interval: 0,
          rotate: xLabels.length > 4 ? 22 : 0,
          overflow: "truncate",
          width: compact ? 44 : 76,
        },
      },
      yAxis: {
        type: "category",
        data: yLabels,
        splitArea: { show: true },
        axisLabel: {
          color: "#536864",
          fontSize: compact ? 9 : 11,
          overflow: "truncate",
          width: compact ? 54 : 84,
        },
      },
      visualMap: {
        show: !compact,
        min: minVal,
        max: maxVal === minVal ? minVal + 1 : maxVal,
        calculable: false,
        orient: "vertical",
        right: 8,
        top: "middle",
        itemWidth: 12,
        itemHeight: 130,
        textStyle: { color: "#536864", fontSize: 10 },
        inRange: {
          color: ["#edf4f0", "#a6cfc5", "#419387", "#14635c", "#dc8a44"],
        },
      },
      series: [
        {
          name: chart.seriesName || "強度",
          type: "heatmap",
          data: dataPoints,
          label: {
            show: !compact && dataPoints.length <= 36,
            fontSize: 10,
            color: "#103f3b",
            formatter(params) {
              const v = params.value?.[2];
              return Number.isFinite(v) ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : "";
            },
          },
          emphasis: {
            itemStyle: {
              shadowBlur: 6,
              shadowColor: "rgba(16, 63, 59, 0.28)",
            },
          },
        },
      ],
    };
  }

  if (kind === "sankey") {
    const rawNodes = Array.isArray(chart.nodes) ? chart.nodes : [];
    const rawLinks = Array.isArray(chart.links) ? chart.links : [];
    const nodeNames = new Set();

    const nodes = [];
    rawNodes.forEach((n, idx) => {
      const name = typeof n === "string" ? n : n?.name;
      if (!name || nodeNames.has(String(name))) return;
      const safeName = String(name);
      nodeNames.add(safeName);
      nodes.push({
        name: safeName,
        itemStyle: {
          color: (typeof n === "object" && n?.color) || PALETTE[idx % PALETTE.length],
        },
      });
    });

    const links = [];
    rawLinks.forEach((l) => {
      if (!l || typeof l !== "object") return;
      const source = l.source ? String(l.source) : "";
      const target = l.target ? String(l.target) : "";
      const value = Number(l.value);
      if (!source || !target || source === target || !Number.isFinite(value) || value <= 0) return;
      if (!nodeNames.has(source)) {
        nodeNames.add(source);
        nodes.push({ name: source, itemStyle: { color: PALETTE[nodes.length % PALETTE.length] } });
      }
      if (!nodeNames.has(target)) {
        nodeNames.add(target);
        nodes.push({ name: target, itemStyle: { color: PALETTE[nodes.length % PALETTE.length] } });
      }
      links.push({ source, target, value });
    });

    return {
      color: PALETTE,
      textStyle: baseTextStyle,
      title: titleOpt,
      tooltip: {
        trigger: "item",
        triggerOn: "mousemove",
        backgroundColor: "rgba(255,255,255,0.96)",
        borderColor: "#c8d5ce",
        textStyle: { color: "#103f3b", fontSize: 12 },
      },
      series: [
        {
          type: "sankey",
          left: compact ? 8 : 16,
          right: compact ? 70 : 108,
          top: titleText ? 36 : compact ? 10 : 16,
          bottom: compact ? 10 : 16,
          emphasis: { focus: "adjacency" },
          nodeGap: compact ? 8 : 12,
          lineStyle: { color: "gradient", curveness: 0.45, opacity: 0.45 },
          label: {
            color: "#103f3b",
            fontSize: compact ? 10 : 11,
            width: compact ? 60 : 96,
            overflow: "truncate",
          },
          data: nodes,
          links,
        },
      ],
    };
  }

  if (kind === "box") {
    const categories = Array.isArray(chart.categories)
      ? chart.categories.map(String)
      : Array.isArray(chart.labels)
        ? chart.labels.map(String)
        : Array.isArray(chart.x)
          ? chart.x.map(String)
          : [];

    const rawBoxData = Array.isArray(chart.data)
      ? chart.data
      : Array.isArray(chart.values)
        ? chart.values
        : [];

    const boxData = rawBoxData
      .filter((row) => Array.isArray(row) && row.length >= 5)
      .map((row) => row.slice(0, 5).map((v) => toFiniteNumber(v)));

    return {
      color: PALETTE,
      textStyle: baseTextStyle,
      title: titleOpt,
      tooltip: {
        trigger: "item",
        axisPointer: { type: "shadow" },
        backgroundColor: "rgba(255,255,255,0.96)",
        borderColor: "#c8d5ce",
        textStyle: { color: "#103f3b", fontSize: 12 },
        formatter(params) {
          const v = Array.isArray(params.value) ? params.value : [];
          // ECharts prepends category index in params.value for boxplot
          const offset = v.length >= 6 ? 1 : 0;
          return [
            `<b>${escapeHtml(params.name)}</b>`,
            `最大值: ${formatCell(v[offset + 4])}`,
            `Q3: ${formatCell(v[offset + 3])}`,
            `中位數: ${formatCell(v[offset + 2])}`,
            `Q1: ${formatCell(v[offset + 1])}`,
            `最小值: ${formatCell(v[offset])}`,
          ].join("<br/>");
        },
      },
      grid: {
        left: compact ? 8 : 14,
        right: compact ? 12 : 18,
        top:
          (titleText ? 32 : compact ? 10 : 16) +
          (!compact && chart.yLabel ? 18 : 0),
        bottom: compact ? 8 : 12,
        containLabel: true,
      },
      xAxis: {
        type: "category",
        data: categories,
        boundaryGap: true,
        axisLine: { lineStyle: { color: "#c8d5ce" } },
        axisLabel: {
          color: "#536864",
          fontSize: compact ? 10 : 11,
          hideOverlap: true,
          width: compact ? 48 : 80,
          overflow: "truncate",
        },
      },
      yAxis: {
        type: "value",
        name: compact ? "" : chart.yLabel || "",
        nameGap: 10,
        nameTextStyle: { color: "#536864", fontSize: 11 },
        splitLine: { lineStyle: { color: "#edf4f0" } },
        axisLabel: { color: "#536864", fontSize: compact ? 10 : 11 },
      },
      series: [
        {
          name: chart.seriesName || "分布",
          type: "boxplot",
          itemStyle: {
            color: "#a6cfc5",
            borderColor: "#14635c",
            borderWidth: 1.5,
          },
          data: boxData,
        },
      ],
    };
  }

  return null;
}

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function disposeChart() {
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  if (chartInstance) {
    chartInstance.dispose();
    chartInstance = null;
  }
}

async function renderChart() {
  if (!chartKind.value) {
    disposeChart();
    return;
  }
  await nextTick();
  const el = chartContainer.value;
  if (!el) return;

  if (!chartInstance) {
    chartInstance = echarts.init(el);
  }
  if (!resizeObserver && typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => {
      if (chartInstance) {
        chartInstance.resize();
      }
    });
    resizeObserver.observe(el);
  }

  try {
    const option = buildOption(props.result.chart);
    if (option) {
      chartInstance.setOption(option, true);
      chartInstance.resize();
    } else {
      chartInstance.clear();
    }
  } catch (err) {
    console.warn("ChartWidget render error:", err);
    chartInstance.clear();
  }
}

watch(
  () => [props.result, props.height, props.compact],
  () => {
    renderChart();
  },
  { deep: true }
);

onMounted(() => {
  renderChart();
});

onBeforeUnmount(() => {
  disposeChart();
});
</script>

<template>
  <div
    class="chart-widget-root"
    :class="{ 'chart-widget-compact': compact }"
    :style="{ minHeight: `${height}px` }"
  >
    <div v-if="isEmpty" class="chart-widget-state chart-widget-empty">
      <span class="chart-widget-dot" aria-hidden="true"></span>
      <p>{{ result?.message || "請連接上游演算法節點" }}</p>
    </div>

    <div v-else-if="isError" class="chart-widget-state chart-widget-error" role="alert">
      <strong>無法繪製圖表</strong>
      <p>{{ result?.message || "節點執行發生錯誤，請檢查上游連線或參數設定。" }}</p>
    </div>

    <div
      v-else-if="isTable"
      class="chart-widget-table-wrap"
      :style="{ maxHeight: `${height}px` }"
    >
      <table class="chart-widget-table">
        <thead>
          <tr>
            <th v-for="col in tableColumns" :key="col.key">{{ col.label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!tableRows.length">
            <td :colspan="Math.max(1, tableColumns.length)" class="chart-widget-empty-cell">
              目前沒有可顯示的資料列
            </td>
          </tr>
          <tr v-for="(row, rIdx) in tableRows" :key="rIdx">
            <td v-for="(cell, cIdx) in row" :key="cIdx">{{ cell }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-else-if="chartKind"
      ref="chartContainer"
      class="chart-widget-canvas"
      :style="{ height: `${height}px` }"
    ></div>

    <div v-else class="chart-widget-state chart-widget-empty">
      <p>{{ result?.message || "尚無可顯示的圖表輸出" }}</p>
    </div>
  </div>
</template>

<style scoped>
.chart-widget-root {
  width: 100%;
  background: #ffffff;
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.chart-widget-canvas {
  width: 100%;
  min-width: 120px;
}

.chart-widget-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 18px 14px;
  text-align: center;
  border-radius: 10px;
  flex: 1;
}

.chart-widget-state p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
}

.chart-widget-empty {
  background: #f5f5ef;
  border: 1px dashed #c8d5ce;
  color: #536864;
}

.chart-widget-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #a6cfc5;
  box-shadow: 0 0 0 4px rgba(166, 207, 197, 0.35);
}

.chart-widget-error {
  background: #fdf4ed;
  border: 1px solid #e7b589;
  color: #8f4714;
}

.chart-widget-error strong {
  font-size: 13px;
  color: #b45309;
}

.chart-widget-error p {
  color: #7c3f16;
}

.chart-widget-table-wrap {
  width: 100%;
  overflow: auto;
  border: 1px solid #e2e6df;
  border-radius: 8px;
}

.chart-widget-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  white-space: nowrap;
  text-align: left;
  color: #163a37;
}

.chart-widget-table th {
  position: sticky;
  top: 0;
  background: #edf4f0;
  color: #103f3b;
  font-weight: 700;
  padding: 7px 10px;
  border-bottom: 1px solid #c8d5ce;
  z-index: 1;
}

.chart-widget-table td {
  padding: 6px 10px;
  border-bottom: 1px solid #eef2ef;
}

.chart-widget-table tbody tr:hover {
  background: #f7f8ef;
}

.chart-widget-empty-cell {
  text-align: center;
  color: #536864;
  padding: 16px !important;
}

.chart-widget-compact .chart-widget-table {
  font-size: 11px;
}

.chart-widget-compact .chart-widget-table th,
.chart-widget-compact .chart-widget-table td {
  padding: 5px 8px;
}
</style>
