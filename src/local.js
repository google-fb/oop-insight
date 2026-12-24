import { ref } from "vue";
export const offline = ref(false),
  message = ref(""),
  busy = ref(false);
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
  busy.value = false;
  message.value = "";
}
export function loadZip(file, start) {
  if (!file || busy.value || offline.value) return;
  busy.value = true;
  message.value = "讀取 ZIP 中…";
  worker = new Worker(new URL("./process.worker.js", import.meta.url), {
    type: "module",
  });
  function failed(error) {
    cancelImport();
    message.value = "匯入失敗。" + error;
  }
  worker.onerror = () => failed("請使用新版桌面瀏覽器，並確認檔案大小。");
  worker.onmessage = ({ data: d }) => {
    if (d.id) {
      const task = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) task?.reject(new Error(d.error));
      else task?.resolve(d.result);
      return;
    }
    if (d.error) return failed(d.error);
    if (d.progress) message.value = d.progress + "…";
    if (d.ready) {
      busy.value = false;
      offline.value = true;
      message.value =
        "本機分析完成 · " +
        d.ready.length +
        " 學年 · " +
        d.ready.reduce((s, r) => s + r.n, 0).toLocaleString() +
        " 次提交";
      start(d.ready);
    }
  };
  worker.postMessage({ file });
}
