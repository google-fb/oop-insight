<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from "vue";
import { api } from "../api/client";
import { offline } from "../local";
import {
  NODE_CATEGORIES,
  NODE_CATALOG,
  NODE_LIST,
  WORKFLOW_PRESETS,
  formatPorts,
} from "../workflow/catalog";
import { executeWorkflow } from "../workflow/executor";
import { autoLayout } from "../workflow/copilot";
import WorkflowCanvas from "../components/workflow/WorkflowCanvas.vue";
import CopilotPanel from "../components/workflow/CopilotPanel.vue";
import ChartWidget from "../components/workflow/ChartWidget.vue";
import NodeIcon from "../components/workflow/NodeIcon.vue";
import ProjectModal from "../components/workflow/ProjectModal.vue";
import {
  listProjects,
  saveProject,
  deleteProject,
  saveActiveCanvas,
  loadActiveCanvas,
} from "../idb";

const props = defineProps({
  report: { type: Object, required: true },
  year: { type: Number, required: true },
  trend: { type: Array, default: () => [] },
});

const emit = defineEmits(["open-classic"]);

const canvasRef = ref(null);
const paletteOpen = ref(true);
const leftTab = ref("palette"); // 'palette' | 'inspector'
const copilotCollapsed = ref(false);
const activePreset = ref("clusters");
const running = ref(false);
const paletteQuery = ref("");
const openGroups = ref({ data: true, algo: true, viz: true });
const projectModalOpen = ref(false);
const savedProjects = ref([]);
const activeProjectId = ref(null);
const saveFeedback = ref(false);
const activeProject = computed(
  () => savedProjects.value.find((p) => p.id === activeProjectId.value) || null,
);
let hydratedCanvas = false;
let persistTimer = null;

function toggleGroup(id) {
  openGroups.value = {
    ...openGroups.value,
    [id]: !openGroups.value[id],
  };
}

function isGroupOpen(id) {
  return paletteQuery.value.trim().length > 0 || !!openGroups.value[id];
}

const clone = (v) => JSON.parse(JSON.stringify(v));
const nodes = ref(clone(WORKFLOW_PRESETS[0].nodes));
const edges = ref(clone(WORKFLOW_PRESETS[0].edges));
const results = ref({});

const selectedNodeId = ref(null);
const selectedEdgeId = ref(null);
const expandedNodeId = ref(null);

const selectedNode = computed(() =>
  nodes.value.find((n) => n.id === selectedNodeId.value) || null,
);
const selectedDef = computed(() =>
  selectedNode.value ? NODE_CATALOG[selectedNode.value.type] : null,
);
const expandedNode = computed(() =>
  nodes.value.find((n) => n.id === expandedNodeId.value) || null,
);
const expandedResult = computed(() =>
  expandedNodeId.value ? results.value[expandedNodeId.value] : null,
);

const groupedPalette = computed(() => {
  const q = paletteQuery.value.trim().toLowerCase();
  return NODE_CATEGORIES.map((cat) => {
    const items = NODE_LIST.filter((n) => {
      if (n.category !== cat.id) return false;
      if (!q) return true;
      return (
        n.label.toLowerCase().includes(q) ||
        n.shortLabel.toLowerCase().includes(q) ||
        (n.description || "").toLowerCase().includes(q)
      );
    });
    return { ...cat, items };
  }).filter((cat) => !q || cat.items.length > 0);
});

let seq = 100;
function nextId(prefix = "n") {
  return `${prefix}${++seq}_${Date.now().toString(36).slice(-3)}`;
}

// Per-(year, offline) cache so dragging sliders or adding charts stays instant
const studentsCache = new Map();
const transitionsCache = new Map();

function cacheKey(extra = "") {
  return `${props.year}:${offline.value ? "local" : "demo"}${extra ? ":" + extra : ""}`;
}

async function fetchStudents() {
  const key = cacheKey();
  if (studentsCache.has(key)) return studentsCache.get(key);
  const all = [];
  let page = 1;
  while (page <= 10) {
    try {
      const res = await api(`students/${props.year}?page=${page}`);
      const rows = res?.rows || [];
      all.push(...rows);
      if (all.length >= (res?.total || 0) || !rows.length) break;
      page++;
    } catch {
      break;
    }
  }
  studentsCache.set(key, all);
  return all;
}

async function fetchTransitions(mode = "all") {
  const key = cacheKey(mode);
  if (transitionsCache.has(key)) return transitionsCache.get(key);
  try {
    const res = await api(`transitions/${props.year}?mode=${encodeURIComponent(mode)}`);
    transitionsCache.set(key, res);
    return res;
  } catch {
    return null;
  }
}

let runTimer = null;
let runToken = 0;

function scheduleRun(delay = 80) {
  clearTimeout(runTimer);
  runTimer = setTimeout(runWorkflow, delay);
}

async function runWorkflow() {
  const token = ++runToken;
  running.value = true;
  try {
    const { results: next } = await executeWorkflow(nodes.value, edges.value, {
      year: props.year,
      report: props.report,
      trend: props.trend,
      fetchStudents,
      fetchTransitions,
      offline: offline.value,
    });
    if (token === runToken) results.value = next;
  } finally {
    if (token === runToken) running.value = false;
  }
}

watch(
  [() => props.year, () => props.report, () => props.trend, offline],
  () => {
    studentsCache.clear();
    transitionsCache.clear();
    scheduleRun(10);
  },
  { immediate: true },
);

watch(
  edges,
  () => scheduleRun(40),
  { deep: true },
);

function loadPreset(presetId) {
  const preset = WORKFLOW_PRESETS.find((p) => p.id === presetId);
  if (!preset) return;
  activePreset.value = presetId;
  nodes.value = clone(preset.nodes);
  edges.value = clone(preset.edges);
  selectedNodeId.value = null;
  selectedEdgeId.value = null;
  scheduleRun(10);
  nextTick(() => canvasRef.value?.fitView());
}

function clearCanvas() {
  activePreset.value = "";
  nodes.value = [];
  edges.value = [];
  results.value = {};
  selectedNodeId.value = null;
  selectedEdgeId.value = null;
}

function onPaletteDragStart(e, type) {
  e.dataTransfer?.setData("application/x-oop-node", type);
  e.dataTransfer.effectAllowed = "copy";
}

function addNode({ type, x, y }) {
  const def = NODE_CATALOG[type];
  if (!def) return;
  const id = nextId("n");
  const posX = typeof x === "number" ? x : 120 + (nodes.value.length % 4) * 50;
  const posY = typeof y === "number" ? y : 120 + (nodes.value.length % 4) * 40;
  nodes.value = [
    ...nodes.value,
    { id, type, x: posX, y: posY, params: clone(def.defaultParams) },
  ];
  selectedNodeId.value = id;
  scheduleRun(20);
}

function deleteNode(id) {
  nodes.value = nodes.value.filter((n) => n.id !== id);
  edges.value = edges.value.filter((e) => e.from !== id && e.to !== id);
  if (selectedNodeId.value === id) selectedNodeId.value = null;
  if (expandedNodeId.value === id) expandedNodeId.value = null;
  scheduleRun(20);
}

function addEdge({ from, to }) {
  if (edges.value.some((e) => e.from === from && e.to === to)) return;
  edges.value = [...edges.value, { id: nextId("e"), from, to }];
  scheduleRun(20);
}

function deleteEdge(id) {
  edges.value = edges.value.filter((e) => e.id !== id);
  if (selectedEdgeId.value === id) selectedEdgeId.value = null;
  scheduleRun(20);
}

function updateParam(key, rawValue, schema) {
  if (!selectedNode.value) return;
  let value = rawValue;
  if (schema.type === "number") {
    const n = Number(rawValue);
    if (Number.isNaN(n)) return;
    value = Math.min(schema.max ?? n, Math.max(schema.min ?? n, n));
  }
  const id = selectedNode.value.id;
  nodes.value = nodes.value.map((n) =>
    n.id === id ? { ...n, params: { ...(n.params || {}), [key]: value } } : n,
  );
  scheduleRun(120);
}

function applyAutoLayout() {
  nodes.value = autoLayout(nodes.value, edges.value);
  nextTick(() => canvasRef.value?.fitView());
}

function onCopilotApply({ nodes: nextNodes, edges: nextEdges }) {
  activePreset.value = "";
  nodes.value = nextNodes;
  edges.value = nextEdges;
  selectedNodeId.value = null;
  selectedEdgeId.value = null;
  scheduleRun(10);
  nextTick(() => canvasRef.value?.fitView());
}

function onKeyEsc(e) {
  if (e.key === "Escape" && expandedNodeId.value) expandedNodeId.value = null;
}

watch(selectedNodeId, (id) => {
  if (id) {
    paletteOpen.value = true;
    leftTab.value = "inspector";
  } else if (leftTab.value === "inspector") {
    leftTab.value = "palette";
  }
});

function flashSaved() {
  saveFeedback.value = true;
  setTimeout(() => {
    saveFeedback.value = false;
  }, 1400);
}

function schedulePersistCanvas() {
  if (!hydratedCanvas) return;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    saveActiveCanvas({
      nodes: clone(nodes.value),
      edges: clone(edges.value),
      activeProjectId: activeProjectId.value,
      activePreset: activePreset.value,
      year: props.year,
      updatedAt: Date.now(),
    });
  }, 350);
}

watch([nodes, edges, activeProjectId, activePreset], schedulePersistCanvas, {
  deep: true,
});

async function refreshProjects() {
  savedProjects.value = await listProjects();
}

async function handleSaveNewProject(name) {
  const project = {
    id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    year: props.year,
    nodes: clone(nodes.value),
    edges: clone(edges.value),
    updatedAt: Date.now(),
  };
  await saveProject(project);
  activeProjectId.value = project.id;
  activePreset.value = "";
  await refreshProjects();
  flashSaved();
  schedulePersistCanvas();
}

async function handleUpdateCurrentProject() {
  const cur = activeProject.value;
  if (!cur) {
    projectModalOpen.value = true;
    return;
  }
  const updated = {
    ...cur,
    year: props.year,
    nodes: clone(nodes.value),
    edges: clone(edges.value),
    updatedAt: Date.now(),
  };
  await saveProject(updated);
  await refreshProjects();
  flashSaved();
  schedulePersistCanvas();
}

function handleQuickSave() {
  if (activeProject.value) handleUpdateCurrentProject();
  else projectModalOpen.value = true;
}

function handleLoadProject(id) {
  const proj = savedProjects.value.find((p) => p.id === id);
  if (!proj) return;
  activeProjectId.value = proj.id;
  activePreset.value = "";
  nodes.value = clone(proj.nodes || []);
  edges.value = clone(proj.edges || []);
  selectedNodeId.value = null;
  selectedEdgeId.value = null;
  projectModalOpen.value = false;
  scheduleRun(10);
  schedulePersistCanvas();
  nextTick(() => canvasRef.value?.fitView());
}

async function handleRenameProject({ id, name }) {
  const proj = savedProjects.value.find((p) => p.id === id);
  if (!proj) return;
  await saveProject({ ...proj, name, updatedAt: Date.now() });
  await refreshProjects();
}

async function handleDeleteProject(id) {
  await deleteProject(id);
  if (activeProjectId.value === id) activeProjectId.value = null;
  await refreshProjects();
  schedulePersistCanvas();
}

onMounted(async () => {
  window.addEventListener("keydown", onKeyEsc);
  await refreshProjects();
  const snap = await loadActiveCanvas();
  if (snap && Array.isArray(snap.nodes) && Array.isArray(snap.edges)) {
    nodes.value = clone(snap.nodes);
    edges.value = clone(snap.edges);
    activePreset.value = snap.activePreset ?? "";
    if (
      snap.activeProjectId &&
      savedProjects.value.some((p) => p.id === snap.activeProjectId)
    ) {
      activeProjectId.value = snap.activeProjectId;
    }
    scheduleRun(10);
    nextTick(() => canvasRef.value?.fitView());
  }
  hydratedCanvas = true;
});

onBeforeUnmount(() => {
  clearTimeout(runTimer);
  clearTimeout(persistTimer);
  window.removeEventListener("keydown", onKeyEsc);
});
</script>

<template>
  <section class="studio-shell">
    <div class="studio-bar">
      <div class="studio-bar-left">
        <button
          type="button"
          class="studio-chip"
          :class="{ on: paletteOpen }"
          @click="paletteOpen = !paletteOpen"
        >
          {{ paletteOpen ? "收合節點庫" : "展開節點庫" }}
        </button>
        <div class="studio-presets">
          <button
            v-for="p in WORKFLOW_PRESETS"
            :key="p.id"
            type="button"
            class="studio-chip"
            :class="{ on: activePreset === p.id }"
            :title="p.description"
            @click="loadPreset(p.id)"
          >
            {{ p.name }}
          </button>
          <button
            type="button"
            class="studio-chip danger"
            @click="clearCanvas"
          >
            清空
          </button>
        </div>
      </div>
      <div class="studio-bar-right">
        <span v-if="activeProject" class="studio-active-proj" :title="activeProject.name">
          {{ activeProject.name }}
        </span>
        <span class="studio-meta">
          {{ running ? "計算中…" : `${nodes.length} 節點 · ${edges.length} 連線` }}
        </span>
        <button
          type="button"
          class="studio-chip"
          :class="{ on: saveFeedback }"
          :title="activeProject ? '更新目前專案至 IndexedDB' : '另存為新專案至 IndexedDB'"
          @click="handleQuickSave"
        >
          {{ saveFeedback ? "已儲存 ✓" : "儲存" }}
        </button>
        <button
          type="button"
          class="studio-chip"
          @click="projectModalOpen = true"
        >
          專案管理{{ savedProjects.length ? ` (${savedProjects.length})` : "" }}
        </button>
      </div>
    </div>

    <div class="studio-grid">
      <aside v-if="paletteOpen" class="studio-palette">
        <div class="left-tabs" role="tablist" aria-label="左側面板">
          <button
            type="button"
            role="tab"
            :aria-selected="leftTab === 'palette'"
            class="left-tab"
            :class="{ on: leftTab === 'palette' }"
            @click="leftTab = 'palette'"
          >
            節點庫
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="leftTab === 'inspector'"
            class="left-tab"
            :class="{ on: leftTab === 'inspector' }"
            @click="leftTab = 'inspector'"
          >
            屬性設定
            <span v-if="selectedNode" class="left-tab-dot"></span>
          </button>
        </div>

        <template v-if="leftTab === 'palette'">
          <div class="palette-search">
            <svg
              class="palette-search-icon"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              v-model="paletteQuery"
              type="search"
              placeholder="搜尋節點關鍵字…"
              aria-label="搜尋節點關鍵字"
            />
            <button
              v-if="paletteQuery"
              type="button"
              class="palette-search-clear"
              aria-label="清除搜尋"
              @click="paletteQuery = ''"
            >
              ×
            </button>
          </div>

          <div class="palette-scroll">
            <p v-if="!groupedPalette.length" class="palette-empty">
              找不到符合「{{ paletteQuery }}」的節點
            </p>
            <div v-for="group in groupedPalette" :key="group.id" class="palette-group">
              <button
                type="button"
                class="palette-acc-head"
                :aria-expanded="isGroupOpen(group.id)"
                @click="toggleGroup(group.id)"
              >
                <span class="palette-acc-left">
                  <span class="palette-dot" :style="{ background: group.color }"></span>
                  <span class="palette-acc-title">{{ group.label }}</span>
                  <span class="palette-count">{{ group.items.length }}</span>
                </span>
                <span class="palette-chev" :class="{ open: isGroupOpen(group.id) }">▸</span>
              </button>
              <div v-show="isGroupOpen(group.id)" class="palette-acc-body">
                <button
                  v-for="item in group.items"
                  :key="item.type"
                  type="button"
                  class="palette-item"
                  draggable="true"
                  :title="item.description + '（可拖曳至畫布或點擊新增）'"
                  @dragstart="onPaletteDragStart($event, item.type)"
                  @click="addNode({ type: item.type })"
                >
                  <span
                    class="palette-icon-box"
                    :style="{ background: item.color + '16', color: item.color }"
                  >
                    <NodeIcon :type="item.type" :size="15" :color="item.color" />
                  </span>
                  <div class="palette-item-text">
                    <b>{{ item.label }}</b>
                    <div class="palette-io">
                      <span class="io-tag io-in" :class="{ none: !item.inputs.length }">
                        {{ item.inputs.length ? "入 " + formatPorts(item.inputs) : "起點" }}
                      </span>
                      <span class="io-arrow">→</span>
                      <span class="io-tag io-out" :class="{ none: !item.outputs.length }">
                        {{ item.outputs.length ? "出 " + formatPorts(item.outputs) : "圖表" }}
                      </span>
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </template>

        <div v-else class="studio-inspector">
          <template v-if="selectedNode && selectedDef">
            <div class="inspector-head">
              <div class="inspector-title">
                <span
                  class="palette-icon-box"
                  :style="{
                    background: selectedDef.color + '16',
                    color: selectedDef.color,
                  }"
                >
                  <NodeIcon :type="selectedNode.type" :size="15" :color="selectedDef.color" />
                </span>
                <div>
                  <b>{{ selectedDef.label }}</b>
                  <small>{{ selectedDef.shortLabel }}</small>
                </div>
              </div>
              <button
                type="button"
                class="inspector-del"
                @click="deleteNode(selectedNode.id)"
              >
                刪除
              </button>
            </div>
            <p class="inspector-desc">{{ selectedDef.description }}</p>
            <div class="inspector-io">
              <div>
                <b>輸入 (IN)</b>
                <span>{{ selectedDef.inputs.length ? formatPorts(selectedDef.inputs) : "無（起點資料來源）" }}</span>
              </div>
              <div>
                <b>輸出 (OUT)</b>
                <span>{{ selectedDef.outputs.length ? formatPorts(selectedDef.outputs) : "無（終點視覺化）" }}</span>
              </div>
              <small>拖曳右側圓點到支援節點的左側<strong>綠色圓點</strong>即可連線；多條連入時會自動擴增新插槽。</small>
            </div>

            <div v-if="selectedDef.paramSchema?.length" class="inspector-form">
              <label v-for="field in selectedDef.paramSchema" :key="field.key">
                <span>{{ field.label }}</span>
                <select
                  v-if="field.type === 'select'"
                  :value="selectedNode.params?.[field.key] ?? selectedDef.defaultParams[field.key]"
                  @change="updateParam(field.key, $event.target.value, field)"
                >
                  <option
                    v-for="opt in field.options"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </option>
                </select>
                <input
                  v-else-if="field.type === 'number'"
                  type="number"
                  :min="field.min"
                  :max="field.max"
                  :value="selectedNode.params?.[field.key] ?? selectedDef.defaultParams[field.key]"
                  @change="updateParam(field.key, $event.target.value, field)"
                />
                <input
                  v-else
                  type="text"
                  :placeholder="field.placeholder || ''"
                  :value="selectedNode.params?.[field.key] ?? ''"
                  @input="updateParam(field.key, $event.target.value, field)"
                />
              </label>
            </div>
            <p v-else class="inspector-empty-params">
              此節點無需額外參數設定。
            </p>

            <button
              v-if="results[selectedNode.id]?.status === 'ok'"
              type="button"
              class="inspector-expand"
              @click="expandedNodeId = selectedNode.id"
            >
              放大檢視結果與表格 →
            </button>
          </template>
          <div v-else class="palette-empty">
            請先在畫布上點選任一節點，即可在此調整參數並檢視說明。
          </div>
        </div>
      </aside>

      <div class="studio-center">
        <WorkflowCanvas
          ref="canvasRef"
          v-model:nodes="nodes"
          v-model:edges="edges"
          :results="results"
          :selected-node-id="selectedNodeId"
          :selected-edge-id="selectedEdgeId"
          @select-node="selectedNodeId = $event"
          @select-edge="selectedEdgeId = $event"
          @add-node="addNode"
          @delete-node="deleteNode"
          @delete-edge="deleteEdge"
          @connect="addEdge"
          @expand-node="expandedNodeId = $event"
          @auto-layout="applyAutoLayout"
        />
      </div>

      <CopilotPanel
        :nodes="nodes"
        :edges="edges"
        :offline="offline"
        :collapsed="copilotCollapsed"
        @apply="onCopilotApply"
        @toggle-collapse="copilotCollapsed = !copilotCollapsed"
      />
    </div>

    <div
      v-if="expandedNode && expandedResult"
      class="modal-backdrop"
      @click.self="expandedNodeId = null"
    >
      <div class="modal-card studio-modal" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <span class="modal-code">{{ NODE_CATALOG[expandedNode.type]?.shortLabel }}</span>
            <h2>{{ expandedResult.title || NODE_CATALOG[expandedNode.type]?.label }}</h2>
          </div>
          <button
            type="button"
            class="modal-close"
            aria-label="關閉預覽視窗"
            @click="expandedNodeId = null"
          >
            ×
          </button>
        </div>
        <div class="modal-body">
          <p v-if="expandedResult.subtitle" class="modal-summary">
            {{ expandedResult.subtitle }}
          </p>
          <ChartWidget
            v-if="expandedResult.chart"
            :result="expandedResult"
            :height="380"
          />
          <div v-if="expandedResult.columns?.length && expandedResult.rows?.length" class="studio-modal-table">
            <h3>資料明細</h3>
            <div class="scroll">
              <table>
                <thead>
                  <tr>
                    <th v-for="col in expandedResult.columns" :key="col">{{ col }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, rIdx) in expandedResult.rows" :key="rIdx">
                    <td v-for="(cell, cIdx) in row" :key="cIdx">{{ cell }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" @click="expandedNodeId = null">關閉</button>
        </div>
      </div>
    </div>
    <ProjectModal
      v-if="projectModalOpen"
      :projects="savedProjects"
      :active-project-id="activeProjectId"
      :node-count="nodes.length"
      :edge-count="edges.length"
      :year="year"
      @close="projectModalOpen = false"
      @save-new="handleSaveNewProject"
      @update-current="handleUpdateCurrentProject"
      @load="handleLoadProject"
      @rename="handleRenameProject"
      @delete="handleDeleteProject"
    />
  </section>
</template>

<style scoped>
.studio-shell {
  padding: 8px;
  border-radius: 14px;
  margin-bottom: 8px;
  background: #fff;
  border: 1px solid #d9e4de;
}
.studio-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: nowrap;
  overflow-x: auto;
  padding-bottom: 7px;
  margin-bottom: 7px;
  border-bottom: 1px solid #e4ece7;
  scrollbar-width: thin;
}
.studio-bar-left,
.studio-bar-right,
.studio-presets {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: nowrap;
  flex-shrink: 0;
}
.studio-chip {
  padding: 4px 10px;
  border-radius: 7px;
  font-size: 12.5px;
  background: #edf4f0;
  color: #163a37;
  border: 1px solid #d1dfd8;
  white-space: nowrap;
}
.studio-chip:hover {
  background: #dce8e1;
  filter: none;
}
.studio-chip.on {
  background: #14635c;
  color: #fff;
  border-color: #14635c;
}
.studio-chip.danger {
  color: #a93226;
  background: #fdf2f0;
  border-color: #e8cbc7;
}
.studio-active-proj {
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 8px;
  border-radius: 999px;
  background: #d7efe6;
  color: #10574f;
  font-size: 11.5px;
  font-weight: 700;
}
.studio-meta {
  font-size: 12px;
  color: #56706d;
  padding: 0 6px;
  white-space: nowrap;
}
.studio-grid {
  display: flex;
  gap: 8px;
  height: clamp(420px, calc(100vh - 208px), 780px);
  min-height: 420px;
}
.studio-palette {
  width: 248px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
  min-height: 0;
  border: 1px solid #d9e4de;
  border-radius: 12px;
  background: #f8faf7;
  overflow: hidden;
}
.left-tabs {
  flex-shrink: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-bottom: 1px solid #d9e4de;
  background: #edf4f0;
}
.left-tab {
  position: relative;
  padding: 8px 6px;
  font-size: 12.5px;
  font-weight: 600;
  border-radius: 0;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: #536864;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}
.left-tab:hover {
  background: #e1ece6;
  filter: none;
}
.left-tab.on {
  background: #fff;
  color: #103f3b;
  border-bottom-color: #14635c;
}
.left-tab-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #dc8a44;
}
.palette-search {
  position: relative;
  display: flex;
  align-items: center;
  padding: 8px 8px 6px;
  border-bottom: 1px solid #e1eae4;
  background: #fff;
}
.palette-search-icon {
  position: absolute;
  left: 17px;
  color: #6b847e;
  pointer-events: none;
}
.palette-search input {
  width: 100%;
  padding: 6px 26px 6px 28px;
  font-size: 12.5px;
  border-radius: 8px;
  border: 1px solid #cfddd6;
  background: #f6f9f6;
  color: #163a37;
}
.palette-search input:focus {
  outline: none;
  border-color: #14635c;
  background: #fff;
}
.palette-search-clear {
  position: absolute;
  right: 13px;
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 50%;
  background: #d9e4de;
  color: #163a37;
  font-size: 13px;
  line-height: 1;
}
.palette-search-clear:hover {
  background: #c2d3ca;
  filter: none;
}
.palette-scroll {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 8px;
}
.palette-empty {
  margin: 18px 6px;
  text-align: center;
  font-size: 12px;
  color: #607873;
}
.palette-group {
  margin-bottom: 8px;
  border: 1px solid #e1eae4;
  border-radius: 10px;
  background: #fff;
  overflow: hidden;
}
.palette-acc-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  background: #f2f7f4;
  color: #163a37;
  border: none;
  border-radius: 0;
  font-size: 12.5px;
  font-weight: 700;
  text-align: left;
}
.palette-acc-head:hover {
  background: #e7f0eb;
  filter: none;
}
.palette-acc-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.palette-acc-title {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.palette-count {
  padding: 1px 6px;
  border-radius: 999px;
  background: #dce8e1;
  color: #145c54;
  font-size: 10.5px;
  font-weight: 700;
}
.palette-chev {
  font-size: 12px;
  color: #5b726d;
  transition: transform 0.15s ease;
  display: inline-block;
}
.palette-chev.open {
  transform: rotate(90deg);
}
.palette-acc-body {
  padding: 6px;
  display: grid;
  gap: 5px;
  border-top: 1px solid #e8efe9;
}
.palette-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.palette-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  background: #fbfcf9;
  border: 1px solid #e2ebe5;
  color: #163a37;
  text-align: left;
  cursor: grab;
  transition: border-color 0.12s ease, background 0.12s ease;
}
.palette-item:hover {
  border-color: #14635c;
  background: #eef5f1;
  filter: none;
}
.palette-icon-box {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.palette-item-text {
  min-width: 0;
  flex: 1;
}
.palette-item b {
  display: block;
  font-size: 12.5px;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.palette-item small {
  display: block;
  margin: 0;
  font-size: 10px;
  color: #607873;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.palette-io {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-top: 3px;
  flex-wrap: wrap;
}
.io-tag {
  font-size: 9.5px;
  line-height: 1.3;
  padding: 1px 4px;
  border-radius: 4px;
  font-weight: 600;
  white-space: nowrap;
}
.io-in {
  background: #e6f4ea;
  color: #166534;
}
.io-out {
  background: #e0f2fe;
  color: #075985;
}
.io-tag.none {
  background: #eef2ef;
  color: #64748b;
}
.io-arrow {
  font-size: 9px;
  color: #94a3b8;
}
.inspector-io {
  display: grid;
  gap: 5px;
  padding: 8px 10px;
  margin-bottom: 12px;
  border-radius: 8px;
  background: #f2f8f5;
  border: 1px solid #d7e7df;
  font-size: 11.5px;
}
.inspector-io > div {
  display: flex;
  justify-content: space-between;
  gap: 6px;
}
.inspector-io b {
  color: #14635c;
  flex-shrink: 0;
}
.inspector-io span {
  color: #163a37;
  text-align: right;
}
.inspector-io small {
  color: #4f6662;
  line-height: 1.35;
  font-size: 11px;
  border-top: 1px dashed #c8dcd2;
  padding-top: 5px;
  margin-top: 2px;
}
.inspector-io strong {
  color: #15803d;
}
.studio-inspector {
  flex: 1 1 auto;
  min-height: 0;
  background: #fff;
  padding: 12px;
  overflow-y: auto;
  scrollbar-width: thin;
}
.inspector-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.inspector-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.inspector-title b {
  display: block;
  font-size: 13.5px;
  color: #103f3b;
  line-height: 1.25;
}
.inspector-title small {
  display: block;
  font-size: 10.5px;
  color: #607873;
}
.inspector-del {
  flex-shrink: 0;
  padding: 3px 8px;
  font-size: 11.5px;
  border-radius: 6px;
  background: #fdeceb;
  color: #a93226;
}
.inspector-desc {
  margin: 0 0 12px;
  font-size: 12px;
  color: #536864;
  line-height: 1.45;
  padding-bottom: 10px;
  border-bottom: 1px solid #e7ede9;
}
.inspector-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}
.inspector-form label {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  font-size: 12px;
  color: #20796d;
  letter-spacing: 0.02em;
}
.inspector-form input,
.inspector-form select {
  width: 100%;
  min-width: 0;
  padding: 6px 9px;
  font-size: 12.5px;
  border-radius: 8px;
}
.inspector-empty-params {
  margin: 6px 0 12px;
  font-size: 12px;
  color: #607873;
}
.inspector-expand {
  width: 100%;
  margin-top: 14px;
  padding: 8px 12px;
  font-size: 12.5px;
  border-radius: 8px;
}
.studio-center {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
}
.studio-modal {
  width: min(100%, 880px);
}
.studio-modal-table {
  margin-top: 16px;
}
.studio-modal-table h3 {
  margin: 0 0 8px;
  font-size: 14px;
  color: #14635c;
}
@media (max-width: 980px) {
  .studio-grid {
    flex-direction: column;
    height: auto;
  }
  .studio-palette {
    width: 100%;
    max-height: 280px;
  }
  .studio-center {
    height: 460px;
  }
}
</style>
