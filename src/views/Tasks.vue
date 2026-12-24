<script setup>
import { computed } from "vue";
import { field, change, go, year } from "../route";
const { d } = defineProps(["d"]);
const view = field("view", "tasks"),
  q = field("q"),
  k = field("sort", "4"),
  min = field("min", "1"),
  chapter = field("chapter"),
  limit = field("limit");
const isCh = computed(() => view.value === "chapters");
const heads = computed(() =>
  isCh.value
    ? [
        "章節",
        "題數",
        "學生配題組",
        "人數",
        "首次通過 %",
        "嘗試中位數",
        "曾通過 %",
      ]
    : [
        "配題編號",
        "章節",
        "題目",
        "人數",
        "首次通過 %",
        "嘗試中位數",
        "曾通過 %",
      ],
);
const rows = computed(() => {
  const all = isCh.value
    ? (d.chapters || []).map((r) => [
        r.chapter,
        r.tasks,
        r.pairs,
        r.students,
        r.first,
        r.tries,
        r.passed,
      ])
    : d.topics;
  const out = all
    .filter(
      (r) =>
        r[3] >= Math.max(+min.value, 1) &&
        (!chapter.value || r[1] === chapter.value) &&
        (isCh.value ? r[0] : [r[1], r[2], r[0]].join(" "))
          .toLowerCase()
          .includes(q.value.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        (a[k.value] - b[k.value]) * (+k.value === 5 ? -1 : 1) ||
        (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0),
    );
  return limit.value ? out.slice(0, Math.max(1, +limit.value)) : out;
});
function show(v, c = "") {
  change({ view: v, chapter: c, q: "", min: "", limit: "", sort: "" });
}
function save() {
  const text = [heads.value, ...rows.value]
    .map((r) =>
      r
        .map(
          (x) =>
            '"' +
            String(x)
              .replace(/^\s*[=+@-]/, (m) => "'" + m)
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + text], { type: "text/csv" }),
  );
  a.download = "OOP-" + year.value + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
</script>
<template>
  <section>
    <div class="between">
      <h2>
        {{ isCh ? "章節難度" : "題目難度" }} · {{ rows.length }}
        {{ isCh ? "章" : "道配題" }}
      </h2>
      <div class="filters">
        <button class="pill" :aria-pressed="!isCh" @click="show('tasks')">
          題目</button
        ><button class="pill" :aria-pressed="isCh" @click="show('chapters')">
          章節
        </button>
      </div>
    </div>
    <p v-if="chapter">
      限定 {{ chapter }}
      <button class="link" @click="chapter = ''">移除限制</button>
    </p>
    <div class="filters">
      <input
        v-model="q"
        :placeholder="isCh ? '搜尋章節' : '搜尋題名、章節或編號'"
      />
      <label
        >至少<input
          v-model="min"
          type="number"
          min="1"
          style="width: 85px"
        />人</label
      >
      <select v-model="k" aria-label="排序">
        <option value="4">首次通過率由低到高</option>
        <option value="5">嘗試中位數由高到低</option>
        <option value="6">曾通過率由低到高</option>
      </select>
      <label
        >前<input
          v-model="limit"
          type="number"
          min="1"
          placeholder="全部"
          style="width: 94px"
        />{{ isCh ? "章" : "題" }}</label
      >
      <button :disabled="!rows.length" @click="save">匯出 CSV</button>
    </div>
    <p>
      {{
        isCh
          ? "首次通過率以學生配題組加權，人數為章內不重複學生。點章節查看全部題目。"
          : "點題名查看該配題的錯誤轉移。通過率分母只計有提交的學生。"
      }}
    </p>
    <div
      class="scroll"
      v-if="rows.length"
      :key="[view, q, k, min, chapter, limit].join('|')"
    >
      <table>
        <thead>
          <tr>
            <th v-for="h in heads">{{ h }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows">
            <td v-for="(value, i) in r">
              <button
                v-if="isCh ? i === 0 : i === 2"
                class="link"
                @click="isCh ? show('tasks', r[0]) : go(4, { pid: r[0] })"
              >
                {{ value || "未命名" }}</button><template v-else>{{
                value
              }}</template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else>
      {{
        isCh && !d.chapters
          ? "請重新建庫以產生章節統計。"
          : "查無結果，請放寬篩選條件。"
      }}
    </p>
  </section>
</template>
