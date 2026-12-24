<script setup>
import { onMounted, onBeforeUnmount } from "vue";
defineProps({
  item: { type: Object, required: true },
});
const emit = defineEmits(["close"]);
function onKey(e) {
  if (e.key === "Escape") emit("close");
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>
<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div
      class="modal-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
    >
      <div class="modal-head">
        <div>
          <span class="modal-code">{{ item.code }}</span>
          <h2 id="info-modal-title">{{ item.title }} · 演算法與分析說明</h2>
        </div>
        <button
          type="button"
          class="modal-close"
          aria-label="關閉說明視窗"
          @click="emit('close')"
        >
          ×
        </button>
      </div>
      <div class="modal-body">
        <p class="modal-summary">{{ item.summary }}</p>
        <h3>使用的演算法與分析方式</h3>
        <ul class="modal-list">
          <li v-for="alg in item.algorithms" :key="alg.name">
            <b>{{ alg.name }}</b>
            <p>{{ alg.detail }}</p>
          </li>
        </ul>
        <div class="modal-meta">
          <div>
            <h4>資料範圍</h4>
            <p>{{ item.scope }}</p>
          </div>
          <div>
            <h4>限制與注意事項</h4>
            <p>{{ item.limits }}</p>
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <button type="button" @click="emit('close')">知道了</button>
      </div>
    </div>
  </div>
</template>
