<script setup>
import { go, route, year } from "../route";
import { onMounted } from "vue";
import NoHistory from "../components/NoHistory.vue";
onMounted(() => {
  if (["deadline", "trend", "prediction"].includes(route.params.focus))
    document.getElementById(route.params.focus)?.scrollIntoView();
});
import Trend from "../charts/Trend.vue";
import Bars from "../charts/Bars.vue";
const { d } = defineProps(["d"]);
const total = Object.values(d.seq).reduce((x, y) => x + y, 0);
</script>
<template>
  <div class="metrics">
    <article
      v-for="[k, v, hint] in [
        ['曾通過率', d.passed + '%', '至少全通過一次的配題組占比'],
        ['活躍學生', d.students, '有提交的不重複學生'],
        ['有效提交', d.n, '納入統計的評測紀錄'],
        ['學生 × 配題', d.pairs, '同人同配題只計一次'],
      ]"
    >
      {{ k }}<b>{{ v.toLocaleString() }}</b
      ><span style="font-size: 13px">{{ hint }}</span>
    </article>
  </div>
  <section>
    <div class="between">
      <h2>每週活躍人數</h2>
      <button class="link" v-if="d.details" @click="go(2)">全學年名單 →</button>
    </div>
    <p>
      台北時間週一至週日，同一學生每週只計一次。下方為各週的週一日期。{{
        d.details ? "選取長條可查看當週名單。" : ""
      }}
    </p>
    <div class="weeks" v-if="d.weeks?.length">
      <button
        v-for="w in d.weeks"
        :disabled="!d.details || !w.count"
        @click="go(2, { week: w.week })"
        :title="w.week + ' 起 · ' + w.count + ' 人'"
      >
        <b>{{ w.count }}</b><i
          :style="{ height: (110 * w.count) / d.students + 'px' }"
        ></i
        >{{ w.week.slice(5).replace("-", "/") }}
      </button>
    </div>
    <NoHistory v-if="!d.details" />
  </section>
  <div class="cols">
    <section id="trend">
      <label>01　/　跨學年</label>
      <h2>曾通過率趨勢 · %</h2>
      <Trend />
      <p>
        每組學生與配題只要全通過一次就計入。點選長條可切換學年，各學年的配題與學生組成不同。
      </p>
    </section>
    <section>
      <label>02　/　錯誤序列</label>
      <h2>首次提交編譯失敗之後</h2>
      <Bars
        :rows="
          Object.entries(d.seq).map(([k, v]) => [
            k,
            ((100 * v) / total).toFixed(1),
            v + ' 組',
          ])
        "
      />
      <p>
        <button class="link" @click="go(4, { mode: 'first' })">
          查看轉移矩陣 →
        </button>
        共 {{ total }} 組，觀察同人同配題的下一次提交。無紀錄不能解讀為放棄。
      </p>
    </section>
  </div>
  <section id="deadline">
    <h2>首次提交距截止時間</h2>
    <p>學年內有效期限 {{ d.timing_counts.in_year.toLocaleString() }} 組</p>
    <Bars :rows="d.timing.map(([k, n, v]) => [k, v, n + ' 組'])" /><b
      v-if="d.timing.length < 2"
      >組別不足，無法比較。</b
    >
    <p>
      另列跨學年
      {{ d.timing_counts.cross_year.toLocaleString() }} 組、無有效期限
      {{ d.timing_counts.missing.toLocaleString() }}
      組，均未納入比較。圖中顯示各組曾通過率。首次提交時間不代表開始作答時間。
    </p>
  </section>
  <section id="prediction">
    <label>03　/　學習成效預測</label>
    <h2>前四週能預測後續表現嗎？</h2>
    <template v-if="d.model"
      ><h3>
        隨機森林 {{ d.model[2] }}　／　平均值基準 {{ d.model[3] }} 百分點
      </h3>
      <b>{{
        d.model[2] >= d.model[3]
          ? "隨機森林未優於基準。"
          : "本次測試的隨機森林誤差較低。"
      }}</b>
      <p>
        訓練 {{ d.model[0] }} 人次，測試
        {{ d.model[1] }} 人。僅供班級研究，不做個人預警。以該學年首筆提交當日起
        28 天的活動預測後續新配題曾通過率。平均絕對誤差 MAE 越低越好。
      </p></template
    >
    <p v-else>
      {{
        year === 116
          ? "示範資料不進行預測。"
          : "沒有更早學年可供訓練或缺少測試樣本。"
      }}
    </p>
  </section>
</template>
