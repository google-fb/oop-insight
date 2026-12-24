import { computed, ref } from "vue";

const PROVIDER_STORAGE = "oop_insight_ai_provider";
const KEY_STORAGE = "oop_insight_gemini_key";
const MODEL_STORAGE = "oop_insight_gemini_model";
const OR_KEY_STORAGE = "oop_insight_openrouter_key";
const OR_MODEL_STORAGE = "oop_insight_openrouter_model";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_OPENROUTER_MODEL = "google/gemini-2.5-flash";

function readSession(name, fallback = "") {
  try {
    return typeof sessionStorage !== "undefined"
      ? sessionStorage.getItem(name) || fallback
      : fallback;
  } catch {
    return fallback;
  }
}

function writeSession(name, value) {
  try {
    if (typeof sessionStorage === "undefined") return;
    if (value) sessionStorage.setItem(name, value);
    else sessionStorage.removeItem(name);
  } catch {
    // ignore storage errors in restricted browsing contexts
  }
}

export const aiProvider = ref(
  readSession(PROVIDER_STORAGE, "gemini") === "openrouter"
    ? "openrouter"
    : "gemini",
);
export const geminiKey = ref(readSession(KEY_STORAGE, ""));
export const geminiModel = ref(readSession(MODEL_STORAGE, DEFAULT_GEMINI_MODEL));
export const openRouterKey = ref(readSession(OR_KEY_STORAGE, ""));
export const openRouterModel = ref(
  readSession(OR_MODEL_STORAGE, DEFAULT_OPENROUTER_MODEL),
);
export const settingsOpen = ref(false);

export const hasActiveKey = computed(() =>
  aiProvider.value === "openrouter"
    ? Boolean(openRouterKey.value.trim())
    : Boolean(geminiKey.value.trim()),
);

export const activeModel = computed(() =>
  aiProvider.value === "openrouter"
    ? openRouterModel.value.trim() || DEFAULT_OPENROUTER_MODEL
    : geminiModel.value.trim() || DEFAULT_GEMINI_MODEL,
);

export const activeProviderLabel = computed(() =>
  aiProvider.value === "openrouter" ? "OpenRouter" : "Gemini",
);

export function saveSettings({
  provider,
  key,
  model,
  orKey,
  orModel,
}) {
  if (provider === "gemini" || provider === "openrouter") {
    aiProvider.value = provider;
    writeSession(PROVIDER_STORAGE, provider);
  }
  if (key !== undefined) {
    const cleanKey = String(key ?? "").trim();
    geminiKey.value = cleanKey;
    writeSession(KEY_STORAGE, cleanKey);
  }
  if (model !== undefined) {
    const cleanModel =
      String(model ?? "").trim().replace(/^["']+|["']+$/g, "").trim() ||
      DEFAULT_GEMINI_MODEL;
    geminiModel.value = cleanModel;
    writeSession(MODEL_STORAGE, cleanModel);
  }
  if (orKey !== undefined) {
    const cleanOrKey = String(orKey ?? "").trim();
    openRouterKey.value = cleanOrKey;
    writeSession(OR_KEY_STORAGE, cleanOrKey);
  }
  if (orModel !== undefined) {
    const cleanOrModel =
      String(orModel ?? "").trim().replace(/^["']+|["']+$/g, "").trim() ||
      DEFAULT_OPENROUTER_MODEL;
    openRouterModel.value = cleanOrModel;
    writeSession(OR_MODEL_STORAGE, cleanOrModel);
  }
}

export function clearSettings(targetProvider) {
  if (targetProvider === "openrouter") {
    saveSettings({ orKey: "", orModel: DEFAULT_OPENROUTER_MODEL });
  } else if (targetProvider === "gemini") {
    saveSettings({ key: "", model: DEFAULT_GEMINI_MODEL });
  } else {
    saveSettings({
      provider: "gemini",
      key: "",
      model: DEFAULT_GEMINI_MODEL,
      orKey: "",
      orModel: DEFAULT_OPENROUTER_MODEL,
    });
  }
}

export function aiHeaders() {
  const h = { "x-ai-provider": aiProvider.value };
  if (aiProvider.value === "openrouter") {
    if (openRouterKey.value) h["x-openrouter-key"] = openRouterKey.value;
    if (openRouterModel.value) h["x-openrouter-model"] = openRouterModel.value;
  } else {
    if (geminiKey.value) h["x-gemini-key"] = geminiKey.value;
    if (geminiModel.value) h["x-gemini-model"] = geminiModel.value;
  }
  return h;
}

export const geminiHeaders = aiHeaders;
