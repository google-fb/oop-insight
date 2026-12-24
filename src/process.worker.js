import { analyze } from "./raw.js";
import { engine } from "./engine.js";
import { saveDataset, loadDataset } from "./idb.js";
let local;
self.onmessage = async ({ data: { file, files, hydrate, id, path, body } }) => {
  try {
    if (hydrate) {
      const record = await loadDataset();
      if (!record?.reports || !record?.detail) {
        postMessage({ empty: true });
        return;
      }
      local = engine({ reports: record.reports, detail: record.detail });
      postMessage({ ready: local.trend, restored: true, savedAt: record.savedAt });
      return;
    }
    if (file || files) {
      const parsed = await analyze(files ?? file, (progress) =>
        postMessage({ progress }),
      );
      local = engine(parsed);
      let saved = false;
      try {
        postMessage({ progress: "儲存至瀏覽器 IndexedDB" });
        await saveDataset({
          reports: parsed.reports,
          detail: parsed.detail,
          trend: local.trend,
          savedAt: Date.now(),
        });
        saved = true;
      } catch {
        saved = false;
      }
      postMessage({ ready: local.trend, saved });
      return;
    }
    const [route, query] = path.split("?");
    const [type, y, code] = route.split("/");
    if (body?.mode === "gemini") throw Error("本機資料模式禁止外部傳送。");
    const result = body
      ? local.prepare(body)
      : local.read(
          type,
          y,
          code,
          Object.fromEntries(new URLSearchParams(query)),
        );
    postMessage({ id, result });
  } catch (e) {
    postMessage({ id, error: e.message || "無法解析此檔案。" });
  }
};
