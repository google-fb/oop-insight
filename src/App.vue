<script setup>
import { ref, watch, onMounted } from "vue";
import {
  offline,
  loadFiles,
  busy,
  message,
  cancelImport,
  restoreDataset,
  clearLocalData,
  persisted,
} from "./local";
import InfoModal from "./components/InfoModal.vue";
import SettingsModal from "./components/SettingsModal.vue";
import WorkflowStudio from "./views/WorkflowStudio.vue";
import { hasActiveKey, activeProviderLabel, settingsOpen } from "./settings";
import { methods } from "./data/methods";
const file = ref(null),
  dragging = ref(false),
  activeInfo = ref(null),
  viewMode = ref("studio");
let dragDepth = 0;
function start(trend) {
  history.replaceState(null, "", location.pathname);
  s.trend = trend;
  const next = trend.at(-1).year;
  const same = next === year.value;
  go(1, { year: next });
  if (same) s.load(next);
}
async function reset() {
  await clearLocalData();
  location.replace(location.pathname);
}
onMounted(() => {
  restoreDataset(start);
});
function onDragEnter() {
  if (offline.value || busy.value) return;
  dragDepth++;
  dragging.value = true;
}
function onDragLeave() {
  if (dragDepth > 0) dragDepth--;
  if (!dragDepth) dragging.value = false;
}
function onDrop(e) {
  dragDepth = 0;
  dragging.value = false;
  if (offline.value || busy.value) return;
  loadFiles(e.dataTransfer?.files, start);
}
function onPick(e) {
  loadFiles(e.target.files, start);
  e.target.value = "";
}
import { useReport } from "./stores/report";
import { route, go, year, switchYear } from "./route";
import Overview from "./views/Overview.vue";
import Students from "./views/Students.vue";
import Tasks from "./views/Tasks.vue";
import Sequence from "./views/Sequence.vue";
import Groups from "./views/Groups.vue";
import Feedback from "./views/Feedback.vue";
import Assistant from "./views/Assistant.vue";
const s = useReport(),
  pages = [Overview, Students, Tasks, Sequence, Groups, Feedback, Assistant];
const names = [
  "全班學習儀表板",
  "學生學習歷程",
  "題目難度分析",
  "錯誤序列分析",
  "學習行為分群",
  "評測回饋分析",
  "AI 教學助理",
];
watch(year, (y) => s.load(y), { immediate: true });
watch(
  () => route.page,
  (i) => (document.title = names[i - 1] + " · OOP Insight"),
  { immediate: true },
);
</script>
<template>
  <header :class="{ 'wide-head': viewMode === 'studio' }">
    <div>
      <b class="logo">◩　OOP INSIGHT</b><small>程式設計學習歷程　/　2.0 畫布版</small>
    </div>
    <div class="header-actions">
      <button
        type="button"
        class="mode-toggle"
        @click="viewMode = viewMode === 'studio' ? 'classic' : 'studio'"
      >
        {{ viewMode === "studio" ? "經典檢視 F01–F07" : "回到分析畫布" }}
      </button>
      <select
        aria-label="學年"
        :value="s.year"
        @change="switchYear(+$event.target.value)"
      >
        <option v-for="a in [...s.trend].reverse()" :value="a.year">
          {{ a.year === 116 ? "合成示範" : a.year + " 學年度" }}
        </option>
      </select>
      <button
        type="button"
        class="gear-btn"
        :class="{ configured: hasActiveKey }"
        aria-label="系統設定（AI API Key）"
        :title="
          hasActiveKey
            ? `系統設定（已設定 ${activeProviderLabel} Key）`
            : '系統設定（Gemini / OpenRouter API Key）'
        "
        @click="settingsOpen = true"
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
          />
        </svg>
        <span v-if="hasActiveKey" class="gear-dot"></span>
      </button>
    </div>
  </header>
  <main :class="{ wide: viewMode === 'studio' }">
    <div
      class="between import dropzone slim"
      :class="{ dragging, active: !offline && !busy }"
      :title="
        offline
          ? persisted
            ? '原始檔已分析並存於本機 IndexedDB，重新整理免重新匯入；按「清除並返回示範」即刪除暫存。'
            : '原始檔僅在目前分頁處理，瀏覽器未允許寫入 IndexedDB。'
          : '拖放 Raw ZIP 或多個原始 CSV 檔案到此處，或點擊選擇檔案（僅在本機分析並自動存入 IndexedDB）。'
      "
      @dragenter.prevent="onDragEnter"
      @dragover.prevent
      @dragleave.prevent="onDragLeave"
      @drop.prevent="onDrop"
      @click="!offline && !busy && file?.click()"
    >
      <div class="dropzone-inline">
        <span class="dropzone-badge" :class="{ offline }">
          {{
            offline
              ? "本機資料"
              : dragging
                ? "放開上傳"
                : "合成示範"
          }}
        </span>
        <span class="dropzone-msg" aria-live="polite">
          {{
            message ||
            "拖放 Raw ZIP / 多個 CSV 到此處，或點擊上傳（自動存入 IndexedDB）"
          }}
        </span>
        <span v-if="offline" class="dropzone-note">
          {{
            persisted
              ? "已存於本機 IndexedDB · 重整免重匯"
              : "僅本機分頁處理 · 未寫入 IndexedDB"
          }}
        </span>
      </div>
      <button v-if="offline" class="slim-btn" @click.stop="reset">
        清除並返回示範
      </button>
      <button v-else-if="busy" class="slim-btn" @click.stop="cancelImport">
        取消匯入
      </button>
      <template v-else>
        <input
          ref="file"
          hidden
          type="file"
          accept=".zip,.csv"
          multiple
          @change="onPick"
        />
        <button class="dropzone-btn slim-btn" @click.stop="file?.click()">
          上傳 / 拖放檔案
        </button>
      </template>
    </div>

    <p v-if="s.error" role="alert">
      {{ s.error }} <button @click="s.load(s.year)">重試</button>
      <button @click="go(1, { year: 115 })">回到 115 學年</button>
    </p>

    <template v-else-if="s.d && viewMode === 'studio'">
      <WorkflowStudio
        :report="s.d"
        :year="s.year"
        :trend="s.trend"
        @open-classic="viewMode = 'classic'"
      />
    </template>

    <template v-else-if="s.d">
      <nav aria-label="分析頁面">
        <div
          v-for="(name, i) in names"
          :key="name"
          class="nav-item"
          :class="{ on: route.page === i + 1 }"
        >
          <button
            class="nav-tab"
            :aria-current="route.page === i + 1 ? 'page' : null"
            @click="go(i + 1)"
          >
            <span>F0{{ i + 1 }}</span>{{ name }}
          </button>
          <button
            type="button"
            class="nav-info"
            :aria-label="name + ' 演算法與分析說明'"
            :title="name + ' 演算法與分析說明'"
            @click.stop="activeInfo = i"
          >
            i
          </button>
        </div>
      </nav>
      <p v-if="!offline" role="note">
        全站均使用虛構學生與合成紀錄，分析結果僅供展示。
      </p>
      <div class="intro">
        <h1>{{ names[route.page - 1] }}</h1>
        <p>僅計有效提交，未作答配題不列入。</p>
      </div>
      <component
        :is="pages[route.page - 1]"
        :key="s.year + String(offline)"
        :d="s.d"
      />
    </template>
    <p v-else>讀取學年資料中…</p>

    <footer>
      OOP INSIGHT　 /　公開展示版　 ·　{{
        offline ? "本機資料" : "所有示範資料均為合成"
      }}
    </footer>
    <InfoModal
      v-if="activeInfo !== null"
      :item="methods[activeInfo]"
      @close="activeInfo = null"
    />
    <SettingsModal v-if="settingsOpen" @close="settingsOpen = false" />
  </main>
</template>
