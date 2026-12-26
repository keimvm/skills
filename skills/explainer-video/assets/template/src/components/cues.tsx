import { createContext, useContext } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { progress, type Ease } from "../motion";
import type { Stage } from "../timeline";

const StageContext = createContext<Stage | null>(null);
/** 確認時だけ、実際に参照された合図を集める。同じ図が再登場しても区別する。 */
export const CueLog = createContext<Set<string> | null>(null);

export const StageProvider: React.FC<{ stage: Stage; children: React.ReactNode }> = ({ stage, children }) => (
  <StageContext.Provider value={stage}>{children}</StageContext.Provider>
);

type Move = { delay?: number; seconds?: number; ease?: Ease };

/**
 * 図の時計。単位は秒で、コマ数は扱わない。
 * - t: 図の先頭からの時刻
 * - at("lb"): 台本の [lb] が読まれる時刻。シーンの id、"start"、"end" も使える
 * - on("lb"): [lb] で 0 から 1 へ動く値
 */
export const useCues = () => {
  const stage = useContext(StageContext);
  const used = useContext(CueLog);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const at = (name: string): number => {
    if (!stage || !Object.hasOwn(stage.cues, name)) throw new Error(`図 "${stage?.id}" の台本に [${name}] がありません`);
    used?.add(`${stage.from}:${name}`);
    return stage.cues[name]!;
  };
  const on = (name: string, { delay = 0, seconds = 0.6, ease = "enter" }: Move = {}) => progress(t - at(name) - delay, seconds, ease);
  return { t, at, on, from: stage?.from ?? 0 };
};
