import "@fontsource-variable/noto-sans-jp";
import "@fontsource-variable/jetbrains-mono";
import { useEffect, useState } from "react";
import { Composition, useDelayRender } from "remotion";
import { timeline } from "./timeline";
import { Video } from "./Video";

// 日本語フォントは文字の範囲ごとに分割されている。全部読み終えるまで撮影を待ち、別の書体が写るのを防ぐ。
const WithFonts: React.FC = () => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [handle] = useState(() => delayRender("日本語フォントの読み込み"));
  useEffect(() => {
    Promise.all([...document.fonts].map((face) => face.load()))
      .then(() => continueRender(handle))
      .catch((error) => cancelRender(error));
  }, [handle, continueRender, cancelRender]);
  return <Video />;
};

export const Root: React.FC = () => (
  <Composition
    id="Main"
    component={WithFonts}
    width={1920}
    height={1080}
    fps={timeline.fps}
    durationInFrames={timeline.duration}
  />
);
