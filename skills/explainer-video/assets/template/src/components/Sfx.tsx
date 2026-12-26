import { useContext, useMemo } from "react";
import { Audio, Sequence, staticFile, useVideoConfig } from "remotion";
import { timeline } from "../timeline";
import { CueLog, useCues } from "./cues";
import { soundLevel } from "./sound";

// ナレーションの下にそっと敷く大きさ。声とぶつかるなら、ここを下げる。
const LEVEL = { tap: 0.16, pop: 0.09, swoosh: 0.07, alert: 0.12, chime: 0.11 };
const lines = timeline.scenes.flatMap((scene) => scene.lines);

/** [at] の合図で短い効果音を鳴らす。意味のある変化だけに付け、続けて鳴らさない。 */
export const Sfx: React.FC<{ sound: keyof typeof LEVEL; at: string; delay?: number; volume?: number }> = ({ sound, at: cue, delay = 0, volume = 1 }) => {
  const { at, from } = useCues();
  const { fps } = useVideoConfig();
  const inspecting = useContext(CueLog);
  const local = Math.max(0, at(cue) + delay);
  const time = from + local;
  const effect = timeline.effects[sound]!;
  const gain = useMemo(() => soundLevel(lines, time, effect, LEVEL[sound] * volume), [time, effect, sound, volume]);
  if (!timeline.sfx || gain === 0) return null;
  return (
    <>
      {inspecting ? <span hidden data-sfx={JSON.stringify({ time, sound, cue, gain })} /> : null}
      <Sequence from={Math.round(local * fps)} durationInFrames={Math.ceil(effect.duration * fps)} name={`♪ ${sound}`} layout="none">
        <Audio src={staticFile(`sfx/${sound}.wav`)} volume={gain} />
      </Sequence>
    </>
  );
};
