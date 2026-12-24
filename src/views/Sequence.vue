<script setup>
import { computed } from "vue";
import { resource, field, change, year } from "../route";

const { d } = defineProps(["d"]);
const reset = { source: "", target: "" },
  mode = field("mode", "all", reset),
  pid = field("pid", "", reset),
  source = field("source"),
  target = field("target");
const errors = ["編譯錯誤", "未全通過", "執行或結構錯誤"],
  targets = [...errors, "全通過", "無後續提交"];
const { data, error, retry } = resource(() => {
  const params = new URLSearchParams({ mode: mode.value });
  if (pid.value) params.set("pid", pid.value);
  if (source.value && target.value) {
    params.set("source", source.value);
    params.set("target", target.value);
  }
  return "transitions/" + year.value + "?" + params;
});
const rows = computed(() =>
  (mode.value === "first" ? errors.slice(0, 1) : errors).map((key) => {
    const cells = targets.map(
      (t) =>
        data.value.cells.find((c) => c.source === key && c.target === t)?.n ||
        0,
    );
    return { key, cells, total: cells.reduce((a, b) => a + b, 0) };
  }),
);
</script>
<template>
  <section>
    <div class="filters">
      <select v-model="mode" aria-label="序列模式">
        <option value="all">所有錯誤</option>
        <option value="first">首次提交編譯錯誤</option>
      </select>
      <select v-model="pid" aria-label="配題">
        <option value="">全班所有配題</option>
        <option v-for="r in d.topics" :value="r[0]">
          {{ r[2] }} · #{{ r[0] }}
        </option>
      </select>
    </div>
    <h2>錯誤後的下一次結果</h2>
    <p>
      每列代表同一學生在同一配題的錯誤。每格為轉移次數與該列占比，顏色越深占比越高。選取數值可查看涉及的題目。無後續提交不代表放棄。
    </p>
    <p v-if="error" role="alert">
      {{ error }} <button @click="retry++">重試</button>
    </p>
    <template v-else-if="data">
      <div class="scroll">
        <table class="matrix">
          <thead>
            <tr>
              <th>起點 ↓　下一步 →</th>
              <th v-for="t in targets">{{ t }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows">
              <td>{{ r.key }} · {{ r.total }}</td>
              <td v-if="!r.total" colspan="5">無資料</td>
              <template v-else
                ><td v-for="(n, i) in r.cells">
                  <button
                    :disabled="!n"
                    :aria-pressed="source === r.key && target === targets[i]"
                    :aria-label="r.key + '轉為' + targets[i] + ' ' + n + ' 次'"
                    :style="{
                      background:
                        'rgba(33,152,128,' +
                        (0.04 + (0.44 * n) / r.total) +
                        ')',
                    }"
                    @click="change({ source: r.key, target: targets[i] })"
                  >
                    <b>{{ n }}</b><br />{{ ((100 * n) / r.total).toFixed(1) }}%
                  </button>
                </td></template
              >
            </tr>
          </tbody>
        </table>
      </div>
      <template v-if="source && target"
        ><h3>{{ source }} → {{ target }} · {{ data.topics.length }} 道配題</h3>
        <div class="scroll">
          <button class="pill" v-for="r in data.topics" @click="pid = r.pid">
            {{ r.title }} · #{{ r.pid }}　{{ r.n }} 次
          </button>
        </div></template
      >
    </template>
    <p v-else>讀取轉移統計中…</p>
  </section>
  <section v-if="!d.details && !d.weeks">
    <h2>首次編譯錯誤的下一步 · 舊版彙總</h2>
    <p v-for="(n, k) in d.seq">{{ k }}　{{ n }} 組</p>
  </section>
</template>
<style scoped>
.matrix :is(td, th):first-child {
  position: sticky;
  left: 0;
  z-index: 1;
  background: #edf4f0;
  white-space: normal;
  min-width: 100px;
}
.matrix th:first-child {
  z-index: 2;
}
@media (max-width: 650px) {
  .matrix :is(td, th):first-child {
    min-width: 87px;
    max-width: 92px;
    font-size: 13px;
  }
}
.matrix td {
  padding: 5px;
}
.matrix button {
  color: #113b35;
  width: 100%;
  min-width: 98px;
  font-size: 14px;
  text-align: center;
}
.matrix b {
  font-size: 19px;
}
.matrix button[aria-pressed="true"] {
  outline: 2px solid #145e56;
}
.pill {
  margin: 4px;
}
</style>
