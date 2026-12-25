import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Caption } from "./components/Caption";
import { Chapters } from "./components/Chapters";
import { StageProvider } from "./components/cues";
import { progress } from "./motion";
import { stages } from "./stages";
import { theme } from "./theme";
import { timeline } from "./timeline";

const EXIT = 0.35; // 次の図に替わる前に、いまの図が消える時間（秒）

/** 字幕を焼き込むときは、図を少し縮めて下を空ける。図の位置は直さなくてよい。 */
const ABOVE_CAPTIONS: React.CSSProperties = { transform: "scale(0.88)", transformOrigin: "50% 7%" };

/** 図が替わるときは、前の図が消えてから次の図が描かれ始める。 */
const Exit: React.FC<{ seconds: number; children: React.ReactNode }> = ({ seconds, children }) => {
  const { fps } = useVideoConfig();
  const p = progress(useCurrentFrame() / fps - (seconds - EXIT), EXIT, "exit");
  return <AbsoluteFill style={{ opacity: 1 - p }}>{children}</AbsoluteFill>;
};

export const Video: React.FC = () => {
  const { fps } = useVideoConfig();
  const frames = (seconds: number) => Math.round(seconds * fps);
  return (
    <AbsoluteFill
      lang="ja"
      style={{ background: theme.bg, color: theme.ink, fontFamily: theme.font, textRendering: "geometricPrecision", fontFeatureSettings: "'palt', 'tnum'" }}
    >
      {timeline.bgm ? <Audio loop src={staticFile(timeline.bgm.file)} volume={timeline.bgm.volume ?? 0.06} /> : null}
      {timeline.stages.map((stage, i) => {
        const Stage = stages[stage.id];
        if (!Stage) throw new Error(`src/stages/index.ts に "${stage.id}" の図がありません`);
        const last = i === timeline.stages.length - 1;
        const from = frames(stage.from);
        return (
          <Sequence key={i} name={stage.id} from={from} durationInFrames={Math.max(1, frames(stage.from + stage.duration) - from) + (last ? 1 : 0)}>
            <StageProvider stage={stage}>
              <AbsoluteFill style={timeline.captions ? ABOVE_CAPTIONS : undefined}>
                {last ? <Stage /> : <Exit seconds={stage.duration}><Stage /></Exit>}
              </AbsoluteFill>
            </StageProvider>
          </Sequence>
        );
      })}
      <Chapters />
      {timeline.scenes.flatMap((scene) =>
        scene.lines.map((line, i) => (
          <Sequence key={`${scene.id}-${i}`} name={line.text} from={frames(line.from)} durationInFrames={frames(line.duration)}>
            {timeline.captions ? <Caption text={line.text} /> : null}
            {line.file ? <Audio src={staticFile(line.file)} /> : null}
          </Sequence>
        )),
      )}
    </AbsoluteFill>
  );
};
