import { getEvents, getLayout } from "./observer";
import type { Recorded } from "@/components/Trace";

export const ORDER = ["checkbox", "grid", "text", "slide", "rotate"];

/** the visitor's own run, one check at a time (after the last check the page returns to phase 0: left out) */
export function yourRun(): Recorded[] {
  const all = getEvents();
  const first = all.findIndex((e) => e.p > 0);
  const end = first < 0 ? all.length : all.findIndex((e, i) => i > first && e.p === 0);
  const list = all.slice(0, end < 0 ? all.length : end);
  return ORDER.map((_, p) => ({ layout: getLayout(p), events: list.filter((e) => e.p === p) }));
}
export const seconds = (r: Recorded) => (r.events.length ? (r.events[r.events.length - 1].t - r.events[0].t) / 1000 : 0);
