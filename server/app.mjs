import { readFileSync } from "node:fs";
import { createServer } from "node:http";
const { reports, detail } = JSON.parse(
  readFileSync(new URL("./sample.json", import.meta.url)),
);
import { engine, fail } from "../src/engine.js";
import { NODE_CATALOG } from "../src/workflow/catalog.js";
import { planWorkflowLocal, validateWorkflow } from "../src/workflow/copilot.js";
const { read, prepare, stepsFor } = engine({ reports, detail });
let budget = 20,
  reset = Date.now() + 60000;
function requireGemini(headers = {}) {
  const userKey =
    typeof headers["x-gemini-key"] === "string"
      ? headers["x-gemini-key"].trim()
      : "";
  const userModel =
    typeof headers["x-gemini-model"] === "string"
      ? headers["x-gemini-model"].trim()
      : "";
  const key = userKey || process.env.GEMINI_API_KEY;
  if (!key)
    fail(
      503,
      "請點右上角齒輪設定 GEMINI_API_KEY，或在伺服器環境變數設定，或改用本機規則。",
    );
  if (
    !userKey &&
    process.env.K_SERVICE &&
    process.env.ALLOW_PUBLIC_GEMINI !== "true"
  )
    fail(
      403,
      "公開部署預設停用付費呼叫。請點右上角齒輪填入自己的 Gemini API Key，或由管理者設定 ALLOW_PUBLIC_GEMINI=true。",
    );
  if (Date.now() >= reset) {
    budget = 20;
    reset = Date.now() + 60000;
  }
  if (budget-- <= 0) fail(429, "請稍後再試。");
  return {
    key,
    model: userModel || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  };
}
async function ask({ year, question, mode }, call, headers = {}) {
  const result = prepare({ year, question, mode });
  if (mode === "local") return result;
  const { steps } = result;
  const { key, model } = requireGemini(headers);
  if (!steps.length)
    steps.push(...stepsFor(year, "概況、分群、回饋、題目難度"));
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
const COPILOT_SCHEMA = Object.fromEntries(
  Object.entries(NODE_CATALOG).map(([type, def]) => [
    type,
    {
      label: def.label,
      inputs: def.inputs,
      outputs: def.outputs,
      defaultParams: def.defaultParams,
      paramSchema: def.paramSchema,
    },
  ]),
);
async function copilot(
  { prompt, nodes = [], edges = [], mode = "local" },
  call,
  headers = {},
) {
  if (mode === "local") {
    return planWorkflowLocal(prompt, nodes, edges);
  }
  if (mode !== "gemini") fail(400, "不支援的模式");
  const { key, model } = requireGemini(headers);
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
              text:
                "你是 OOP Insight 的工作流 Copilot。請僅回傳合法 JSON 物件，不要加任何說明或 Markdown：{ \"reply\": \"繁體中文簡短說明\", \"nodes\": [ { \"id\": \"n1\", \"type\": \"節點類型\", \"params\": {} } ], \"edges\": [ { \"id\": \"e1\", \"from\": \"n1\", \"to\": \"n2\" } ] }。\n" +
                "僅能使用以下 NODE_CATALOG 定義的節點類型、輸入輸出相容連線規則與參數：\n" +
                JSON.stringify(COPILOT_SCHEMA),
            },
          ],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: JSON.stringify({
                  prompt: String(prompt ?? ""),
                  currentNodes: Array.isArray(nodes) ? nodes : [],
                  currentEdges: Array.isArray(edges) ? edges : [],
                }),
              },
            ],
          },
        ],
        generationConfig: {
          maxOutputTokens: 1600,
          responseMimeType: "application/json",
        },
      }),
    },
  );
  if (!response.ok)
    fail(502, "Gemini 回應 " + response.status + "，請檢查金鑰、模型及額度。");
  const raw = (await response.json()).candidates?.[0]?.content?.parts
    ?.filter((p) => !p.thought)
    .map((p) => p.text)
    .join("\n");
  if (!raw) fail(502, "Gemini 未提供工作流 JSON。");
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    fail(502, "Gemini 回傳的 JSON 無法解析。");
  }
  const validated = validateWorkflow(parsed?.nodes, parsed?.edges);
  return {
    mode: "gemini",
    reply:
      typeof parsed?.reply === "string" && parsed.reply.trim()
        ? parsed.reply.trim()
        : "已依指示產生並驗證工作流。",
    nodes: validated.nodes,
    edges: validated.edges,
  };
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
      if (path === "/api/copilot" && req.method === "POST") {
        if (!req.headers["content-type"]?.startsWith("application/json"))
          fail(415, "請使用 JSON");
        let body = "";
        req.setEncoding("utf8");
        for await (const s of req) {
          body += s;
          if (body.length > 16384) fail(413, "請求內容過長");
        }
        let input;
        try {
          input = JSON.parse(body);
        } catch {
          fail(400, "格式錯誤");
        }
        return json(200, await copilot(input ?? {}, call, req.headers));
      }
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
        return json(200, await ask(input ?? {}, call, req.headers));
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
