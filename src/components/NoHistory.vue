<script setup>
import { useReport } from "../stores/report";
import { go, route } from "../route";
const s = useReport();
</script>
<template>
  <p role="status">
    此學年只有彙總資料。查看學生明細需要重新建庫，請依 README
    使用已授權的課程資料。
    <button
      class="link"
      v-if="s.trend.some((a) => a.year === 116)"
      @click="go(route.page, { year: 116 })"
    >
      改用合成示範資料 →
    </button>
  </p>
</template>
