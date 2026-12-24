<script setup>
import { ref, onMounted, onBeforeUnmount } from "vue";
import {
  geminiKey,
  geminiModel,
  DEFAULT_GEMINI_MODEL,
  saveSettings,
  clearSettings,
} from "../settings";

const emit = defineEmits(["close"]);

const draftKey = ref(geminiKey.value);
const draftModel = ref(geminiModel.value || DEFAULT_GEMINI_MODEL);
const showKey = ref(false);
const saved = ref(false);

const modelPresets = [
  { value: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite（預設／快速）" },
  { value: "gemini-2.5-flash", label: "gemini-2.5-flash（均衡）" },
  { value: "gemini-2.5-pro", label: "gemini-2.5-pro（高階推理）" },
];

function onSave() {
  saveSettings({ key: draftKey.value, model: draftModel.value });
  saved.value = true;
  setTimeout(() => {
    saved.value = false;
    emit("close");
  }, 500);
}

function onClear() {
  draftKey.value = "";
  draftModel.value = DEFAULT_GEMINI_MODEL;
  clearSettings();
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
          <h2 id="settings-modal-title">系統設定 · Gemini API</h2>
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
        <p class="modal-summary">
          填寫 API Key 後即可使用右側 <b>AI 工作流助理</b>（生成／修改畫布節點）與 <b>F07 AI 教學助理</b> 的 Gemini 模式。模型名稱可直接自由輸入，或從建議清單選擇。
        </p>

        <div class="settings-form">
          <label>
            <span class="settings-label">
              Gemini API Key
              <span
                class="settings-status"
                :class="{ set: Boolean(draftKey.trim()) }"
              >
                {{ draftKey.trim() ? "已填入" : "未設定" }}
              </span>
            </span>
            <div class="settings-key-row">
              <input
                v-model="draftKey"
                :type="showKey ? 'text' : 'password'"
                placeholder="AIza..."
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
            <span class="settings-label">Gemini 模型（可自行輸入）</span>
            <input
              v-model="draftModel"
              type="text"
              list="gemini-model-presets"
              placeholder="例如 gemini-2.5-flash"
              autocomplete="off"
              spellcheck="false"
              class="settings-model-input"
            />
            <datalist id="gemini-model-presets">
              <option v-for="m in modelPresets" :key="m.value" :value="m.value">
                {{ m.label }}
              </option>
            </datalist>
          </label>
        </div>

        <div class="settings-note">
          <b>隱私與安全性說明</b>
          <p>
            金鑰僅保存在目前瀏覽器分頁的 <code>sessionStorage</code>，關閉分頁即自動清除；發送請求時僅透過 <code>x-gemini-key</code> 標頭轉發至 Gemini API，伺服器不會寫入磁碟或記錄。使用本機上傳資料（Raw ZIP / CSV）時，AI 工作流助理僅會傳送你的指令與節點結構，<b>不會上傳任何學生原始資料</b>。
          </p>
        </div>
      </div>

      <div class="modal-foot settings-foot">
        <button
          type="button"
          class="settings-clear"
          :disabled="!draftKey && !geminiKey"
          @click="onClear"
        >
          清除金鑰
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
  width: min(100%, 520px);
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
