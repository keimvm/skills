import { Audio, Sequence, staticFile, useVideoConfig } from "remotion";
import { timeline } from "../timeline";
import { useCues } from "./cues";

// ナレーションの下にそっと敷く大きさ。声とぶつかるなら、ここを下げる。
const LEVEL = { tap: 0.16, pop: 0.09, swoosh: 0.07, alert: 0.12, chime: 0.11 };

/** [at] の合図で短い効果音を鳴らす。意味のある変化だけに付け、続けて鳴らさない。 */
export const Sfx: React.FC<{ sound: keyof typeof LEVEL; at: string; delay?: number; volume?: number }> = ({ sound, at: cue, delay = 0, volume = 1 }) => {
  const { at } = useCues();
  const { fps } = useVideoConfig();
  if (!timeline.sfx) return null;
  return (
    <Sequence from={Math.max(0, Math.round((at(cue) + delay) * fps))} durationInFrames={fps} name={`♪ ${sound}`} layout="none">
      <Audio src={staticFile(`sfx/${sound}.wav`)} volume={LEVEL[sound] * volume} />
    </Sequence>
  );
};
