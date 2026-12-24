<script setup>
defineProps(["rows"]);
</script>
<template>
  <div v-for="[name, value, detail] in rows" class="bar">
    <div class="between">
      <span>{{ name }}</span><strong>{{ detail }}　{{ value }}%</strong>
    </div>
    <div class="track"><div :style="{ width: value + '%' }"></div></div>
  </div>
</template>
