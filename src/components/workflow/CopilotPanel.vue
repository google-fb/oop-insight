<script setup>
import { nextTick, ref } from "vue";
import {
  aiProvider,
  hasActiveKey as hasKey,
  activeModel,
  activeProviderLabel,
  aiHeaders,
  settingsOpen,
} from "../../settings";

const QUICK_PROMPTS = [
  "幫我建分群散點圖",
  "題目難度前 10 題長條圖",
  "錯誤轉移熱力圖與桑基圖",
  "每週活躍趨勢折線圖",
  "評測回饋比較",
  "把分群改成 4 群",
];

const props = defineProps({
  nodes: {
    type: Array,
    default: () => [],
  },
  edges: {
    type: Array,
    default: () => [],
  },
  offline: {
    type: Boolean,
    default: false,
  },
  collapsed: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["apply", "toggle-collapse"]);

const draft = ref("");
const busy = ref(false);
const lastPrompt = ref("");
const messagesRef = ref(null);

let nextId = 2;
const messages = ref([
  {
    id: 1,
    role: "assistant",
    text: "嗨！我是 AI 工作流助理。在右上角齒輪填入 Gemini 或 OpenRouter API Key 後，就能用自然語言像 n8n / Orange 一樣在畫布上建立或調整分析流程（僅會傳送指令與節點結構，不會上傳學生原始資料）。",
    applied: null,
    error: false,
  },
]);

async function scrollToBottom() {
  await nextTick();
  const el = messagesRef.value;
  if (el) {
    el.scrollTop = el.scrollHeight;
  }
}

function pushMessage(entry) {
  messages.value.push({
    id: nextId++,
    ...entry,
  });
  scrollToBottom();
}

function extractWorkflowPayload(data) {
  if (!data || typeof data !== "object") return null;
  const nodes = Array.isArray(data.nodes) ? data.nodes : null;
  const edges = Array.isArray(data.edges) ? data.edges : null;
  if (!nodes || !edges) return null;
  return {
    nodes,
    edges,
    reply: data.reply || `已為你更新工作流（${nodes.length} 個節點 / ${edges.length} 條連線）。`,
  };
}

async function runWithAi(text) {
  const provider = aiProvider.value;
  const label = activeProviderLabel.value;
  const res = await fetch("/api/copilot", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...aiHeaders() },
    body: JSON.stringify({
      prompt: text,
      nodes: props.nodes,
      edges: props.edges,
      mode: provider,
    }),
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok || data?.error) {
    const errMsg =
      data?.detail ||
      data?.error ||
      data?.message ||
      `${label} 生成失敗（HTTP ${res.status}），請檢查 API Key 與模型名稱。`;
    pushMessage({
      role: "assistant",
      text: errMsg,
      applied: null,
      source: "ai",
      error: true,
      retryPrompt: text,
    });
    return;
  }

  const payload = extractWorkflowPayload(data);
  if (payload) {
    emit("apply", payload);
    pushMessage({
      role: "assistant",
      text: payload.reply,
      applied: {
        nodes: payload.nodes.length,
        edges: payload.edges.length,
      },
      source: "ai",
      error: false,
    });
  } else {
    pushMessage({
      role: "assistant",
      text: data?.reply || `${label} 未回傳可用的工作流節點資料，請換個方式描述再試一次。`,
      applied: null,
      source: "ai",
      error: true,
      retryPrompt: text,
    });
  }
}

async function sendPrompt(rawText) {
  if (!hasKey.value) {
    settingsOpen.value = true;
    return;
  }
  const text = (rawText ?? draft.value).trim();
  if (!text || busy.value) return;

  draft.value = "";
  lastPrompt.value = text;
  pushMessage({
    role: "user",
    text,
    applied: null,
    error: false,
  });

  busy.value = true;
  try {
    await runWithAi(text);
  } catch (err) {
    pushMessage({
      role: "assistant",
      text: err?.message || `呼叫 ${activeProviderLabel.value} 時發生預期外錯誤。`,
      applied: null,
      source: "ai",
      error: true,
      retryPrompt: text,
    });
  } finally {
    busy.value = false;
  }
}

function handleKeydown(e) {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    sendPrompt();
  }
}
</script>

<template>
  <aside
    class="copilot-panel"
    :class="{ 'copilot-collapsed': collapsed }"
    aria-label="AI 工作流助理"
  >
    <div v-if="collapsed" class="copilot-rail">
      <button
        type="button"
        class="copilot-rail-btn"
        title="展開 AI 工作流助理"
        aria-label="展開 AI 工作流助理"
        @click="emit('toggle-collapse')"
      >
        <span class="copilot-rail-icon" aria-hidden="true">✦</span>
        <span class="copilot-rail-text">AI 工作流助理</span>
      </button>
    </div>

    <template v-else>
      <div class="copilot-header">
        <div class="copilot-title-wrap">
          <span class="copilot-badge-dot" aria-hidden="true"></span>
          <h3 class="copilot-title">AI 工作流助理</h3>
        </div>
        <button
          type="button"
          class="copilot-collapse-btn"
          title="收合助理面板"
          aria-label="收合 AI 工作流助理"
          @click="emit('toggle-collapse')"
        >
          ⟩
        </button>
      </div>

      <div v-if="!hasKey" class="copilot-key-gate">
        <span>請先填寫 Gemini 或 OpenRouter API Key 才能使用 AI Chat</span>
        <button
          type="button"
          class="copilot-key-btn"
          @click="settingsOpen = true"
        >
          前往設定 API Key
        </button>
      </div>
      <div v-else class="copilot-model-bar">
        <span class="copilot-model-pill" :title="`${activeProviderLabel} · ${activeModel}`">
          ✦ {{ activeProviderLabel }} · {{ activeModel }}
        </span>
        <button
          type="button"
          class="copilot-model-edit"
          @click="settingsOpen = true"
        >
          設定
        </button>
      </div>

      <div class="copilot-pills" aria-label="快速指令">
        <button
          v-for="item in QUICK_PROMPTS"
          :key="item"
          type="button"
          class="copilot-pill"
          :disabled="busy || !hasKey"
          @click="sendPrompt(item)"
        >
          {{ item }}
        </button>
      </div>

      <div ref="messagesRef" class="copilot-messages" role="log" aria-live="polite">
        <div
          v-for="msg in messages"
          :key="msg.id"
          class="copilot-msg"
          :class="[
            msg.role === 'user' ? 'copilot-msg-user' : 'copilot-msg-assistant',
            msg.error ? 'copilot-msg-error' : '',
          ]"
        >
          <p class="copilot-msg-text">{{ msg.text }}</p>

          <div v-if="msg.applied" class="copilot-applied-badge">
            已套用 {{ msg.applied.nodes }} 個節點 / {{ msg.applied.edges }} 條連線
          </div>

          <button
            v-if="msg.error && msg.source === 'ai'"
            type="button"
            class="copilot-switch-btn"
            :disabled="busy"
            @click="settingsOpen = true"
          >
            檢查 API Key / 模型
          </button>
        </div>

        <div v-if="busy" class="copilot-msg copilot-msg-assistant copilot-thinking">
          {{ activeProviderLabel }} 正在規劃工作流節點…
        </div>
      </div>

      <form class="copilot-composer" @submit.prevent="sendPrompt()">
        <textarea
          v-model="draft"
          class="copilot-input"
          rows="2"
          :placeholder="
            hasKey
              ? '描述想分析的流程（Enter 送出，Shift+Enter 換行）'
              : '請先點上方「前往設定 API Key」'
          "
          :disabled="busy || !hasKey"
          @keydown="handleKeydown"
        ></textarea>
        <div class="copilot-composer-foot">
          <span class="copilot-hint">
            {{ hasKey ? `使用 ${activeProviderLabel}` : "尚未設定 API Key" }}
          </span>
          <button
            type="submit"
            class="copilot-send-btn"
            :disabled="busy || !hasKey || !draft.trim()"
          >
            送出
          </button>
        </div>
      </form>
    </template>
  </aside>
</template>

<style scoped>
.copilot-panel {
  display: flex;
  flex-direction: column;
  width: 312px;
  min-width: 280px;
  max-width: 100%;
  height: 100%;
  min-height: 460px;
  background: #ffffff;
  border-left: 1px solid #d6e4de;
  color: #163a37;
  transition: width 0.18s ease, min-width 0.18s ease;
}

.copilot-panel.copilot-collapsed {
  width: 44px;
  min-width: 44px;
  background: #edf4f0;
}

.copilot-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
  padding: 10px 0;
}

.copilot-rail-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  background: transparent;
  color: #103f3b;
  border: none;
  padding: 10px 6px;
  border-radius: 8px;
  cursor: pointer;
}

.copilot-rail-btn:hover {
  background: #dce8e1;
  filter: none;
}

.copilot-rail-icon {
  font-size: 16px;
  color: #dc8a44;
}

.copilot-rail-text {
  writing-mode: vertical-rl;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.14em;
}

.copilot-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  background: #103f3b;
  color: #ffffff;
  border-bottom: 1px solid #0c312e;
}

.copilot-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}

.copilot-badge-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #dc8a44;
  box-shadow: 0 0 0 3px rgba(220, 138, 68, 0.28);
}

.copilot-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: #ffffff;
}

.copilot-collapse-btn {
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
  font-size: 15px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.copilot-collapse-btn:hover {
  background: rgba(255, 255, 255, 0.22);
  filter: none;
}

.copilot-key-gate {
  flex-shrink: 0;
  display: grid;
  gap: 6px;
  padding: 9px 10px;
  background: #fdf6ec;
  border-bottom: 1px solid #ecd5b5;
  color: #7c4d18;
  font-size: 12px;
  font-weight: 600;
}
.copilot-key-btn {
  width: 100%;
  padding: 6px 10px;
  font-size: 12px;
  border-radius: 8px;
  background: #14635c;
  color: #fff;
}
.copilot-model-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  background: #edf4f0;
  border-bottom: 1px solid #d6e4de;
}
.copilot-model-pill {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 700;
  color: #103f3b;
}
.copilot-model-edit {
  flex-shrink: 0;
  padding: 2px 8px;
  font-size: 11.5px;
  border-radius: 6px;
  background: #fff;
  color: #14635c;
  border: 1px solid #bfd3ca;
}
.copilot-model-edit:hover {
  background: #e1ece6;
  filter: none;
}
.copilot-mode-bar {
  display: flex;
  gap: 6px;
  padding: 10px 12px 6px;
  background: #edf4f0;
  border-bottom: 1px solid #dce6e0;
}

.copilot-mode-btn {
  flex: 1;
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 600;
  border-radius: 8px;
  border: 1px solid #c8d5ce;
  background: #ffffff;
  color: #395b53;
}

.copilot-mode-btn:hover {
  background: #f5f5ef;
  filter: none;
}

.copilot-mode-active {
  background: #14635c;
  color: #ffffff;
  border-color: #14635c;
}

.copilot-mode-active:hover {
  background: #104e49;
}

.copilot-pills {
  flex-shrink: 0;
  display: flex;
  flex-wrap: nowrap;
  overflow-x: auto;
  gap: 6px;
  padding: 7px 10px;
  border-bottom: 1px solid #e4eae5;
  background: #f9faf6;
  scrollbar-width: thin;
}

.copilot-pill {
  flex-shrink: 0;
  white-space: nowrap;
  padding: 3px 9px;
  font-size: 11.5px;
  line-height: 1.4;
  border-radius: 999px;
  background: #edf4f0;
  color: #103f3b;
  border: 1px solid #c8d5ce;
}

.copilot-pill:hover:not(:disabled) {
  background: #dceae4;
  border-color: #419387;
  filter: none;
}

.copilot-messages {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: #f5f5ef;
}

.copilot-msg {
  max-width: 92%;
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.copilot-msg-text {
  margin: 0;
  white-space: pre-wrap;
  color: inherit;
  font-size: inherit;
}

.copilot-msg-assistant {
  align-self: flex-start;
  background: #ffffff;
  color: #163a37;
  border: 1px solid #dce6e0;
  border-bottom-left-radius: 4px;
}

.copilot-msg-user {
  align-self: flex-end;
  background: #14635c;
  color: #ffffff;
  border-bottom-right-radius: 4px;
}

.copilot-msg-error {
  background: #fdf4ed;
  border-color: #e7b589;
  color: #8f4714;
}

.copilot-applied-badge {
  display: inline-block;
  margin-top: 8px;
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 700;
  border-radius: 999px;
  background: #edf4f0;
  color: #14635c;
  border: 1px solid #a6cfc5;
}

.copilot-switch-btn {
  display: inline-block;
  margin-top: 8px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 600;
  border-radius: 7px;
  background: #dc8a44;
  color: #ffffff;
  border: none;
}

.copilot-switch-btn:hover:not(:disabled) {
  background: #c57632;
  filter: none;
}

.copilot-thinking {
  color: #536864;
  font-style: italic;
}

.copilot-composer {
  padding: 10px 12px 12px;
  background: #ffffff;
  border-top: 1px solid #d6e4de;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.copilot-input {
  width: 100%;
  min-height: 54px;
  max-height: 120px;
  resize: vertical;
  padding: 8px 10px;
  font-size: 13px;
  line-height: 1.45;
  border: 1px solid #c8d5ce;
  border-radius: 9px;
  color: #163a37;
  background: #f9faf6;
}

.copilot-input:focus {
  outline: 2px solid #288378;
  outline-offset: 1px;
  background: #ffffff;
}

.copilot-composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.copilot-hint {
  font-size: 11px;
  color: #536864;
}

.copilot-send-btn {
  padding: 6px 14px;
  font-size: 13px;
  font-weight: 600;
  border-radius: 8px;
  background: #14635c;
  color: #ffffff;
  border: none;
}

.copilot-send-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
