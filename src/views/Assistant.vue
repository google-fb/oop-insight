<script setup>
import { offline } from "../local";
import { go } from "../route";
import { ref, watch, onBeforeUnmount } from "vue";
import { useReport } from "../stores/report";
import { api } from "../api/client";
const s = useReport();
const saved = !offline.value && history.state?.assistant;
const initial = saved?.year === s.year ? saved : null;
const mode = ref(initial?.mode ?? "local"),
  question = ref(initial?.question ?? "編譯錯誤和評測回饋"),
  busy = ref(false),
  result = ref(initial?.result ?? null),
  error = ref("");
watch(
  [question, mode, result],
  () => {
    if (offline.value) return;
    const snapshot = {
      year: s.year,
      question: question.value,
      mode: mode.value,
      result: result.value,
    };
    history.replaceState(
      { assistant: JSON.parse(JSON.stringify(snapshot)) },
      "",
    );
  },
  { flush: "post" },
);
let controller;
function cancel() {
  controller?.abort();
  busy.value = false;
}
onBeforeUnmount(cancel);
function source(step) {
  const { tool: k, args: a } = step;
  if (k === "difficulty")
    go(3, { min: a.minimum, limit: a.limit, q: a.keyword, sort: 4 });
  else if (k === "sequence") go(4, { mode: "first" });
  else if (k === "feedback") go(6);
  else if (k === "clusters") go(5);
  else go(1, { focus: k });
}
watch(
  [question, mode],
  () => {
    cancel();
    result.value = null;
    error.value = "";
  },
  { flush: "sync" },
);
async function send() {
  if (busy.value) return;
  controller = new AbortController();
  const signal = controller.signal;
  busy.value = true;
  result.value = null;
  error.value = "";
  try {
    const data = await api(
      "ask",
      {
        year: s.year,
        question: question.value,
        mode: mode.value,
      },
      signal,
    );
    if (!signal.aborted) result.value = data;
  } catch (e) {
    if (!signal.aborted) error.value = e.message;
  } finally {
    if (!signal.aborted) busy.value = false;
  }
}
</script>
<template>
  <section>
    <h2>{{ s.year === 116 ? "合成示範" : s.year + " 學年" }} · 查詢與佐證</h2>
    <div class="filters">
      <button
        class="pill"
        v-for="q in [
          '編譯錯誤和評測回饋',
          '搜尋 Hello World',
          '分群與截止時間',
          '歷年趨勢與預測',
          '至少 20 人作答、首次通過率最低的三道題目',
          '搜尋 Hello World 和回饋',
        ]"
        @click="question = q"
      >
        {{ q }}
      </button>
    </div>
    <textarea aria-label="問題" v-model="question" maxlength="500"></textarea>
    <div class="filters">
      <select
        v-model="mode"
        aria-label="模式"
        @change="
          result = null;
          error = '';
        "
      >
        <option value="local">本機規則查詢</option>
        <option v-if="!offline" value="gemini">Gemini 教學建議</option></select
      ><button @click="send" :disabled="busy || !question.trim()">
        {{ busy ? "查詢中…" : "開始分析" }}
      </button>
    </div>
    <p>
      {{
        mode === "local"
          ? "本機支援關鍵字組合。難度排名預設至少 10 人，搜尋預設至少 1 人。可指定 1 至 10 題。"
          : "問題與合成彙總會傳送至 Gemini。請勿輸入個人資料，模型回答請對照來源。"
      }}
    </p>
    <div role="status">{{ error || result?.answer }}</div>
    <button
      class="pill"
      v-if="error && mode === 'gemini'"
      @click="mode = 'local'"
    >
      改用本機規則
    </button>
    <div v-for="step in result?.steps" class="evidence">
      <div class="between">
        <b
          >{{ step.year === 116 ? "示範" : step.year + " 學年" }} ·
          {{ step.tool }}</b
        >
        <button class="link" @click="source(step)">查看來源 →</button>
      </div>
      <p>{{ step.label }}</p>
      <p v-if="step.tool === 'difficulty'">
        至少 {{ step.args.minimum }} 人 · 前 {{ step.args.limit }} 題 ·
        {{ step.args.keyword || "所有題名" }}
      </p>
      <p v-else>
        {{ step.tool === "trend" ? "所有可用學年" : "本學年全部適用紀錄" }}
      </p>
      <div style="white-space: pre-line" v-if="mode === 'gemini'">
        {{ step.summary }}
      </div>
      <details>
        <summary>{{ step.tool }} · {{ step.label }}</summary>
        <pre>{{ JSON.stringify(step, null, 2) }}</pre>
      </details>
    </div>
  </section>
</template>
