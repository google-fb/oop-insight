<script setup>
import { switchYear } from "../route";
import { useReport } from "../stores/report";
const s = useReport();
</script>
<template>
  <div class="trend">
    <button
      v-for="r in s.trend.filter((t) => t.year !== 116)"
      :class="{ selected: r.year === s.year }"
      @click="switchYear(r.year)"
      :title="r.pairs + ' 組'"
    >
      <b>{{ r.passed }}</b><i :style="{ height: r.passed * 1.45 + 'px' }"></i
      >{{ r.year }}
    </button>
  </div>
</template>
