import { readFileSync } from "node:fs";
import { createServer } from "node:http";
const { reports, detail } = JSON.parse(
  readFileSync(new URL("./sample.json", import.meta.url)),
);
import { engine, fail } from "../src/engine.js";
const { read, prepare, stepsFor } = engine({ reports, detail });
let budget = 20,
  reset = Date.now() + 60000;
async function ask({ year, question, mode }, call) {
  const result = prepare({ year, question, mode });
  if (mode === "local") return result;
  const { steps } = result;
  const key = process.env.GEMINI_API_KEY;
  if (!key)
    fail(
      503,
      "請在 AI Studio 的 Secrets 設定 GEMINI_API_KEY 並重新啟動，或改用本機規則。",
    );
  if (process.env.K_SERVICE && process.env.ALLOW_PUBLIC_GEMINI !== "true")
    fail(
      403,
      "公開部署預設停用付費呼叫。管理者可設定 ALLOW_PUBLIC_GEMINI=true。",
    );
  if (Date.now() >= reset) {
    budget = 20;
    reset = Date.now() + 60000;
  }
  if (budget-- <= 0) fail(429, "請稍後再試。");
  if (!steps.length)
    steps.push(...stepsFor(year, "概況、分群、回饋、題目難度"));
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const response = await call(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":generateContent",
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: "你是程式設計教師助理。僅依提供的合成統計，以繁體中文回覆。逐項引用工具名。未提供的數據請說明缺少，勿推論因果。",
            },
          ],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: JSON.stringify({ year, question, steps }) }],
          },
        ],
        generationConfig: { maxOutputTokens: 1200 },
      }),
    },
  );
  if (!response.ok)
    fail(502, "Gemini 回應 " + response.status + "，請檢查金鑰、模型及額度。");
  const answer = (await response.json()).candidates?.[0]?.content?.parts
    ?.filter((p) => !p.thought)
    .map((p) => p.text)
    .join("\n");
  if (!answer) fail(502, "Gemini 未提供文字回答。");
  return { mode, answer, steps };
}
export function server(call = fetch) {
  return createServer(async (req, res) => {
    const json = (code, x) => {
      res.writeHead(code, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(x));
    };
    try {
      const url = new URL(req.url, "http://localhost");
      const path = url.pathname;
      if (path === "/api/ask" && req.method === "POST") {
        if (!req.headers["content-type"]?.startsWith("application/json"))
          fail(415, "請使用 JSON");
        let body = "";
        req.setEncoding("utf8");
        for await (const s of req) {
          body += s;
          if (body.length > 4096) fail(413, "問題過長");
        }
        let input;
        try {
          input = JSON.parse(body);
        } catch {
          fail(400, "格式錯誤");
        }
        return json(200, await ask(input ?? {}, call));
      }
      if (req.method !== "GET" && req.method !== "HEAD")
        fail(405, "方法不支援");
      if (path.startsWith("/api/")) {
        const [, , type, y, code] = path.split("/");
        return json(
          200,
          read(type, y, code, Object.fromEntries(url.searchParams)),
        );
      }
      if (
        path !== "/" &&
        path !== "/index.html" &&
        !/^\/assets\/[\w.-]+\.(js|css)$/.test(path)
      )
        fail(404, "找不到檔案");
      const file = new URL(
        "../dist" + (path === "/" ? "/index.html" : path),
        import.meta.url,
      );
      const bytes = readFileSync(file);
      res.writeHead(200, {
        "Content-Type":
          (path.endsWith(".js")
            ? "text/javascript"
            : path.endsWith(".css")
              ? "text/css"
              : "text/html") + "; charset=utf-8",
      });
      res.end(bytes);
    } catch (e) {
      json(e.status || 500, {
        detail: e.status ? e.message : "服務暫時無法使用，請檢查連線。",
      });
    }
  });
}
