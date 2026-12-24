import { ref } from "vue";

const KEY_STORAGE = "oop_insight_gemini_key";
const MODEL_STORAGE = "oop_insight_gemini_model";
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

function readSession(name, fallback = "") {
  try {
    return typeof sessionStorage !== "undefined"
      ? sessionStorage.getItem(name) || fallback
      : fallback;
  } catch {
    return fallback;
  }
}

export const geminiKey = ref(readSession(KEY_STORAGE, ""));
export const geminiModel = ref(readSession(MODEL_STORAGE, DEFAULT_GEMINI_MODEL));
export const settingsOpen = ref(false);

export function saveSettings({ key, model }) {
  const cleanKey = String(key ?? "").trim();
  const cleanModel = String(model ?? "").trim() || DEFAULT_GEMINI_MODEL;
  geminiKey.value = cleanKey;
  geminiModel.value = cleanModel;
  try {
    if (typeof sessionStorage !== "undefined") {
      if (cleanKey) sessionStorage.setItem(KEY_STORAGE, cleanKey);
      else sessionStorage.removeItem(KEY_STORAGE);
      sessionStorage.setItem(MODEL_STORAGE, cleanModel);
    }
  } catch {
    // ignore storage errors in restricted browsing contexts
  }
}

export function clearSettings() {
  saveSettings({ key: "", model: DEFAULT_GEMINI_MODEL });
}

export function geminiHeaders() {
  const h = {};
  if (geminiKey.value) h["x-gemini-key"] = geminiKey.value;
  if (geminiModel.value) h["x-gemini-model"] = geminiModel.value;
  return h;
}
