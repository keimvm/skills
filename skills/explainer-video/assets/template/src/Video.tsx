import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import { Caption } from "./components/Caption";
import { SceneProvider } from "./components/cues";
import { Heading } from "./components/Heading";
import { scenes } from "./scenes";
import { chapterColors, theme } from "./theme";
import { timeline } from "./timeline";

export const Video: React.FC = () => (
  <AbsoluteFill style={{ background: theme.bg, color: theme.ink, fontFamily: theme.font }}>
    {timeline.bgm ? <Audio loop src={staticFile(timeline.bgm.file)} volume={timeline.bgm.volume ?? 0.06} /> : null}
    {timeline.scenes.map((scene) => {
      const Scene = scenes[scene.id];
      if (!Scene) throw new Error(`src/scenes/index.ts に "${scene.id}" のシーンがありません`);
      return (
        <Sequence key={scene.id} name={scene.title} from={scene.from} durationInFrames={scene.duration}>
          <SceneProvider scene={scene}>
            <Heading number={scene.number} title={scene.title} color={chapterColors[((scene.number ?? 1) - 1) % chapterColors.length]!} />
            <Scene />
          </SceneProvider>
          {scene.lines.map((line, i) => (
            <Sequence key={i} name={line.text} from={line.from} durationInFrames={line.duration}>
              {timeline.captions ? <Caption text={line.text} /> : null}
              {line.file ? <Audio src={staticFile(line.file)} /> : null}
            </Sequence>
          ))}
        </Sequence>
      );
    })}
  </AbsoluteFill>
);
