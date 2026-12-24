<script setup>
import { ref, onMounted, onBeforeUnmount } from "vue";

const props = defineProps({
  projects: { type: Array, default: () => [] },
  activeProjectId: { type: String, default: null },
  nodeCount: { type: Number, default: 0 },
  edgeCount: { type: Number, default: 0 },
  year: { type: Number, default: 115 },
});

const emit = defineEmits(["close", "save-new", "update-current", "load", "rename", "delete"]);

const newName = ref("");
const editingId = ref(null);
const editName = ref("");

function onCreate() {
  const name = newName.value.trim();
  if (!name) return;
  emit("save-new", name);
  newName.value = "";
}

function startRename(proj) {
  editingId.value = proj.id;
  editName.value = proj.name;
}

function commitRename(id) {
  const name = editName.value.trim();
  if (name) emit("rename", { id, name });
  editingId.value = null;
}

function formatTime(ts) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleString("zh-TW", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function onKey(e) {
  if (e.key === "Escape") emit("close");
}

onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div
      class="modal-card project-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div class="modal-head">
        <div>
          <span class="modal-code">VIEW PROJECTS · INDEXEDDB</span>
          <h2 id="project-modal-title">畫布專案管理</h2>
        </div>
        <button
          type="button"
          class="modal-close"
          aria-label="關閉專案管理視窗"
          @click="emit('close')"
        >
          ×
        </button>
      </div>

      <div class="modal-body">
        <div class="proj-save-box">
          <div class="proj-save-meta">
            目前畫布：<b>{{ nodeCount }} 個節點 · {{ edgeCount }} 條連線</b>（{{ year === 116 ? "合成示範" : year + " 學年" }}）
          </div>
          <form class="proj-save-row" @submit.prevent="onCreate">
            <input
              v-model="newName"
              type="text"
              maxlength="60"
              placeholder="輸入新專案名稱，例如：115 期中分群分析"
              aria-label="新專案名稱"
            />
            <button type="submit" :disabled="!newName.trim()">
              另存新專案
            </button>
            <button
              v-if="activeProjectId"
              type="button"
              class="proj-update-btn"
              @click="emit('update-current')"
            >
              更新目前專案
            </button>
          </form>
        </div>

        <h3 class="proj-list-title">已儲存的專案（{{ projects.length }}）</h3>

        <div v-if="!projects.length" class="proj-empty">
          尚未儲存任何專案。在上方輸入名稱並按「另存新專案」，即可保存至本機 IndexedDB，重新整理也會自動復原！
        </div>

        <ul v-else class="proj-list">
          <li
            v-for="p in projects"
            :key="p.id"
            class="proj-item"
            :class="{ active: p.id === activeProjectId }"
          >
            <div class="proj-main">
              <div v-if="editingId === p.id" class="proj-rename-row">
                <input
                  v-model="editName"
                  type="text"
                  maxlength="60"
                  @keydown.enter.prevent="commitRename(p.id)"
                  @keydown.esc.stop="editingId = null"
                />
                <button type="button" class="proj-mini-btn primary" @click="commitRename(p.id)">
                  確定
                </button>
                <button type="button" class="proj-mini-btn" @click="editingId = null">
                  取消
                </button>
              </div>
              <template v-else>
                <div class="proj-name-row">
                  <b>{{ p.name }}</b>
                  <span v-if="p.id === activeProjectId" class="proj-badge">目前開啟</span>
                </div>
                <div class="proj-sub">
                  {{ p.nodes?.length || 0 }} 節點 · {{ p.edges?.length || 0 }} 連線 ·
                  {{ p.year === 116 ? "合成示範" : (p.year || year) + " 學年" }}
                  <span v-if="p.updatedAt"> · {{ formatTime(p.updatedAt) }}</span>
                </div>
              </template>
            </div>
            <div v-if="editingId !== p.id" class="proj-actions">
              <button
                type="button"
                class="proj-mini-btn primary"
                @click="emit('load', p.id)"
              >
                載入
              </button>
              <button
                type="button"
                class="proj-mini-btn"
                @click="startRename(p)"
              >
                改名
              </button>
              <button
                type="button"
                class="proj-mini-btn danger"
                @click="emit('delete', p.id)"
              >
                刪除
              </button>
            </div>
          </li>
        </ul>

        <p class="proj-note">
          所有畫布專案皆儲存在目前瀏覽器的 IndexedDB，重新整理後會自動復原上次開啟的專案與畫布配置。
        </p>
      </div>

      <div class="modal-foot">
        <button type="button" @click="emit('close')">完成</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.project-modal {
  width: min(100%, 620px);
}
.proj-save-box {
  padding: 12px 14px;
  border-radius: 12px;
  background: #f2f8f5;
  border: 1px solid #d4e4dc;
  margin-bottom: 18px;
}
.proj-save-meta {
  font-size: 12.5px;
  color: #3f5954;
  margin-bottom: 8px;
}
.proj-save-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.proj-save-row input {
  flex: 1 1 200px;
  min-width: 0;
  padding: 7px 10px;
  font-size: 13px;
  border-radius: 8px;
}
.proj-save-row button {
  padding: 7px 12px;
  font-size: 13px;
  white-space: nowrap;
}
.proj-update-btn {
  background: #edf4f0;
  color: #103f3b;
  border: 1px solid #b8d0c6;
}
.proj-update-btn:hover {
  background: #dce8e1;
  filter: none;
}
.proj-list-title {
  margin: 0 0 10px;
  font-size: 14px;
  color: #14635c;
}
.proj-empty {
  padding: 20px 14px;
  border-radius: 10px;
  border: 1.5px dashed #c8d5ce;
  background: #f9faf6;
  text-align: center;
  font-size: 13px;
  color: #536864;
}
.proj-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.proj-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid #dde6e0;
  background: #fbfcf9;
}
.proj-item.active {
  border-color: #14635c;
  background: #f0f7f3;
}
.proj-main {
  flex: 1;
  min-width: 0;
}
.proj-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.proj-name-row b {
  font-size: 14px;
  color: #103f3b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.proj-badge {
  flex-shrink: 0;
  padding: 1px 7px;
  border-radius: 999px;
  background: #14635c;
  color: #fff;
  font-size: 10.5px;
  font-weight: 600;
}
.proj-sub {
  margin-top: 2px;
  font-size: 12px;
  color: #586d69;
}
.proj-actions {
  display: flex;
  gap: 5px;
  flex-shrink: 0;
}
.proj-rename-row {
  display: flex;
  gap: 6px;
  align-items: center;
}
.proj-rename-row input {
  flex: 1;
  min-width: 0;
  padding: 4px 8px;
  font-size: 13px;
}
.proj-mini-btn {
  padding: 4px 9px;
  font-size: 12px;
  border-radius: 6px;
  background: #edf4f0;
  color: #163a37;
  border: 1px solid #c8d5ce;
  white-space: nowrap;
}
.proj-mini-btn:hover {
  background: #dce8e1;
  filter: none;
}
.proj-mini-btn.primary {
  background: #14635c;
  color: #fff;
  border-color: #14635c;
}
.proj-mini-btn.primary:hover {
  background: #104e49;
  filter: none;
}
.proj-mini-btn.danger {
  background: #fdf2f0;
  color: #a93226;
  border-color: #e8cbc7;
}
.proj-mini-btn.danger:hover {
  background: #fae2de;
  filter: none;
}
.proj-note {
  margin: 14px 0 0;
  font-size: 12px;
  color: #5b726d;
}
</style>
