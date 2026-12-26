import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-jp";
import "@fontsource-variable/jetbrains-mono";
import { useEffect, useState } from "react";
import { Composition, Still, useDelayRender } from "remotion";
import { Inspect, InspectedVideo, Listing, rowHeight, Sheet, type SheetProps } from "./review";
import { Thumbnail } from "./Thumbnail";
import { timeline } from "./timeline";
import { Video } from "./Video";

// 日本語フォントは文字の範囲ごとに分割されている。全部読み終えるまで撮影を待ち、別の書体が写るのを防ぐ。
const WithFonts: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [handle] = useState(() => delayRender("フォントの読み込み"));
  useEffect(() => {
    Promise.all([...document.fonts].map((face) => face.load()))
      .then(() => continueRender(handle))
      .catch((error) => cancelRender(error));
  }, [handle, continueRender, cancelRender]);
  return <>{children}</>;
};

const Main: React.FC<{ fps: number; inspect: number }> = ({ inspect }) => (
  <WithFonts>
    {inspect ? <InspectedVideo every={inspect} /> : <Video />}
  </WithFonts>
);

const Review: React.FC<SheetProps & { fps: number }> = (props) => (
  <WithFonts>
    <Sheet {...props} />
  </WithFonts>
);

const Cover: React.FC<{ inspect: boolean }> = ({ inspect }) => (
  <WithFonts>
    <Thumbnail />
    {inspect ? <Inspect /> : null}
  </WithFonts>
);

const Listed: React.FC<{ title: string; length: string }> = (props) => (
  <WithFonts>
    <Listing {...props} />
  </WithFonts>
);

export const Root: React.FC = () => (
  <>
    <Composition
      id="Main"
      component={Main}
      width={1920}
      height={1080}
      defaultProps={{ fps: 60, inspect: 0 }}
      calculateMetadata={({ props }) => ({ fps: props.fps, durationInFrames: Math.ceil(timeline.duration * props.fps) })}
    />
    <Composition
      id="Sheet"
      component={Review}
      width={1920}
      height={1080}
      defaultProps={{ fps: 60, times: [0], labels: [""], columns: 4, narration: [] }}
      calculateMetadata={({ props }) => {
        const rows = Math.ceil(props.times.length / props.columns);
        return { fps: props.fps, durationInFrames: Math.ceil(timeline.duration * props.fps), height: Math.max(2, Math.round(rowHeight(props) * rows)) };
      }}
    />
    <Still id="Thumbnail" component={Cover} width={1920} height={1080} defaultProps={{ inspect: false }} />
    <Still id="Listing" component={Listed} width={920} height={500} defaultProps={{ title: timeline.title, length: "0:00" }} />
  </>
);
