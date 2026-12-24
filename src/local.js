import { ref } from "vue";
import { hasSavedDataset, clearDataset } from "./idb.js";
export const offline = ref(false),
  message = ref(""),
  busy = ref(false),
  persisted = ref(false);
let worker,
  sequence = 0;
const pending = new Map();
export function localQuery(path, body, signal) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    signal?.addEventListener(
      "abort",
      () => {
        pending.delete(id);
        reject(new Error("已取消"));
      },
      { once: true },
    );
    worker.postMessage({ path, body, id });
  });
}
export function cancelImport() {
  worker?.terminate();
  worker = null;
  busy.value = false;
  message.value = "";
}
export async function clearLocalData() {
  worker?.terminate();
  worker = null;
  offline.value = false;
  busy.value = false;
  persisted.value = false;
  message.value = "";
  await clearDataset();
}
function attachWorker(start, onFail) {
  worker = new Worker(new URL("./process.worker.js", import.meta.url), {
    type: "module",
  });
  worker.onerror = () => onFail("請使用新版桌面瀏覽器，並確認檔案大小。");
  worker.onmessage = ({ data: d }) => {
    if (d.id) {
      const task = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) task?.reject(new Error(d.error));
      else task?.resolve(d.result);
      return;
    }
    if (d.error) return onFail(d.error);
    if (d.empty) {
      cancelImport();
      return;
    }
    if (d.progress) message.value = d.progress + "…";
    if (d.ready) {
      busy.value = false;
      offline.value = true;
      persisted.value = Boolean(d.restored || d.saved);
      const count = d.ready.reduce((s, r) => s + r.n, 0).toLocaleString();
      const prefix = d.restored
        ? "已從 IndexedDB 還原"
        : d.saved
          ? "本機分析完成（已保存）"
          : "本機分析完成";
      message.value = `${prefix} · ${d.ready.length} 學年 · ${count} 次提交`;
      start(d.ready);
    }
  };
}
export async function restoreDataset(start) {
  if (busy.value || offline.value) return false;
  const exists = await hasSavedDataset();
  if (!exists) return false;
  busy.value = true;
  message.value = "從 IndexedDB 還原上次匯入的資料…";
  attachWorker(start, () => {
    cancelImport();
  });
  worker.postMessage({ hydrate: true });
  return true;
}
export function loadFiles(input, start) {
  const list = Array.from(input || []).filter(Boolean);
  if (!list.length || busy.value || offline.value) return;
  const zip =
    list.length === 1 && list[0].name?.toLowerCase().endsWith(".zip")
      ? list[0]
      : null;
  const csvs = zip
    ? []
    : list.filter((f) => f.name?.toLowerCase().endsWith(".csv"));
  if (!zip && !csvs.length) {
    message.value = "請拖放或選擇 .zip 壓縮檔，或原始 .csv 檔案。";
    return;
  }
  busy.value = true;
  message.value = zip ? "讀取 ZIP 中…" : `讀取 ${csvs.length} 個 CSV 中…`;
  attachWorker(start, (error) => {
    cancelImport();
    message.value = "匯入失敗。" + error;
  });
  worker.postMessage(zip ? { file: zip } : { files: csvs });
}
export function loadZip(file, start) {
  return loadFiles(file ? [file] : [], start);
}
