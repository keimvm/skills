import { useCurrentFrame, useVideoConfig } from "remotion";
import { clamp01, progress } from "../motion";
import { theme } from "../theme";
import { timeline } from "../timeline";

type Chapter = { number: number; title: string; from: number; to: number };

const TICK = 74; // 目盛り 1 つ分の幅（すき間を含む）
const GAP = 10;

const chapters: Chapter[] = [];
for (const scene of timeline.scenes) {
  if (scene.number === null) continue;
  if (scene.opens) chapters.push({ number: scene.number, title: scene.title, from: scene.from, to: 0 });
  chapters.at(-1)!.to = scene.from + scene.duration;
}

/** 章の見出しと、全体のどこにいるかの目盛り。番号を付けない章では隠れる。 */
export const Chapters: React.FC = () => {
  const { fps } = useVideoConfig();
  const t = useCurrentFrame() / fps;
  const first = chapters[0];
  const last = chapters.at(-1);
  if (!first || !last || t < first.from || t > last.to) return null;
  return (
    <>
      {chapters.map((chapter) => {
        if (t < chapter.from || t > chapter.to) return null;
        const enter = progress(t - chapter.from - 0.5, 0.7);
        const leave = progress(t - chapter.to + 0.3, 0.3, "exit");
        return (
          <div key={chapter.number} style={{ position: "absolute", left: 72, top: 56, display: "flex", alignItems: "center", gap: 26, opacity: 1 - leave }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 14,
                display: "grid",
                placeItems: "center",
                background: theme.ink,
                color: theme.bg,
                fontSize: 40,
                fontWeight: 750,
                opacity: clamp01(enter * 2),
                scale: String(0.8 + 0.2 * enter),
              }}
            >
              {chapter.number}
            </div>
            <div style={{ overflow: "hidden", padding: "4px 0" }}>
              <div data-text={enter > 0.9 ? "" : undefined} style={{ fontSize: 50, lineHeight: 1.3, fontWeight: 700, letterSpacing: "0.01em", translate: `0 ${(1 - enter) * 110}%` }}>{chapter.title}</div>
            </div>
          </div>
        );
      })}
      <svg
        width={chapters.length * TICK - GAP}
        height={6}
        fill="none"
        strokeWidth={6}
        strokeLinecap="round"
        style={{ position: "absolute", right: 72, top: 85, overflow: "visible", opacity: progress(t - first.from, 0.6) * (1 - progress(t - last.to + 0.3, 0.3)) }}
      >
        {/* 背景の点が目盛りの端に重なって、欠けたように見えるのを防ぐ */}
        <rect x={-10} y={-8} width={chapters.length * TICK - GAP + 20} height={22} fill={theme.bg} />
        {chapters.map((chapter, i) => {
          const x = i * TICK + 3;
          const done = clamp01((t - chapter.from) / (chapter.to - chapter.from));
          return (
            <g key={chapter.number}>
              <path d={`M ${x} 3 H ${x + TICK - GAP - 6}`} stroke={theme.raised} />
              {done > 0 ? <path d={`M ${x} 3 H ${x + (TICK - GAP - 6) * done + 0.01}`} stroke={theme.muted} /> : null}
            </g>
          );
        })}
      </svg>
    </>
  );
};
