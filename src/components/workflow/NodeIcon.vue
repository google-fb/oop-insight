<script setup>
defineProps({
  type: { type: String, required: true },
  size: { type: Number, default: 16 },
  color: { type: String, default: "currentColor" },
});
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    :stroke="color"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    style="flex-shrink: 0"
  >
    <!-- dataset: database cylinder -->
    <template v-if="type === 'dataset'">
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
      <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
    </template>

    <!-- filter_tasks: funnel -->
    <template v-else-if="type === 'filter_tasks'">
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </template>

    <!-- stats_overview: activity / pulse -->
    <template v-else-if="type === 'stats_overview'">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </template>

    <!-- difficulty: gauge / speedometer -->
    <template v-else-if="type === 'difficulty'">
      <path d="M12 14l4-4" />
      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
    </template>

    <!-- transitions: git branch / arrows -->
    <template v-else-if="type === 'transitions'">
      <circle cx="6" cy="6" r="3" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="12" cy="18" r="3" />
      <path d="M6 9v3a3 3 0 0 0 3 3h3" />
      <path d="M18 9v3a3 3 0 0 1-3 3h-3" />
    </template>

    <!-- kmeans: cluster circles -->
    <template v-else-if="type === 'kmeans'">
      <circle cx="7" cy="8" r="3" />
      <circle cx="17" cy="8" r="2.5" />
      <circle cx="12" cy="17" r="3" />
      <line x1="9.5" y1="9.8" x2="10.5" y2="14.5" />
      <line x1="15.2" y1="10" x2="13.5" y2="14.5" />
    </template>

    <!-- feedback: message square check -->
    <template v-else-if="type === 'feedback'">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <path d="M9 10l2 2 4-4" />
    </template>

    <!-- forest: decision tree / pine -->
    <template v-else-if="type === 'forest'">
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <rect x="3" y="16" width="6" height="4" rx="1" />
      <rect x="15" y="16" width="6" height="4" rx="1" />
      <path d="M12 7v4M6 16v-3a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3" />
    </template>

    <!-- chart_bar -->
    <template v-else-if="type === 'chart_bar'">
      <line x1="4" y1="20" x2="20" y2="20" />
      <rect x="6" y="11" width="3" height="9" rx="0.5" />
      <rect x="11" y="6" width="3" height="14" rx="0.5" />
      <rect x="16" y="14" width="3" height="6" rx="0.5" />
    </template>

    <!-- chart_line -->
    <template v-else-if="type === 'chart_line'">
      <path d="M3 3v18h18" />
      <polyline points="7 15 11 10 15 13 20 7" />
    </template>

    <!-- chart_scatter -->
    <template v-else-if="type === 'chart_scatter'">
      <path d="M3 3v18h18" />
      <circle cx="8" cy="14" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="11" cy="9" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="18" cy="7" r="1.5" fill="currentColor" stroke="none" />
    </template>

    <!-- chart_heatmap -->
    <template v-else-if="type === 'chart_heatmap'">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="3" y1="15" x2="21" y2="15" />
      <line x1="9" y1="3" x2="9" y2="21" />
      <line x1="15" y1="3" x2="15" y2="21" />
    </template>

    <!-- chart_sankey -->
    <template v-else-if="type === 'chart_sankey'">
      <rect x="3" y="4" width="3" height="16" rx="0.5" />
      <rect x="18" y="4" width="3" height="6" rx="0.5" />
      <rect x="18" y="13" width="3" height="7" rx="0.5" />
      <path d="M6 7c6 0 6 0 12 0" />
      <path d="M6 15c6 0 6 1.5 12 1.5" />
      <path d="M6 11c6 0 6 4 12 4" />
    </template>

    <!-- chart_box -->
    <template v-else-if="type === 'chart_box'">
      <line x1="8" y1="4" x2="8" y2="8" />
      <rect x="5" y="8" width="6" height="8" rx="1" />
      <line x1="5" y1="12" x2="11" y2="12" />
      <line x1="8" y1="16" x2="8" y2="20" />
      <line x1="17" y1="6" x2="17" y2="10" />
      <rect x="14" y="10" width="6" height="6" rx="1" />
      <line x1="14" y1="13" x2="20" y2="13" />
      <line x1="17" y1="16" x2="17" y2="19" />
    </template>

    <!-- table_view -->
    <template v-else-if="type === 'table_view'">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="3" y1="14" x2="21" y2="14" />
      <line x1="10" y1="9" x2="10" y2="20" />
    </template>

    <!-- fallback -->
    <template v-else>
      <circle cx="12" cy="12" r="8" />
    </template>
  </svg>
</template>
