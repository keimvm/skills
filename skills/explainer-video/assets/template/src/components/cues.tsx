import { createContext, useContext } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { progress, type Ease } from "../motion";
import type { Stage } from "../timeline";

const StageContext = createContext<Stage | null>(null);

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
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const at = (name: string): number => {
    const time = stage?.cues[name];
    if (time === undefined) throw new Error(`図 "${stage?.id}" の台本に [${name}] がありません`);
    return time;
  };
  const on = (name: string, { delay = 0, seconds = 0.6, ease = "enter" }: Move = {}) => progress(t - at(name) - delay, seconds, ease);
  return { t, at, on };
};
