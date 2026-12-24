<script setup>
import Bars from "../charts/Bars.vue";
const { d } = defineProps(["d"]);
const f = d.funnel;
</script>
<template>
  <template v-if="f">
    <div class="metrics">
      <article
        v-for="[label, n] in [
          ['失敗提交', f.failed],
          ['有後續重試', f.retried],
          ['無重試，已排除', f.excluded],
          ['下次全通過', f.rows.reduce((a, b) => a + b.won, 0)],
        ]"
      >
        {{ label }}<b>{{ n.toLocaleString() }}</b>
      </article>
    </div>
  </template>
  <section>
    <h2>查看評測後的下次通過率</h2>
    <template v-if="d.feedback.length">
      <p>
        從失敗提交時間起，至同人同配題下一次提交前，查看同筆評測至少一次即計為有查看。分母為各組有重試的失敗事件數，分子為下次全通過的事件數。
      </p>
      <Bars
        :rows="
          f
            ? f.rows
                .filter((r) => r.n)
                .map((r) => [r.label, r.rate, r.won + ' / ' + r.n + ' 次'])
            : d.feedback.map(([k, n, v]) => [k, v, n + ' 次'])
        "
      />
      <b v-if="d.feedback.length === 2"
        >兩組顯示值相差
        {{ Math.abs(d.feedback[0][2] - d.feedback[1][2]).toFixed(1) }}
        個百分點</b
      ><b v-else>僅有一組可用，無法比較。</b>
      <p>
        <span v-if="f?.rows.length === 2"
          >若以未四捨五入的比例計算，差距為
          {{
            (
              100 *
              Math.abs(
                f.rows[0].won / f.rows[0].n - f.rows[1].won / f.rows[1].n,
              )
            ).toFixed(2)
          }}
          個百分點。</span
        >同一學生可貢獻多筆事件。無查看紀錄可能是漏記，兩組差異只描述關聯，不能推論查看造成改善。
      </p>
    </template>
    <p v-else>本學年未提供可比較的查看紀錄。</p>
  </section>
</template>
