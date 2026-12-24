import { test } from "node:test";
import assert from "node:assert/strict";
import { server } from "../server/app.mjs";
import { analyze } from "../src/raw.js";
import { readFileSync } from "node:fs";
import { engine } from "../src/engine.js";
const sample = JSON.parse(
  readFileSync(new URL("../server/sample.json", import.meta.url)),
);
const { read, prepare, trend } = engine(sample);
test("cohorts reconcile", () => {
  assert.deepEqual(
    trend.map((t) => t.year),
    [113, 114, 115],
  );
  for (const { year, students, n, pairs } of trend) {
    const d = read("report", year, null, {});
    assert.equal(
      d.groups.reduce((a, g) => a + g[1], 0),
      students,
    );
    assert.equal(
      d.chapters.reduce((a, r) => a + r.pairs, 0),
      pairs,
    );
    assert.equal(sample.detail[year].events.length, n);
    for (const r of d.weeks)
      assert.equal(
        read("students", year, null, { week: r.week }).total,
        r.count,
      );
    assert.equal(
      read("transitions", year, null, {}).cells.reduce((a, b) => a + b.n, 0),
      d.funnel.failed,
    );
    assert.equal(d.funnel.failed, d.funnel.excluded + d.funnel.retried);
    assert.ok(read("history", year, "S01", {}).total);
  }
});
test("local ranking and scope", () => {
  const q = (question) => prepare({ year: 115, mode: "local", question });
  assert.equal(
    q("至少 20 人作答、首次通過率最低的三道題目").steps[0].result.length,
    3,
  );
  assert.equal(q("搜尋 Hello World 和回饋").steps.length, 2);
  assert.throws(() => q("S01 的問題"));
  assert.throws(() => q("114 學年的分群"));
});
test("invalid archive", async () => {
  await assert.rejects(analyze(new Blob(["bad"])));
});
test("server only Gemini key, mock and missing secret", async (t) => {
  delete process.env.K_SERVICE;
  delete process.env.GEMINI_API_KEY;
  const app = server(async (url, params) => {
    assert.equal(params.headers["x-goog-api-key"], "test-only");
    assert.ok(!params.body.includes("test-only"));
    assert.ok(!params.body.includes("S01"));
    return Response.json({
      candidates: [{ content: { parts: [{ text: "測試回覆" }] } }],
    });
  });
  await new Promise((r) => app.listen(0, "127.0.0.1", r));
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + app.address().port;
  const ask = () =>
    fetch(base + "/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ year: 115, mode: "gemini", question: "評測回饋" }),
    });
  assert.equal((await ask()).status, 503);
  process.env.GEMINI_API_KEY = "test-only";
  assert.equal((await (await ask()).json()).answer, "測試回覆");
  process.env.K_SERVICE = "production";
  assert.equal((await ask()).status, 403);
  assert.equal((await fetch(base + "/server/sample.json")).status, 404);
});
