<script setup>
defineProps(["total", "page"]);
defineEmits(["set"]);
</script>
<template>
  <div class="between" v-if="total > 20 || page > 1">
    <button class="pill" :disabled="page <= 1" @click="$emit('set', page - 1)">
      上一頁</button
    >{{ page }} / {{ Math.max(1, Math.ceil(total / 20))
    }}<button
      class="pill"
      :disabled="page * 20 >= total"
      @click="$emit('set', page + 1)"
    >
      下一頁
    </button>
  </div>
</template>
