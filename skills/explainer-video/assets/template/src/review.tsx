import { useEffect, useState } from "react";
import { AbsoluteFill, Freeze, useCurrentFrame, useDelayRender, useVideoConfig } from "remotion";
import { CueLog } from "./components/cues";
import { theme } from "./theme";
import { Thumbnail } from "./Thumbnail";
import { Video } from "./Video";

// 出来を確かめるための道具。動画そのものには写らない。

export type SheetProps = { times: number[]; labels: string[]; columns: number; zoom?: { x: number; y: number; scale: number } | null; narration: string[] };
export const rowHeight = ({ columns, narration }: SheetProps) => 1080 / columns + (narration.length ? 146 : 0);

/** 絵コンテでは、比較したい絵と台詞を同じ枠に収める。zoom を渡すと、その点の周りを拡大する。 */
export const Sheet: React.FC<SheetProps> = (props) => {
  const { times, labels, columns, zoom, narration } = props;
  const { fps, durationInFrames } = useVideoConfig();
  const width = 1920 / columns;
  const height = rowHeight(props);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {times.map((time, i) => (
        <div key={i} style={{ position: "absolute", left: (i % columns) * width, top: Math.floor(i / columns) * height, width: width - 3, height: height - 3, overflow: "hidden" }}>
          <div style={{ position: "absolute", width: 1920, height: 1080, transformOrigin: "0 0", transform: `scale(${width / 1920})${zoom ? ` translate(960px, 540px) scale(${zoom.scale}) translate(${-zoom.x}px, ${-zoom.y}px)` : ""}` }}>
            <Freeze frame={Math.min(durationInFrames - 1, Math.round(time * fps))}>
              <Video />
            </Freeze>
          </div>
          {narration.length ? (
            <div lang="ja" style={{ position: "absolute", inset: `${1080 / columns}px 0 0`, padding: "14px 26px", background: theme.raised, fontFamily: theme.font, color: theme.ink, fontSize: 26, lineHeight: 1.4 }}>
              <div style={{ color: theme.amber, fontSize: 22, fontWeight: 650, marginBottom: 6, whiteSpace: "pre", overflow: "hidden", textOverflow: "ellipsis" }}>{labels[i]}</div>
              {narration[i]}
            </div>
          ) : (
            <div style={{ position: "absolute", left: 4, bottom: 3, padding: "1px 6px", background: "#000a", color: "#ff5ad8", fontSize: 15, fontFamily: "monospace" }}>{labels[i]}</div>
          )}
        </div>
      ))}
    </AbsoluteFill>
  );
};

const LISTS = [
  { background: "#0F0F0F", ink: "#F1F1F1", muted: "#AAAAAA" },
  { background: "#FFFFFF", ink: "#0F0F0F", muted: "#606060" },
];

/** YouTube の一覧に並んだときの見え方。実際の表示に近い幅で、暗い画面と明るい画面に置く。 */
export const Listing: React.FC<{ title: string; length: string }> = ({ title, length }) => {
  const picture = (width: number) => (
    <div style={{ position: "relative", flex: "none", width, height: (width * 9) / 16, borderRadius: width / 28, overflow: "hidden" }}>
      <div style={{ position: "absolute", width: 1920, height: 1080, transformOrigin: "0 0", transform: `scale(${width / 1920})` }}>
        <Thumbnail />
      </div>
      <div style={{ position: "absolute", right: 6, bottom: 6, padding: "1px 4px", borderRadius: 4, background: "#000C", color: "#FFF", fontSize: 12, fontWeight: 500 }}>{length}</div>
    </div>
  );
  const heading = (fontSize: number) => (
    <div style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden", fontSize, lineHeight: 1.4, fontWeight: 600 }}>{title}</div>
  );
  return (
    <AbsoluteFill lang="ja" style={{ flexDirection: "row", fontFamily: "'Noto Sans JP Variable', sans-serif" }}>
      {LISTS.map(({ background, ink, muted }) => (
        <div key={background} style={{ flex: 1, padding: 48, background, color: ink }}>
          {picture(360)}
          <div style={{ width: 360, marginTop: 12 }}>
            {heading(16)}
            <div style={{ marginTop: 4, fontSize: 12, color: muted }}>チャンネル名</div>
          </div>
          <div style={{ display: "flex", gap: 8, width: 360, marginTop: 28 }}>
            {picture(168)}
            <div>
              {heading(14)}
              <div style={{ marginTop: 4, fontSize: 12, color: muted }}>チャンネル名</div>
            </div>
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
};

export type Found = { text: string; left: number; top: number; right: number; bottom: number; size: number };

/** 静止画は全コマ、下書きは一定間隔で動きの途中も見る。 */
export const InspectedVideo: React.FC<{ every: number }> = ({ every }) => {
  const [used] = useState(() => every === 1 ? new Set<string>() : null);
  return (
    <CueLog.Provider value={used}>
      <Video />
      <Inspect every={every} used={used ?? undefined} />
    </CueLog.Provider>
  );
};

/** data-text の付いた文字の位置と大きさを調べ、書き出し側へ伝える。 */
export const Inspect: React.FC<{ every?: number; used?: Set<string> }> = ({ every = 1, used }) => {
  const frame = useCurrentFrame();
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  useEffect(() => {
    if (frame % every !== 0) return;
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
      const sounds = every === 1 ? Array.from(document.querySelectorAll<HTMLElement>("[data-sfx]"), (el) => JSON.parse(el.dataset.sfx!)) : [];
      console.log(`INSPECT ${JSON.stringify({ frame, found, cues: used ? [...used] : [], sounds })}`);
      used?.clear();
      continueRender(handle);
    }).catch(cancelRender);
  }, [frame, every, used, delayRender, continueRender, cancelRender]);
  return null;
};
