import { createContext, useContext } from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneTiming } from "../timeline";

const SceneContext = createContext<SceneTiming | null>(null);

export const SceneProvider: React.FC<{ scene: SceneTiming; children: React.ReactNode }> = ({ scene, children }) => (
  <SceneContext.Provider value={scene}>{children}</SceneContext.Provider>
);

/** 台本の [name] が読まれるフレーム（シーン先頭から）。 */
export const useCueFrame = (name: string): number => {
  const scene = useContext(SceneContext);
  const frame = scene?.cues[name];
  if (frame === undefined) throw new Error(`シーン "${scene?.id}" の台本に [${name}] がありません`);
  return frame;
};

/** [name] が読まれた瞬間に 0 から 1 へ動く値。"start" はシーンの先頭。 */
export const useCue = (name: string, delay = 0): number => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const at = useCueFrame(name);
  return spring({ frame: frame - at - delay, fps, config: { damping: 200 }, durationInFrames: Math.round(fps * 0.5) });
};
