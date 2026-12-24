<script setup>
import { computed } from "vue";
import { field, route, change, go, resource, year } from "../route";
import Pager from "../components/Pager.vue";
import NoHistory from "../components/NoHistory.vue";
const { d } = defineProps(["d"]);
const clear = {
  code: "",
  chapter: "",
  pid: "",
  start: "",
  end: "",
  page: "",
  list: "",
};
const q = field("q", "", clear),
  code = field("code"),
  group = field("group", "", clear),
  week = field("week", "", clear),
  chapter = field("chapter", "", { pid: "", page: "" }),
  pid = field("pid", "", { page: "" }),
  start = field("start", "", { page: "" }),
  end = field("end", "", { page: "" });
const list = computed(() => +route.params.list || 1),
  page = computed(() => +route.params.page || 1);
function query(params) {
  return new URLSearchParams(
    Object.entries(params).filter(([, v]) => v),
  ).toString();
}
const {
  data: people,
  error: err,
  retry: again,
} = resource(() =>
  d.details
    ? "students/" +
      year.value +
      "?" +
      query({
        q: q.value,
        group: group.value,
        week: week.value,
        page: list.value,
        size: 20,
      })
    : "",
);
const invalid = computed(
  () => start.value && end.value && start.value > end.value,
);
const {
  data: events,
  error,
  retry,
} = resource(() =>
  d.details && code.value && !invalid.value
    ? "history/" +
      year.value +
      "/" +
      encodeURIComponent(code.value) +
      "?" +
      query({
        chapter: chapter.value,
        pid: pid.value,
        start: start.value,
        end: end.value,
        page: page.value,
        size: 20,
      })
    : "",
);
const chapters = [...new Set(d.topics.map((r) => r[1]))];
function interval(s) {
  if (s == null) return "無後續提交";
  return (
    (s >= 86400 ? Math.floor(s / 86400) + " 天 " : "") +
    Math.floor((s / 3600) % 24) +
    " 時 " +
    Math.floor((s / 60) % 60) +
    " 分 " +
    Math.floor(s % 60) +
    " 秒"
  );
}
</script>
<template>
  <section v-if="!d.details"><NoHistory /></section>
  <template v-else>
    <section>
      <div class="filters">
        <input
          v-model.trim="q"
          aria-label="搜尋學生代碼"
          placeholder="搜尋學生代碼"
        />
        <select aria-label="週次" v-model="week">
          <option value="">所有週次</option>
          <option v-for="w in d.weeks" :value="w.week">
            {{ w.week }} 起 · {{ w.count }} 人
          </option>
        </select>
        <select aria-label="群組" v-model="group">
          <option value="">所有群組</option>
          <option v-for="(_, i) in d.groups" :value="i + 1">
            第 {{ i + 1 }} 群
          </option>
        </select>
        <button class="pill" @click="go(2)">清除篩選</button>
      </div>
      <p>
        週次與群組只篩選名單。選取代碼後可查看該生的全學年紀錄。學生代碼限當學年使用。
      </p>
    </section>
    <div class="student">
      <section>
        <p v-if="err" role="alert">
          {{ err }} <button @click="again++">重試</button>
        </p>
        <template v-else-if="people">
          <h2>學生名單 · {{ people.total }} 人</h2>
          <p v-if="!people.total">沒有符合的學生。</p>
          <aside>
            <button
              v-for="r in people.rows"
              class="pill"
              :aria-pressed="code === r.code"
              @click="change({ ...clear, list, code: r.code })"
            >
              <b>{{ r.code }}</b>　{{ r.n }} 次提交<br />{{ r.days }} 天 ·
              {{ r.pairs }} 組 · 曾通過 {{ r.passed }}%
            </button>
          </aside>
          <Pager
            :page="list"
            :total="people.total"
            @set="change({ ...clear, list: $event })"
          />
        </template>
        <p v-else>載入名單中…</p>
      </section>
      <section v-if="!code">
        <h2>選取一位學生</h2>
        <p>從名單選擇代碼，再依章節、題目或日期檢視每次評測結果與重試間隔。</p>
      </section>
      <section v-else>
        <h2>{{ code }} 的解題紀錄</h2>
        <div class="filters">
          <select aria-label="章節" v-model="chapter">
            <option value="">所有章節</option>
            <option v-for="c in chapters">{{ c }}</option>
          </select>
          <select aria-label="配題" v-model="pid">
            <option value="">所有配題</option>
            <option
              v-for="r in d.topics.filter((t) => !chapter || chapter === t[1])"
              :value="r[0]"
            >
              {{ r[2] }} · #{{ r[0] }}
            </option>
          </select>
          <label>從<input type="date" v-model="start" /></label
          ><label>至<input type="date" v-model="end" /></label>
          <button
            class="pill"
            @click="
              change({ chapter: '', pid: '', start: '', end: '', page: '' })
            "
          >
            重設歷程
          </button>
        </div>
        <p v-if="invalid" role="alert">開始日期不可晚於結束日期。</p>
        <p v-else-if="error" role="alert">
          {{ error }} <button @click="retry++">重試</button>
        </p>
        <template v-else-if="events">
          <h3>提交時間軸 · {{ events.total }} 筆</h3>
          <p>日期只篩選時間軸，次序及下次重試間隔以整學年同配題計算。</p>
          <div class="scroll" v-if="events.total">
            <table>
              <thead>
                <tr>
                  <th>台北時間</th>
                  <th>題目 / 章節</th>
                  <th>第幾次</th>
                  <th>結果</th>
                  <th>至下次重試</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="e in events.rows">
                  <td>{{ e.dt.replace("T", " ") }}</td>
                  <td>
                    <button class="link" @click="pid = e.pid">
                      {{ e.title }}</button><br />{{ e.chapter }}
                  </td>
                  <td>{{ e.attempt }}</td>
                  <td>{{ e.outcome }}</td>
                  <td>{{ interval(e.retry_seconds) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else>此範圍沒有提交紀錄。</p>
          <Pager
            :total="events.total"
            :page="page"
            @set="change({ page: $event })"
          />
          <h3>逐題摘要 · 全學年</h3>
          <div class="scroll" v-if="events.summary.length">
            <table>
              <thead>
                <tr>
                  <th>題目</th>
                  <th>首次結果</th>
                  <th>首次通過次序</th>
                  <th>曾通過</th>
                  <th>重試次數</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in events.summary">
                  <td>
                    <button class="link" @click="pid = r.pid">
                      {{ r.title }} · #{{ r.pid }}
                    </button>
                  </td>
                  <td>{{ r.first }}</td>
                  <td>{{ r.first_pass ?? "—" }}</td>
                  <td>{{ r.passed ? "是" : "否" }}</td>
                  <td>{{ r.n - 1 }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else>此配題尚無提交。</p>
        </template>
        <p v-else>載入歷程中…</p>
      </section>
    </div></template
  >
</template>
