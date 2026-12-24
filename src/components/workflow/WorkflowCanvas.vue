<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { NODE_CATALOG, canConnect } from "../../workflow/catalog";
import ChartWidget from "./ChartWidget.vue";
import NodeIcon from "./NodeIcon.vue";

const props = defineProps({
  nodes: { type: Array, required: true },
  edges: { type: Array, required: true },
  results: { type: Object, default: () => ({}) },
  selectedNodeId: { type: String, default: null },
  selectedEdgeId: { type: String, default: null },
});

const emit = defineEmits([
  "update:nodes",
  "update:edges",
  "select-node",
  "select-edge",
  "add-node",
  "delete-node",
  "delete-edge",
  "connect",
  "expand-node",
  "auto-layout",
]);

const NODE_WIDTH = 228;
const VIZ_WIDTH = 288;
const PORT_Y = 52;

const wrap = ref(null);
const pan = ref({ x: 24, y: 24 });
const zoom = ref(1);

const dragNode = ref(null);
const dragPan = ref(null);
const connecting = ref(null); // { fromId, x, y }
const dropHover = ref(false);

function nodeDef(node) {
  return NODE_CATALOG[node.type] || {
    label: node.type,
    shortLabel: node.type,
    color: "#2c6f68",
    inputs: [],
    outputs: [],
    category: "data",
  };
}

function isViz(node) {
  return nodeDef(node).category === "viz";
}

function nodeWidth(node) {
  return isViz(node) ? VIZ_WIDTH : NODE_WIDTH;
}

function nodeHeight(node) {
  return isViz(node) ? 220 : 138;
}

const hoverTargetId = ref(null);

const incomingEdgesMap = computed(() => {
  const m = new Map();
  for (const e of props.edges) {
    if (!m.has(e.to)) m.set(e.to, []);
    m.get(e.to).push(e);
  }
  return m;
});

function alreadyConnected(fromId, toId) {
  return props.edges.some((e) => e.from === fromId && e.to === toId);
}

function canAccept(targetNode) {
  if (!connecting.value) return false;
  if (targetNode.id === connecting.value.fromId) return false;
  if (alreadyConnected(connecting.value.fromId, targetNode.id)) return false;
  const fromNode = props.nodes.find((n) => n.id === connecting.value.fromId);
  return fromNode ? canConnect(fromNode.type, targetNode.type) : false;
}

function isIncompatible(targetNode) {
  if (!connecting.value) return false;
  if (targetNode.id === connecting.value.fromId) return false;
  return !canAccept(targetNode);
}

function inputSlots(node) {
  if (!nodeDef(node).inputs.length) return [];
  const incoming = incomingEdgesMap.value.get(node.id) || [];
  const slots = incoming.map((edge, idx) => ({
    index: idx,
    edgeId: edge.id,
    occupied: true,
    isNew: false,
  }));
  if (!slots.length) {
    slots.push({ index: 0, edgeId: null, occupied: false, isNew: false });
  } else if (connecting.value && canAccept(node)) {
    // Auto-expand an extra green input slot when dragging a compatible wire onto a node with existing inputs
    slots.push({
      index: slots.length,
      edgeId: null,
      occupied: false,
      isNew: true,
    });
  }
  return slots;
}

function inPortOffsetY(node, slotIndex, totalSlots) {
  if (totalSlots <= 1) return PORT_Y;
  const h = nodeHeight(node);
  const start = 58;
  const maxEnd = h - 22;
  const step = Math.min(28, (maxEnd - start) / Math.max(1, totalSlots - 1));
  return Math.round(start + slotIndex * step);
}

function portPos(node, side, slotIndex = 0, totalSlots = 1) {
  const w = nodeWidth(node);
  const yOff =
    side === "out" ? PORT_Y : inPortOffsetY(node, slotIndex, totalSlots);
  return {
    x: node.x + (side === "out" ? w : 0),
    y: node.y + yOff,
  };
}

function bezierPath(a, b) {
  const dx = Math.max(56, Math.abs(b.x - a.x) * 0.5);
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
}

const edgePaths = computed(() => {
  const map = new Map(props.nodes.map((n) => [n.id, n]));
  return props.edges
    .map((e) => {
      const from = map.get(e.from);
      const to = map.get(e.to);
      if (!from || !to) return null;
      const incoming = incomingEdgesMap.value.get(to.id) || [];
      const slotIndex = Math.max(
        0,
        incoming.findIndex((item) => item.id === e.id),
      );
      const totalSlots = inputSlots(to).length || 1;
      const a = portPos(from, "out");
      const b = portPos(to, "in", slotIndex, totalSlots);
      return {
        ...e,
        d: bezierPath(a, b),
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
        color: nodeDef(from).color,
      };
    })
    .filter(Boolean);
});

const tempEdgePath = computed(() => {
  if (!connecting.value) return "";
  const from = props.nodes.find((n) => n.id === connecting.value.fromId);
  if (!from) return "";
  return bezierPath(portPos(from, "out"), {
    x: connecting.value.x,
    y: connecting.value.y,
  });
});

const tempEdgeCompatible = computed(() => {
  if (!connecting.value || !hoverTargetId.value) return false;
  const target = props.nodes.find((n) => n.id === hoverTargetId.value);
  return target ? canAccept(target) : false;
});

function screenToWorld(clientX, clientY) {
  const rect = wrap.value?.getBoundingClientRect();
  if (!rect) return { x: 0, y: 0 };
  return {
    x: (clientX - rect.left - pan.value.x) / zoom.value,
    y: (clientY - rect.top - pan.value.y) / zoom.value,
  };
}

function onCanvasPointerDown(e) {
  if (e.target !== e.currentTarget && !e.target.classList.contains("canvas-stage")) return;
  emit("select-node", null);
  emit("select-edge", null);
  dragPan.value = {
    startX: e.clientX,
    startY: e.clientY,
    panX: pan.value.x,
    panY: pan.value.y,
  };
}

function onNodePointerDown(e, node) {
  if (e.target.closest("button") || e.target.closest(".port")) return;
  e.stopPropagation();
  emit("select-node", node.id);
  emit("select-edge", null);
  const w = screenToWorld(e.clientX, e.clientY);
  dragNode.value = {
    id: node.id,
    offsetX: w.x - node.x,
    offsetY: w.y - node.y,
  };
}

function onOutPortDown(e, node) {
  e.stopPropagation();
  const pos = portPos(node, "out");
  hoverTargetId.value = null;
  connecting.value = { fromId: node.id, x: pos.x, y: pos.y };
}

function onInPortUp(e, node) {
  if (!connecting.value) return;
  e.stopPropagation();
  const fromNode = props.nodes.find((n) => n.id === connecting.value.fromId);
  if (fromNode && canAccept(node)) {
    emit("connect", { from: fromNode.id, to: node.id });
  }
  hoverTargetId.value = null;
  connecting.value = null;
}

function onNodePointerUp(e, node) {
  if (!connecting.value) return;
  e.stopPropagation();
  const fromNode = props.nodes.find((n) => n.id === connecting.value.fromId);
  if (fromNode && canAccept(node)) {
    emit("connect", { from: fromNode.id, to: node.id });
  }
  hoverTargetId.value = null;
  connecting.value = null;
}

function onNodePointerEnter(node) {
  if (connecting.value && node.id !== connecting.value.fromId) {
    hoverTargetId.value = node.id;
  }
}

function onNodePointerLeave(node) {
  if (hoverTargetId.value === node.id) {
    hoverTargetId.value = null;
  }
}

function onPointerMove(e) {
  if (connecting.value) {
    const w = screenToWorld(e.clientX, e.clientY);
    connecting.value.x = w.x;
    connecting.value.y = w.y;
    return;
  }
  if (dragNode.value) {
    const w = screenToWorld(e.clientX, e.clientY);
    const nx = Math.round(w.x - dragNode.value.offsetX);
    const ny = Math.round(w.y - dragNode.value.offsetY);
    const updated = props.nodes.map((n) =>
      n.id === dragNode.value.id ? { ...n, x: nx, y: ny } : n,
    );
    emit("update:nodes", updated);
    return;
  }
  if (dragPan.value) {
    pan.value = {
      x: dragPan.value.panX + (e.clientX - dragPan.value.startX),
      y: dragPan.value.panY + (e.clientY - dragPan.value.startY),
    };
  }
}

function onPointerUp() {
  dragNode.value = null;
  dragPan.value = null;
  connecting.value = null;
  hoverTargetId.value = null;
}

function onWheel(e) {
  if (!wrap.value) return;
  e.preventDefault();
  const rect = wrap.value.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const factor = e.deltaY < 0 ? 1.09 : 0.92;
  const nextZoom = Math.min(1.8, Math.max(0.45, zoom.value * factor));
  const wx = (mx - pan.value.x) / zoom.value;
  const wy = (my - pan.value.y) / zoom.value;
  zoom.value = Number(nextZoom.toFixed(3));
  pan.value = {
    x: mx - wx * zoom.value,
    y: my - wy * zoom.value,
  };
}

function onDrop(e) {
  dropHover.value = false;
  const type = e.dataTransfer?.getData("application/x-oop-node");
  if (!type || !NODE_CATALOG[type]) return;
  const w = screenToWorld(e.clientX, e.clientY);
  emit("add-node", {
    type,
    x: Math.round(w.x - (NODE_CATALOG[type].category === "viz" ? VIZ_WIDTH : NODE_WIDTH) / 2),
    y: Math.round(w.y - 40),
  });
}

function fitView() {
  if (!props.nodes.length || !wrap.value) {
    pan.value = { x: 24, y: 24 };
    zoom.value = 1;
    return;
  }
  const rect = wrap.value.getBoundingClientRect();
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const n of props.nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + nodeWidth(n));
    maxY = Math.max(maxY, n.y + nodeHeight(n));
  }
  const padX = 48;
  const padTop = 44;
  const padBottom = 68;
  const bw = Math.max(100, maxX - minX + padX * 2);
  const bh = Math.max(100, maxY - minY + padTop + padBottom);
  const scale = Math.min(1.05, Math.max(0.45, Math.min(rect.width / bw, rect.height / bh)));
  zoom.value = Number(scale.toFixed(3));
  pan.value = {
    x: (rect.width - (maxX - minX) * zoom.value) / 2 - minX * zoom.value,
    y: (rect.height - padBottom - (maxY - minY) * zoom.value) / 2 + padTop / 2 - minY * zoom.value,
  };
}

function zoomStep(delta) {
  zoom.value = Number(Math.min(1.8, Math.max(0.45, zoom.value + delta)).toFixed(2));
}

function onKeyDown(e) {
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (e.key === "Delete" || e.key === "Backspace") {
    if (props.selectedNodeId) emit("delete-node", props.selectedNodeId);
    else if (props.selectedEdgeId) emit("delete-edge", props.selectedEdgeId);
  }
}

onMounted(() => {
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("keydown", onKeyDown);
  requestAnimationFrame(fitView);
});

onBeforeUnmount(() => {
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
  window.removeEventListener("keydown", onKeyDown);
});

defineExpose({ fitView });
</script>

<template>
  <div
    ref="wrap"
    class="wc-wrap"
    :class="{ 'wc-drop-hover': dropHover, 'wc-connecting': !!connecting }"
    @pointerdown="onCanvasPointerDown"
    @wheel="onWheel"
    @dragover.prevent="dropHover = true"
    @dragleave="dropHover = false"
    @drop.prevent="onDrop"
  >
    <div
      class="canvas-stage"
      :style="{
        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
      }"
    >
      <svg class="wc-edges" width="4000" height="3000" viewBox="0 0 4000 3000">
        <g v-for="edge in edgePaths" :key="edge.id">
          <path
            :d="edge.d"
            class="wc-edge-hit"
            @pointerdown.stop="
              emit('select-edge', edge.id);
              emit('select-node', null);
            "
          />
          <path
            :d="edge.d"
            class="wc-edge-line"
            :class="{ selected: selectedEdgeId === edge.id }"
            :stroke="selectedEdgeId === edge.id ? '#dc8a44' : edge.color"
          />
        </g>
        <path
          v-if="tempEdgePath"
          :d="tempEdgePath"
          class="wc-edge-temp"
          :class="{ compatible: tempEdgeCompatible }"
        />
      </svg>

      <button
        v-for="edge in edgePaths.filter((x) => x.id === selectedEdgeId)"
        :key="'del-' + edge.id"
        type="button"
        class="wc-edge-del"
        :style="{ left: edge.mx - 12 + 'px', top: edge.my - 12 + 'px' }"
        title="刪除連線"
        @click.stop="emit('delete-edge', edge.id)"
      >
        ×
      </button>

      <div
        v-for="node in nodes"
        :key="node.id"
        class="wc-node"
        :class="{
          selected: selectedNodeId === node.id,
          viz: isViz(node),
          'status-error': results[node.id]?.status === 'error',
          'link-ok': connecting && canAccept(node),
          'link-no': connecting && isIncompatible(node),
          'link-hover': connecting && hoverTargetId === node.id && canAccept(node),
        }"
        :style="{
          left: node.x + 'px',
          top: node.y + 'px',
          width: nodeWidth(node) + 'px',
        }"
        @pointerdown="onNodePointerDown($event, node)"
        @pointerup="onNodePointerUp($event, node)"
        @pointerenter="onNodePointerEnter(node)"
        @pointerleave="onNodePointerLeave(node)"
      >
        <div
          v-if="connecting && canAccept(node)"
          class="wc-link-badge ok"
        >
          可連接
        </div>
        <div
          v-else-if="connecting && isIncompatible(node)"
          class="wc-link-badge no"
        >
          不相容
        </div>

        <div
          class="wc-node-head"
          :style="{ borderTopColor: nodeDef(node).color }"
        >
          <span
            class="wc-icon-badge"
            :style="{
              background: nodeDef(node).color + '18',
              color: nodeDef(node).color,
            }"
          >
            <NodeIcon :type="node.type" :size="14" :color="nodeDef(node).color" />
          </span>
          <div class="wc-node-titles">
            <b>{{ nodeDef(node).label }}</b>
            <small>{{ nodeDef(node).shortLabel }}</small>
          </div>
          <div class="wc-node-actions">
            <button
              v-if="results[node.id]?.status === 'ok'"
              type="button"
              class="wc-icon-btn"
              title="放大檢視結果"
              @click.stop="emit('expand-node', node.id)"
            >
              ⤢
            </button>
            <button
              type="button"
              class="wc-icon-btn danger"
              title="刪除節點"
              @click.stop="emit('delete-node', node.id)"
            >
              ×
            </button>
          </div>
        </div>

        <div class="wc-node-body">
          <template v-if="isViz(node)">
            <ChartWidget
              :result="results[node.id]"
              :height="148"
              compact
            />
          </template>
          <template v-else>
            <p class="wc-subtitle">
              {{ results[node.id]?.subtitle || nodeDef(node).description }}
            </p>
            <div v-if="results[node.id]?.summary" class="wc-summary">
              {{ results[node.id].summary }}
            </div>
            <div v-if="results[node.id]?.status === 'error'" class="wc-err">
              {{ results[node.id].message || "執行錯誤" }}
            </div>
          </template>
        </div>

        <div
          v-for="slot in inputSlots(node)"
          :key="'in-' + slot.index"
          class="port port-in"
          :class="{
            occupied: slot.occupied,
            'slot-new': slot.isNew,
            compatible: connecting && canAccept(node) && !slot.occupied,
            incompatible: connecting && isIncompatible(node) && !slot.occupied,
          }"
          :style="{
            top: inPortOffsetY(node, slot.index, inputSlots(node).length) + 'px',
          }"
          :title="
            slot.isNew
              ? '新增輸入連接埠：放開以連接'
              : '輸入埠：拖曳相容的輸出至此處連線'
          "
          @pointerup="onInPortUp($event, node)"
        >
          <span v-if="slot.isNew" class="port-plus">+</span>
        </div>

        <div
          v-if="nodeDef(node).outputs.length"
          class="port port-out"
          :style="{
            top: PORT_Y + 'px',
            borderColor: nodeDef(node).color,
          }"
          title="輸出埠：從此處拖出連線（綠色代表可連接）"
          @pointerdown="onOutPortDown($event, node)"
        ></div>
      </div>

      <div v-if="!nodes.length" class="wc-empty">
        <b>畫布目前是空的</b>
        <p>從左側拖曳節點到此處，或用右側 AI 工作流助理直接生成流程。</p>
      </div>
    </div>

    <div v-if="connecting" class="wc-drag-legend" @pointerdown.stop>
      <span class="leg-dot ok"></span>綠色：可連接（放開在節點上即可連線）
      <span class="leg-sep">·</span>
      <span class="leg-dot no"></span>紅色：不相容
    </div>

    <div class="wc-toolbar" @pointerdown.stop>
      <button type="button" @click="zoomStep(-0.12)" title="縮小">−</button>
      <span>{{ Math.round(zoom * 100) }}%</span>
      <button type="button" @click="zoomStep(0.12)" title="放大">+</button>
      <button type="button" @click="fitView" title="縮放至符合視窗">適合視窗</button>
      <button type="button" @click="emit('auto-layout')" title="自動排列節點">自動排版</button>
    </div>
  </div>
</template>

<style scoped>
.wc-wrap {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 460px;
  height: 100%;
  overflow: hidden;
  border-radius: 14px;
  border: 1px solid #cfddd6;
  background-color: #f6f8f4;
  background-image: radial-gradient(#c6d4cd 1.2px, transparent 1.2px);
  background-size: 22px 22px;
  user-select: none;
  touch-action: none;
  cursor: grab;
}
.wc-wrap:active {
  cursor: grabbing;
}
.wc-drop-hover {
  border-color: #14635c;
  box-shadow: inset 0 0 0 2px rgba(20, 99, 92, 0.25);
}
.wc-connecting {
  cursor: crosshair;
}
.canvas-stage {
  position: absolute;
  inset: 0;
  transform-origin: 0 0;
}
.wc-edges {
  position: absolute;
  left: 0;
  top: 0;
  overflow: visible;
  pointer-events: none;
}
.wc-edge-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 14px;
  pointer-events: stroke;
  cursor: pointer;
}
.wc-edge-line {
  fill: none;
  stroke-width: 2.5px;
  opacity: 0.78;
  pointer-events: none;
  transition: stroke-width 0.12s ease, opacity 0.12s ease;
}
.wc-edge-line.selected {
  stroke-width: 3.5px;
  opacity: 1;
}
.wc-edge-temp {
  fill: none;
  stroke: #14635c;
  stroke-width: 2.5px;
  stroke-dasharray: 6 5;
  pointer-events: none;
}
.wc-edge-del {
  position: absolute;
  z-index: 20;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 50%;
  background: #c44a3a;
  color: #fff;
  border: 2px solid #fff;
  font-size: 14px;
  line-height: 1;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}
.wc-node {
  position: absolute;
  z-index: 5;
  background: #fff;
  border: 1.5px solid #cfdcd6;
  border-radius: 12px;
  box-shadow: 0 6px 18px rgba(16, 63, 59, 0.08);
  cursor: move;
  transition: box-shadow 0.15s ease, border-color 0.15s ease;
}
.wc-node:hover {
  box-shadow: 0 10px 24px rgba(16, 63, 59, 0.14);
}
.wc-node.selected {
  border-color: #14635c;
  box-shadow: 0 0 0 3px rgba(20, 99, 92, 0.18), 0 10px 24px rgba(16, 63, 59, 0.14);
  z-index: 12;
}
.wc-node.status-error {
  border-color: #c44a3a;
}
.wc-node-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-top: 4px solid #2c6f68;
  border-bottom: 1px solid #e7ede9;
  border-radius: 10px 10px 0 0;
  background: #fbfcf9;
}
.wc-icon-badge {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.wc-node-titles {
  flex: 1;
  min-width: 0;
  line-height: 1.2;
}
.wc-node-titles b {
  display: block;
  font-size: 13px;
  color: #103f3b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wc-node-titles small {
  display: block;
  margin: 0;
  font-size: 10px;
  color: #5b726d;
  letter-spacing: 0.04em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wc-node-actions {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
}
.wc-icon-btn {
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 6px;
  background: transparent;
  color: #4f6662;
  font-size: 13px;
  line-height: 1;
}
.wc-icon-btn:hover {
  background: #e3ece7;
  color: #103f3b;
  filter: none;
}
.wc-icon-btn.danger:hover {
  background: #fbe7e4;
  color: #b43c2c;
}
.wc-node-body {
  padding: 8px 10px 10px;
  cursor: default;
}
.wc-subtitle {
  margin: 0;
  font-size: 12px;
  color: #4f6662;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.wc-summary {
  margin-top: 6px;
  padding: 4px 8px;
  border-radius: 7px;
  background: #edf4f0;
  color: #145c54;
  font-size: 11px;
  font-weight: 600;
}
.wc-err {
  margin-top: 6px;
  padding: 4px 8px;
  border-radius: 7px;
  background: #fdeceb;
  color: #a93226;
  font-size: 11px;
}
.port {
  position: absolute;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #fff;
  border: 2.5px solid #2c6f68;
  transform: translateY(-50%);
  cursor: crosshair;
  z-index: 16;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.12s ease, background 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;
}
.port-in {
  left: -8px;
  border-color: #6b8880;
}
.port-in.occupied {
  background: #edf4f0;
  border-color: #14635c;
}
.port-out {
  right: -8px;
}
.port:hover {
  transform: translateY(-50%) scale(1.25);
  background: #e4eee8;
}
.port-in.compatible {
  background: #16a34a;
  border-color: #14532d;
  color: #fff;
  transform: translateY(-50%) scale(1.3);
  box-shadow: 0 0 0 4px rgba(22, 163, 74, 0.3);
}
.port-in.slot-new {
  width: 17px;
  height: 17px;
  left: -9px;
}
.port-plus {
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  color: #fff;
  pointer-events: none;
}
.port-in.incompatible {
  background: #fee2e2;
  border-color: #dc2626;
}
.wc-empty {
  position: absolute;
  left: 120px;
  top: 120px;
  max-width: 340px;
  padding: 20px 24px;
  border-radius: 14px;
  border: 2px dashed #b9ccc3;
  background: rgba(255, 255, 255, 0.85);
  text-align: center;
  pointer-events: none;
}
.wc-empty b {
  display: block;
  color: #103f3b;
  font-size: 16px;
  margin-bottom: 6px;
}
.wc-empty p {
  margin: 0;
  font-size: 13px;
  color: #536864;
}
.wc-toolbar {
  position: absolute;
  left: 12px;
  bottom: 12px;
  z-index: 25;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid #cfddd6;
  border-radius: 10px;
  box-shadow: 0 4px 12px rgba(16, 63, 59, 0.08);
  font-size: 12px;
}
.wc-toolbar button {
  padding: 4px 8px;
  background: #edf4f0;
  color: #103f3b;
  border-radius: 6px;
  font-size: 12px;
}
.wc-toolbar button:hover {
  background: #dce8e1;
  filter: none;
}
.wc-toolbar span {
  min-width: 40px;
  text-align: center;
  font-weight: 600;
  color: #163a37;
}
</style>
