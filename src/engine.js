export function fail(status, detail) {
  throw Object.assign(new Error(detail), { status });
}
export function engine({ reports, detail }) {
  const trend = Object.entries(reports).map(
    ([year, { students, n, pairs, passed }]) => ({
      year: +year,
      students,
      n,
      pairs,
      passed,
    }),
  );

  function page(rows, q) {
    const p = Number(q.page || 1),
      n = 20;
    if (!Number.isSafeInteger(p) || p < 1) fail(422, "頁碼無效");
    return { total: rows.length, rows: rows.slice((p - 1) * n, p * n) };
  }
  function read(type, y, code, q) {
    if (type === "years") return trend;
    if (!Object.hasOwn(reports, y)) fail(404, "查無學年");
    const report = reports[y],
      { events, members, transitions } = detail[y];
    const topic = Object.fromEntries(report.topics.map((r) => [r[0], r]));
    if (type === "report") return report;
    if (type === "students") {
      const start = Date.parse(q.week),
        active = new Set(
          events
            .filter((r) => {
              const day = Date.parse(r[3].slice(0, 10));
              return day >= start && day < start + 604800000;
            })
            .map((r) => r[0]),
        );
      return page(
        members
          .map(([code, group, days, n, pairs, passed]) => ({
            code,
            group,
            days,
            n,
            pairs,
            passed,
          }))
          .filter(
            (r) =>
              r.code.includes((q.q || "").toUpperCase()) &&
              (!q.week || active.has(r.code)) &&
              (!q.group || r.group === +q.group),
          ),
        q,
      );
    }
    if (type === "history") {
      if (!members.some((r) => r[0] === code)) fail(404, "找不到學生代碼");
      const summary = new Map(),
        rows = [];
      for (const [id, pid, attempt, dt, outcome, retry_seconds] of events) {
        const [, chapter, title] = topic[pid];
        if (
          id !== code ||
          (q.pid && pid !== q.pid) ||
          (q.chapter && chapter !== q.chapter)
        )
          continue;
        const t = summary.get(pid) || {
          pid,
          title,
          chapter,
          first: outcome,
          n: 0,
          passed: false,
          first_pass: null,
        };
        t.n++;
        if (outcome === "全通過") {
          t.passed = true;
          t.first_pass ??= attempt;
        }
        summary.set(pid, t);
        if (
          (q.start && dt.slice(0, 10) < q.start) ||
          (q.end && dt.slice(0, 10) > q.end)
        )
          continue;
        rows.push({ pid, chapter, title, attempt, dt, outcome, retry_seconds });
      }
      return { ...page(rows, q), summary: [...summary.values()] };
    }
    if (type === "transitions") {
      const cells = new Map(),
        topics = new Map();
      for (const [pid, source, target, count, first] of transitions) {
        const n = q.mode === "first" ? first : count;
        if (!n || (q.pid && q.pid !== pid)) continue;
        const k = source + "/" + target;
        cells.set(k, { source, target, n: (cells.get(k)?.n || 0) + n });
        if (
          (q.source && source !== q.source) ||
          (q.target && target !== q.target)
        )
          continue;
        topics.set(pid, {
          pid,
          title: topic[pid][2],
          n: (topics.get(pid)?.n || 0) + n,
        });
      }
      return {
        cells: [...cells.values()],
        topics: [...topics.values()].sort((a, b) => b.n - a.n),
      };
    }
    fail(404, "沒有此服務");
  }
  const labels = {
    overview: "班級概況",
    sequence: "首次編譯錯誤後的結果",
    clusters: "分群（天數、人數、每日提交、每題嘗試、通過率）",
    feedback: "查看回饋與重試",
    deadline: "距截止時間",
    prediction: "預測誤差",
    trend: "歷年趨勢",
    difficulty: "首次通過率由低到高",
  };
  function stepsFor(year, text) {
    const d = reports[year],
      steps = [];
    function add(tool, result, summary, args = {}) {
      steps.push({ tool, label: labels[tool], year, result, summary, args });
    }
    if (/概|總覽|活躍/.test(text))
      add(
        "overview",
        { n: d.n, students: d.students, passed: d.passed },
        d.students + " 人共提交 " + d.n + " 次，曾通過率 " + d.passed + "%。",
      );
    if (/錯誤|編譯/.test(text))
      add(
        "sequence",
        d.seq,
        Object.entries(d.seq)
          .map(([k, n]) => k + " " + n + " 組")
          .join("、"),
      );
    if (/分群|群組/.test(text))
      add(
        "clusters",
        d.groups,
        d.groups
          .map(
            (r, i) =>
              "第 " + (i + 1) + " 群 " + r[1] + " 人，平均活躍 " + r[0] + " 天",
          )
          .join("。"),
      );
    if (/回饋|評測/.test(text))
      add(
        "feedback",
        d.funnel,
        !d.feedback.length
          ? "無可比較的查看紀錄。"
          : d.feedback
              .map(([k, n, v]) => k + " " + n + " 筆，下次通過率 " + v + "%")
              .join("。") + "。只能解讀為關聯。",
      );
    if (/截止|期限/.test(text))
      add(
        "deadline",
        d.timing,
        d.timing
          .map(([k, n, v]) => k + " " + n + " 組，曾通過率 " + v + "%")
          .join("。"),
      );
    if (/趨勢|歷年/.test(text))
      add(
        "trend",
        trend,
        trend.map((r) => r.year + " 學年 " + r.passed + "%").join("、"),
      );
    if (/預測|森林/.test(text))
      add(
        "prediction",
        d.model ?? null,
        d.model
          ? "森林 MAE " + d.model[2] + "，基準 " + d.model[3] + " 個百分點。"
          : "無較早的訓練資料。",
      );
    if (/搜尋|難|題目|通過率最低|前.*題/.test(text)) {
      const keyword = (
        text.match(
          /搜尋\s*([^，、。]+?)(?=和回饋|與回饋|前\s*[一二三四五六七八九十0-9]|至少|[，、。]|$)/,
        )?.[1] || ""
      )
        .trim()
        .replace(/[「」]/g, "");
      const minimum = Number(
        text.match(/至少\s*(\d+)\s*人/)?.[1] ?? (keyword ? 1 : 10),
      );
      const raw =
        text.match(/(\d+|[一二三四五六七八九十]+)\s*道?題/)?.[1] ?? "3";
      const limit = Number(raw) || "零一二三四五六七八九十".indexOf(raw);
      if (
        limit < 1 ||
        limit > 10 ||
        minimum < 1 ||
        (/搜尋/.test(text) && !keyword) ||
        /最多|最高|以下|最簡單/.test(text)
      )
        fail(
          422,
          "請使用「至少 20 人、首次通過率最低的 3 題」或「搜尋 Hello World」。",
        );
      const rows = d.topics
        .filter(
          (r) =>
            r[3] >= minimum &&
            [r[1], r[2], r[0]]
              .join(" ")
              .toLowerCase()
              .includes(keyword.toLowerCase()),
        )
        .sort((a, b) => a[4] - b[4] || a[0].localeCompare(b[0]))
        .slice(0, limit);
      add(
        "difficulty",
        rows,
        rows
          .map((r) => r[2] + "（" + r[3] + " 人）首次通過 " + r[4] + "%")
          .join("\n") || "查無符合題目。",
        { minimum, limit, keyword },
      );
    }
    return steps;
  }
  function prepare({ year, question, mode }) {
    if (
      !Number.isInteger(year) ||
      !Object.hasOwn(reports, year) ||
      typeof question !== "string" ||
      !question.trim() ||
      question.length > 500 ||
      !["local", "gemini"].includes(mode)
    )
      fail(422, "請確認查詢內容。");
    const text = question.normalize("NFKC");
    if (
      /S\s*\d+|個人|學號|姓名|@|錯誤率|第.{1,4}群|第.{1,4}週/i.test(text) ||
      [...text.matchAll(/(\d{3,4})\s*學年/g)].some((m) => +m[1] !== year)
    )
      fail(422, "僅查目前學年班級彙總。個人請至 F02，錯誤請至 F04。");
    const steps = stepsFor(year, text);
    if (mode === "local")
      return {
        mode,
        steps,
        answer:
          steps.map((s) => s.label + "\n" + s.summary).join("\n\n") ||
          "請試「編譯錯誤和評測回饋」或「搜尋 Hello World」。",
      };
    return { steps, text };
  }
  return { read, prepare, stepsFor, trend };
}
