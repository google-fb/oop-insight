<script setup>
import { offline, loadZip, busy, message, cancelImport } from "./local";
function start(trend) {
  history.replaceState(null, "", location.pathname);
  s.trend = trend;
  const next = trend.at(-1).year;
  const same = next === year.value;
  go(1, { year: next });
  if (same) s.load(next);
}
function reset() {
  location.replace(location.pathname);
}
import { watch } from "vue";
import { useReport } from "./stores/report";
import { route, go, year, switchYear } from "./route";
import Overview from "./views/Overview.vue";
import Students from "./views/Students.vue";
import Tasks from "./views/Tasks.vue";
import Sequence from "./views/Sequence.vue";
import Groups from "./views/Groups.vue";
import Feedback from "./views/Feedback.vue";
import Assistant from "./views/Assistant.vue";
const s = useReport(),
  pages = [Overview, Students, Tasks, Sequence, Groups, Feedback, Assistant];
const names = [
  "全班學習儀表板",
  "學生學習歷程",
  "題目難度分析",
  "錯誤序列分析",
  "學習行為分群",
  "評測回饋分析",
  "AI 教學助理",
];
watch(year, (y) => s.load(y), { immediate: true });
watch(
  () => route.page,
  (i) => (document.title = names[i - 1] + " · OOP Insight"),
  { immediate: true },
);
</script>
<template>
  <header>
    <div>
      <b class="logo">◩　OOP INSIGHT</b><small>程式設計學習歷程　/　1.2</small>
    </div>
    <select
      aria-label="學年"
      :value="s.year"
      @change="switchYear(+$event.target.value)"
    >
      <option v-for="a in [...s.trend].reverse()" :value="a.year">
        {{ a.year === 116 ? "合成示範" : a.year + " 學年度" }}
      </option>
    </select>
  </header>
  <main>
    <div class="between import">
      <div>
        <b>{{ offline ? "本機資料分析" : "合成資料展示" }}</b>
        <p aria-live="polite">
          {{ message || "可選擇課程原始 ZIP，在此分頁重新分析。" }}
        </p>
        <p v-if="offline">
          原始檔只在此分頁處理，重新整理即清除。Gemini
          已停用。瀏覽器版分群與預測採 JavaScript 重算，結果可能與 Python
          版不同。
        </p>
      </div>
      <button v-if="offline" @click="reset">清除並返回示範</button>
      <button v-else-if="busy" @click="cancelImport">取消匯入</button>
      <template v-else
        ><input
          ref="file"
          hidden
          type="file"
          accept=".zip"
          @change="
            loadZip($event.target.files[0], start);
            $event.target.value = '';
          "
        /><button @click="$refs.file.click()">匯入 Raw ZIP</button></template
      >
    </div>
    <nav aria-label="分析頁面">
      <button
        v-for="(name, i) in names"
        :class="{ on: route.page === i + 1 }"
        :aria-current="route.page === i + 1 ? 'page' : null"
        @click="go(i + 1)"
      >
        <span>F0{{ i + 1 }}</span
        >{{ name }}
      </button>
    </nav>
    <p v-if="s.error" role="alert">
      {{ s.error }} <button @click="s.load(s.year)">重試</button>
      <button @click="go(1, { year: 115 })">回到 115 學年</button>
    </p>
    <template v-else-if="s.d">
      <p v-if="!offline" role="note">
        全站均使用虛構學生與合成紀錄，分析結果僅供展示。
      </p>
      <div class="intro">
        <h1>{{ names[route.page - 1] }}</h1>
        <p>僅計有效提交，未作答配題不列入。</p>
      </div>
      <component
        :is="pages[route.page - 1]"
        :key="s.year + String(offline)"
        :d="s.d"
      />
    </template>
    <p v-else>讀取學年資料中…</p>
    <footer>
      OOP INSIGHT　 /　公開展示版　 ·　{{
        offline ? "本機資料" : "所有示範資料均為合成"
      }}
    </footer>
  </main>
</template>
