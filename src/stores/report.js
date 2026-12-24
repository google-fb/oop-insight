let active;
import { defineStore } from "pinia";
import { api } from "../api/client";
export const useReport = defineStore("report", {
  state: () => ({ trend: [], year: 115, d: null, error: "", version: 0 }),
  actions: {
    async load(year) {
      const id = ++this.version;
      active?.abort();
      active = new AbortController();
      const signal = active.signal;
      this.year = year;
      this.d = null;
      this.error = "";
      try {
        if (!this.trend.length) this.trend = await api("years", null, signal);
        const d = await api("report/" + year, null, signal);
        if (id === this.version) this.d = d;
      } catch (e) {
        if (id === this.version) this.error = e.message;
      }
    },
  },
});
