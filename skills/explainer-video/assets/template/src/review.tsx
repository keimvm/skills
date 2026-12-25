import { useEffect } from "react";
import { AbsoluteFill, Freeze, useDelayRender, useVideoConfig } from "remotion";
import { Video } from "./Video";

// 出来を確かめるための道具。動画そのものには写らない。

/** 複数の時刻の画面を 1 枚に並べる。zoom を渡すと、その点の周りを拡大する。 */
export const Sheet: React.FC<{ times: number[]; labels: string[]; columns: number; zoom?: { x: number; y: number; scale: number } | null }> = ({ times, labels, columns, zoom }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const width = 1920 / columns;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {times.map((time, i) => (
        <div key={i} style={{ position: "absolute", left: (i % columns) * width, top: Math.floor(i / columns) * width * (9 / 16), width: width - 3, height: width * (9 / 16) - 3, overflow: "hidden" }}>
          <div style={{ position: "absolute", width: 1920, height: 1080, transformOrigin: "0 0", transform: `scale(${width / 1920})${zoom ? ` translate(960px, 540px) scale(${zoom.scale}) translate(${-zoom.x}px, ${-zoom.y}px)` : ""}` }}>
            <Freeze frame={Math.min(durationInFrames - 1, Math.round(time * fps))}>
              <Video />
            </Freeze>
          </div>
          <div style={{ position: "absolute", left: 4, bottom: 3, padding: "1px 6px", background: "#000a", color: "#ff5ad8", fontSize: 15, fontFamily: "monospace" }}>{labels[i]}</div>
        </div>
      ))}
    </AbsoluteFill>
  );
};

export type Found = { text: string; left: number; top: number; right: number; bottom: number; size: number };

/** data-text の付いた文字の位置と大きさを調べ、書き出し側へ伝える。 */
export const Inspect: React.FC = () => {
  const { delayRender, continueRender } = useDelayRender();
  useEffect(() => {
    const handle = delayRender("文字の位置を調べる");
    document.fonts.ready.then(() => {
      const found: Found[] = [];
      for (const element of document.querySelectorAll<HTMLElement>("[data-text]")) {
        let opacity = 1;
        for (let node: HTMLElement | null = element; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
        const rect = element.getBoundingClientRect();
        if (opacity < 0.4 || !rect.width || !element.textContent) continue;
        const scale = rect.height / element.offsetHeight;
        const style = getComputedStyle(element);
        const size = parseFloat(style.fontSize) * scale;
        const slack = Math.max(0, ((parseFloat(style.lineHeight) || 0) * scale - size) / 2); // 行間の余白は、重なりに数えない
        found.push({ text: element.innerText.replace(/\n/g, " ").slice(0, 40), left: rect.left, top: rect.top + slack, right: rect.right, bottom: rect.bottom - slack, size });
      }
      console.log(`INSPECT ${JSON.stringify(found)}`);
      continueRender(handle);
    });
  }, [delayRender, continueRender]);
  return null;
};
