import RUN from "./ai-run.json";
import type { Ev, Layout } from "./observer";

/**
 * v2 — everyone gets one of a few fixed sets of puzzles: exactly the ones an AI has already solved
 * (ai-run.json), so that its hand can be laid over yours, tile for tile.
 * A wrong answer brings the same puzzle back; "Try again" moves on to the next set.
 */
export const SEEDS = [
  { grid: 11021, text: 11042, slide: 11063, rotate: 11084 },
  { grid: 22017, text: 22038, slide: 22059, rotate: 22080 },
  { grid: 33013, text: 33034, slide: 33055, rotate: 33076 },
];
let set = Math.floor(Math.random() * SEEDS.length);
export const seeds = () => SEEDS[set];
export const nextSet = () => { set = (set + 1) % SEEDS.length; };
/** for recording: choose the set by hand */
export const chooseSet = (n: number) => { set = n % SEEDS.length; };

export interface AiRun {
  results: { id: string; params: { k: string; v: number }[] }[];
  trail: { layout: Layout | null; events: Ev[]; lead: number }[]; // lead: ms it looked at the check before moving
}
const AI = RUN as unknown as { name: string; date: string; runs: (AiRun | null)[] };
export const AI_NAME = AI.name;
/** the AI's recorded run of the puzzles on screen now */
export const aiRun = (): AiRun | null => AI.runs[set] ?? null;
/** which set is on screen, and the AI's run of any set (for moves left by others) */
export const setNo = () => set;
export const runOf = (n: number): AiRun | null => AI.runs[n] ?? null;
