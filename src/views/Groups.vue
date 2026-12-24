<script setup>
import { go } from "../route";
import NoHistory from "../components/NoHistory.vue";
defineProps(["d"]);
const features = [
  ["days", "活躍天數"],
  ["daily", "每日提交量"],
  ["tries", "每題嘗試次數"],
];
</script>
<template>
  <section>
    <div class="between">
      <h2>K-Means · 練習型態</h2>
      <button class="link" @click="go(1, { focus: 'deadline' })">
        首次提交距截止時間 →
      </button>
    </div>
    <p>
      將各學生的活躍天數、活躍日平均提交量、每題平均嘗試次數按學年標準化後分三群。隨機種子
      42，初始化 20
      次。通過率為群內個人的平均值，未用於分群。群號僅用於本學年，不代表能力。
    </p>
    <p role="status" v-if="d.groups.some((g) => g[1] === 1)">
      此學年有單人群。分布只反映一名學生，不能代表一般學習型態。請勿公開或與其他資料比對身分。
    </p>
    <p v-if="!d.groups.length">樣本或不同的特徵組合不足三組，無法分群。</p>
    <div v-else class="scroll">
      <table>
        <thead>
          <tr>
            <th>群組</th>
            <th>人數</th>
            <th>平均活躍天數</th>
            <th>每日提交</th>
            <th>每題嘗試</th>
            <th>平均曾通過率 %</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in d.groups">
            <td>
              <button
                v-if="d.details"
                class="link"
                @click="go(2, { group: i + 1 })"
              >
                第 {{ i + 1 }} 群 →</button
              ><span v-else>第 {{ i + 1 }} 群</span>
            </td>
            <td v-for="j in [1, 0, 2, 3, 4]">{{ r[j] }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <NoHistory v-if="!d.details" />
  </section>
  <section v-if="d.distribution?.length">
    <h2>群內分布</h2>
    <p>
      由左至右為最小值、第一四分位數、中位數、第三四分位數及最大值。綠色帶為中間
      50% 的學生，深線為中位數。每項特徵各用一個共同尺度。
    </p>
    <template v-for="[key, label] in features"
      ><h3>{{ label }}</h3>
      <div class="range" v-for="(g, i) in d.distribution">
        <b>第 {{ i + 1 }} 群</b
        ><svg viewBox="0 0 102 8" role="img" :aria-label="label + '分布'">
          <g
            :transform="
              'translate(1 0) scale(' +
              100 / Math.max(1, ...d.distribution.map((j) => j[key][4])) +
              ' 1)'
            "
          >
            <path
              :d="'M' + g[key][0] + ' 4 H' + g[key][4]"
              stroke="#84aaa3"
              stroke-width=".6"
            />
            <rect
              :x="g[key][1]"
              y="1"
              :width="g[key][3] - g[key][1]"
              height="6"
              fill="#83c7b4"
            />
            <path
              :d="'M' + g[key][2] + ' 0 V8'"
              stroke="#114c46"
              stroke-width="3"
              vector-effect="non-scaling-stroke"
            />
          </g>
        </svg>
        <span>{{ g[key].join("　/　") }}</span>
      </div></template
    >
  </section>
</template>
<style scoped>
.range {
  display: grid;
  grid-template-columns: 65px 1fr 48%;
  align-items: center;
  gap: 12px;
  margin: 10px 0;
  font-size: 14px;
}
.range svg {
  width: 100%;
}
@media (max-width: 760px) {
  .range {
    grid-template-columns: 55px 1fr;
  }
  .range span {
    grid-column: 1/-1;
    font-size: 12px;
  }
}
</style>
