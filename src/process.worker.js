import { analyze } from "./raw.js";
import { engine } from "./engine.js";
let local;
self.onmessage = async ({ data: { file, id, path, body } }) => {
  try {
    if (file) {
      local = engine(
        await analyze(file, (progress) => postMessage({ progress })),
      );
      postMessage({ ready: local.trend });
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
