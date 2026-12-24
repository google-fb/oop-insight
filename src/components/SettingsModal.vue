<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import {
  aiProvider,
  geminiKey,
  geminiModel,
  openRouterKey,
  openRouterModel,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENROUTER_MODEL,
  saveSettings,
  clearSettings,
} from "../settings";

const emit = defineEmits(["close"]);

const draftProvider = ref(aiProvider.value);
const draftGeminiKey = ref(geminiKey.value);
const draftGeminiModel = ref(geminiModel.value || DEFAULT_GEMINI_MODEL);
const draftOrKey = ref(openRouterKey.value);
const draftOrModel = ref(openRouterModel.value || DEFAULT_OPENROUTER_MODEL);
const showKey = ref(false);
const saved = ref(false);
const testing = ref(false);
const testResult = ref(null); // { ok: boolean, text: string }

const geminiPresets = [
  { value: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite（預設／快速）" },
  { value: "gemini-helium", label: "gemini-helium" },
  { value: "gemini-2.5-flash", label: "gemini-2.5-flash（均衡）" },
  { value: "gemini-2.5-pro", label: "gemini-2.5-pro（高階推理）" },
];

const openRouterPresets = [
  { value: "google/gemini-2.5-flash", label: "google/gemini-2.5-flash（預設）" },
  { value: "google/gemini-3.5-flash-lite", label: "google/gemini-3.5-flash-lite" },
  { value: "google/gemini-helium", label: "google/gemini-helium" },
  { value: "openai/gpt-4o-mini", label: "openai/gpt-4o-mini" },
  { value: "anthropic/claude-sonnet-4", label: "anthropic/claude-sonnet-4" },
  { value: "meta-llama/llama-3.3-70b-instruct:free", label: "llama-3.3-70b-instruct:free" },
];

const isOpenRouter = computed(() => draftProvider.value === "openrouter");
const currentKey = computed({
  get: () => (isOpenRouter.value ? draftOrKey.value : draftGeminiKey.value),
  set: (v) => {
    if (isOpenRouter.value) draftOrKey.value = v;
    else draftGeminiKey.value = v;
  },
});
const currentModel = computed({
  get: () => (isOpenRouter.value ? draftOrModel.value : draftGeminiModel.value),
  set: (v) => {
    if (isOpenRouter.value) draftOrModel.value = v;
    else draftGeminiModel.value = v;
  },
});
const currentPresets = computed(() =>
  isOpenRouter.value ? openRouterPresets : geminiPresets,
);
const canClear = computed(() =>
  isOpenRouter.value
    ? Boolean(draftOrKey.value || openRouterKey.value)
    : Boolean(draftGeminiKey.value || geminiKey.value),
);

function switchProvider(next) {
  draftProvider.value = next;
  showKey.value = false;
  testResult.value = null;
}

async function onTest() {
  const key = currentKey.value.trim();
  const model =
    currentModel.value.trim().replace(/^["']+|["']+$/g, "").trim() ||
    (isOpenRouter.value ? DEFAULT_OPENROUTER_MODEL : DEFAULT_GEMINI_MODEL);
  if (!key) {
    testResult.value = {
      ok: false,
      text: `請先輸入 ${isOpenRouter.value ? "OpenRouter" : "Gemini"} API Key 再測試。`,
    };
    return;
  }
  testing.value = true;
  testResult.value = null;
  try {
    const headers = {
      "Content-Type": "application/json",
      "x-ai-provider": draftProvider.value,
    };
    if (isOpenRouter.value) {
      headers["x-openrouter-key"] = key;
      headers["x-openrouter-model"] = model;
    } else {
      headers["x-gemini-key"] = key;
      headers["x-gemini-model"] = model;
    }
    const res = await fetch("/api/ai-test", {
      method: "POST",
      headers,
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      testResult.value = {
        ok: true,
        text: data.message || `連線成功（${model}）`,
      };
    } else {
      testResult.value = {
        ok: false,
        text: data?.detail || `測試失敗（HTTP ${res.status}）`,
      };
    }
  } catch (err) {
    testResult.value = {
      ok: false,
      text: err?.message || "連線測試發生錯誤，請檢查網路狀態。",
    };
  } finally {
    testing.value = false;
  }
}

function onSave() {
  saveSettings({
    provider: draftProvider.value,
    key: draftGeminiKey.value,
    model: draftGeminiModel.value,
    orKey: draftOrKey.value,
    orModel: draftOrModel.value,
  });
  saved.value = true;
  setTimeout(() => {
    saved.value = false;
    emit("close");
  }, 450);
}

function onClear() {
  if (isOpenRouter.value) {
    draftOrKey.value = "";
    draftOrModel.value = DEFAULT_OPENROUTER_MODEL;
    clearSettings("openrouter");
  } else {
    draftGeminiKey.value = "";
    draftGeminiModel.value = DEFAULT_GEMINI_MODEL;
    clearSettings("gemini");
  }
  testResult.value = null;
  saved.value = false;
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
      class="modal-card settings-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div class="modal-head">
        <div>
          <span class="modal-code">SETTINGS</span>
          <h2 id="settings-modal-title">系統設定 · AI API</h2>
        </div>
        <button
          type="button"
          class="modal-close"
          aria-label="關閉設定視窗"
          @click="emit('close')"
        >
          ×
        </button>
      </div>

      <div class="modal-body">
        <div class="provider-tabs" role="tablist" aria-label="AI 服務商">
          <button
            type="button"
            role="tab"
            :aria-selected="!isOpenRouter"
            class="provider-tab"
            :class="{ on: !isOpenRouter }"
            @click="switchProvider('gemini')"
          >
            Gemini API
            <span v-if="draftGeminiKey.trim()" class="provider-dot"></span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="isOpenRouter"
            class="provider-tab"
            :class="{ on: isOpenRouter }"
            @click="switchProvider('openrouter')"
          >
            OpenRouter
            <span v-if="draftOrKey.trim()" class="provider-dot"></span>
          </button>
        </div>

        <p class="modal-summary">
          目前選用 <strong>{{ isOpenRouter ? "OpenRouter" : "Gemini API" }}</strong>。填寫 API Key 後按「儲存設定」，右側 <strong>AI 工作流助理</strong> 就會使用此服務商；模型名稱可直接自由輸入，也可先按「測試連線」。
        </p>

        <div class="settings-form">
          <label>
            <span class="settings-label">
              {{ isOpenRouter ? "OpenRouter API Key" : "Gemini API Key" }}
              <span
                class="settings-status"
                :class="{ set: Boolean(currentKey.trim()) }"
              >
                {{ currentKey.trim() ? "已填入" : "未設定" }}
              </span>
            </span>
            <div class="settings-key-row">
              <input
                v-model="currentKey"
                :type="showKey ? 'text' : 'password'"
                :placeholder="isOpenRouter ? 'sk-or-v1-...' : 'AIza...'"
                autocomplete="off"
                spellcheck="false"
              />
              <button
                type="button"
                class="settings-toggle"
                @click="showKey = !showKey"
              >
                {{ showKey ? "隱藏" : "顯示" }}
              </button>
            </div>
          </label>

          <label>
            <span class="settings-label">
              {{ isOpenRouter ? "OpenRouter 模型（可自行輸入）" : "Gemini 模型（可自行輸入）" }}
            </span>
            <div class="settings-key-row">
              <input
                v-model="currentModel"
                type="text"
                :list="isOpenRouter ? 'openrouter-model-presets' : 'gemini-model-presets'"
                :placeholder="isOpenRouter ? '例如 google/gemini-2.5-flash' : '例如 gemini-2.5-flash'"
                autocomplete="off"
                spellcheck="false"
                class="settings-model-input"
              />
              <button
                type="button"
                class="settings-test-btn"
                :disabled="testing || !currentKey.trim()"
                @click="onTest"
              >
                {{ testing ? "測試中…" : "測試連線" }}
              </button>
            </div>
            <datalist :id="isOpenRouter ? 'openrouter-model-presets' : 'gemini-model-presets'">
              <option v-for="m in currentPresets" :key="m.value" :value="m.value">
                {{ m.label }}
              </option>
            </datalist>
          </label>

          <div
            v-if="testResult"
            class="settings-test-result"
            :class="{ ok: testResult.ok, err: !testResult.ok }"
            role="status"
          >
            {{ testResult.ok ? "✓ " : "✕ " }}{{ testResult.text }}
          </div>
        </div>

        <div class="settings-note">
          <b>隱私與安全性說明</b>
          <p>
            金鑰僅保存在目前瀏覽器分頁的 <code>sessionStorage</code>，關閉分頁即自動清除；請求僅透過 <code>x-gemini-key</code> / <code>x-openrouter-key</code> 標頭轉發，伺服器不會寫入磁碟或記錄。使用本機 Raw 資料時，AI 工作流助理僅傳送指令與節點結構，<strong>不會上傳任何學生原始資料</strong>。
          </p>
        </div>
      </div>

      <div class="modal-foot settings-foot">
        <button
          type="button"
          class="settings-clear"
          :disabled="!canClear"
          @click="onClear"
        >
          清除此金鑰
        </button>
        <div class="settings-foot-right">
          <button type="button" class="settings-cancel" @click="emit('close')">
            取消
          </button>
          <button type="button" @click="onSave">
            {{ saved ? "已儲存 ✓" : "儲存設定" }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.settings-modal {
  width: min(100%, 540px);
}
.provider-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  padding: 4px;
  margin-bottom: 14px;
  border-radius: 10px;
  background: #edf4f0;
  border: 1px solid #d4e3db;
}
.provider-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 12px;
  font-size: 13px;
  font-weight: 700;
  border-radius: 8px;
  background: transparent;
  color: #4f6662;
  border: none;
}
.provider-tab:hover {
  background: #dce8e1;
  filter: none;
}
.provider-tab.on {
  background: #fff;
  color: #103f3b;
  box-shadow: 0 2px 6px rgba(16, 63, 59, 0.1);
}
.provider-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #16a34a;
}
.settings-form {
  display: grid;
  gap: 14px;
  margin-bottom: 16px;
}
.settings-form label {
  display: grid;
  gap: 6px;
}
.settings-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 700;
  color: #163a37;
  letter-spacing: 0.02em;
}
.settings-status {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: #edf4f0;
  color: #56706d;
}
.settings-status.set {
  background: #d7efe6;
  color: #10574f;
}
.settings-key-row {
  display: flex;
  gap: 6px;
}
.settings-key-row input,
.settings-model-input {
  flex: 1;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
}
.settings-toggle {
  flex-shrink: 0;
  padding: 8px 12px;
  font-size: 12.5px;
  background: #edf4f0;
  color: #103f3b;
  border: 1px solid #c8d5ce;
}
.settings-toggle:hover {
  background: #dce8e1;
  filter: none;
}
.settings-test-btn {
  flex-shrink: 0;
  padding: 8px 12px;
  font-size: 12.5px;
  font-weight: 600;
  background: #14635c;
  color: #fff;
  border: none;
  white-space: nowrap;
}
.settings-test-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.settings-test-result {
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 12.5px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.settings-test-result.ok {
  background: #e6f6ee;
  border: 1px solid #9bd8bc;
  color: #10574f;
}
.settings-test-result.err {
  background: #fdf2f0;
  border: 1px solid #eabcb6;
  color: #a93226;
}
.settings-note {
  padding: 12px 14px;
  border-radius: 10px;
  background: #f5f7f3;
  border: 1px solid #e2e6df;
  border-left: 4px solid #288378;
}
.settings-note b {
  display: block;
  font-size: 13px;
  color: #103f3b;
  margin-bottom: 4px;
}
.settings-note p {
  margin: 0;
  font-size: 12.5px;
  color: #4f6662;
  line-height: 1.5;
}
.settings-note code {
  font-size: 12px;
  padding: 1px 4px;
  border-radius: 4px;
  background: #e6eee9;
  color: #103f3b;
}
.settings-foot {
  justify-content: space-between;
  gap: 8px;
}
.settings-foot-right {
  display: flex;
  gap: 8px;
}
.settings-clear {
  background: #fdf2f0;
  color: #a93226;
  border: 1px solid #e8cbc7;
}
.settings-clear:hover:not(:disabled) {
  background: #fae2de;
  filter: none;
}
.settings-cancel {
  background: #edf4f0;
  color: #163a37;
  border: 1px solid #c8d5ce;
}
.settings-cancel:hover {
  background: #dce8e1;
  filter: none;
}
</style>
