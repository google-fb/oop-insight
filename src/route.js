import { reactive, computed, ref, watch } from "vue";
import { offline } from "./local";
import { api } from "./api/client";
function read() {
  const [slug, q] = location.hash.slice(1).split("?");
  return {
    page: /^F0[1-7]$/.test(slug) ? +slug[2] : 1,
    params: Object.fromEntries(new URLSearchParams(q)),
  };
}
export const route = reactive(read());
export const year = computed(() => Number(route.params.year) || 115);
function update(page, params, push) {
  const p = { year: String(year.value) };
  for (const [k, v] of Object.entries(params))
    if (v !== null && v !== undefined && v !== "") p[k] = String(v);
  const url = "#F0" + page + "?" + new URLSearchParams(p);
  if (!offline.value && url !== location.hash)
    history[push ? "pushState" : "replaceState"](null, "", url);
  Object.assign(route, { page, params: p });
  if (push) window.scrollTo(0, 0);
}
export function go(page, p = {}) {
  update(page, p, true);
}
export function change(p) {
  update(route.page, { ...route.params, ...p }, false);
}
export function field(k, initial = "", reset = {}) {
  return computed({
    get: () => route.params[k] ?? initial,
    set: (v) => change({ [k]: v, ...reset }),
  });
}
export function switchYear(y) {
  const { sort, min, view, mode, q, limit } = route.params;
  go(route.page, {
    year: y,
    sort,
    min,
    view,
    mode,
    ...(route.page === 3 ? { q, limit } : {}),
  });
}
window.addEventListener(
  "popstate",
  () => !offline.value && Object.assign(route, read()),
);
export function resource(path) {
  const data = ref(null),
    error = ref(""),
    retry = ref(0);
  watch(
    [path, retry],
    async ([url], _, cleanup) => {
      data.value = null;
      error.value = "";
      if (!url) return;
      const ctrl = new AbortController();
      cleanup(() => ctrl.abort());
      try {
        const out = await api(url, null, ctrl.signal);
        if (!ctrl.signal.aborted) data.value = out;
      } catch (e) {
        if (!ctrl.signal.aborted) error.value = e.message;
      }
    },
    { immediate: true },
  );
  return { data, error, retry };
}
