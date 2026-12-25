import { clamp01, mix } from "../motion";
import { theme } from "../theme";

const KEYWORDS =
  /^(?:abstract|and|as|async|await|break|by|case|catch|class|const|continue|def|default|delete|do|elif|else|enum|except|export|extends|finally|fn|for|from|func|function|group|if|impl|import|in|insert|interface|into|is|join|lambda|let|limit|match|new|not|on|or|order|package|pub|return|select|set|struct|switch|throw|try|type|update|use|values|var|where|while|with|yield)$/i;
const TOKENS = /(\/\/.*|--.*|#.*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`)|(\b\d[\d_.]*\b)|([A-Za-z_]\w*)|(\s+|.)/g;

// 図の色（青は依頼、赤は故障など）と混ざらないよう、色分けは紫と水色だけにする。
const paint = (line: string) =>
  [...line.matchAll(TOKENS)].map(([text, comment, string, number, word], i) => (
    <span key={i} style={{ color: comment ? theme.muted : string || number ? theme.cyan : word && KEYWORDS.test(word) ? theme.purple : undefined }}>
      {text}
    </span>
  ));

/** 話している行。lines は 1 から数えた行番号で、show が 1 に近いほど、ほかの行が暗くなる。 */
export type Focus = { lines: number[]; show: number };

/**
 * コード。x, y は左上。1 行ずつ現れ、focus の行だけを明るく残す。
 * 画面で読める長さは、size 34 で 1 行 60 文字、12 行くらいまで。
 */
export const Code: React.FC<{ x: number; y: number; w: number; size?: number; show?: number; file?: string; focus?: Focus[]; children: string }> = ({ x, y, w, size = 34, show = 1, file, focus = [], children }) => {
  const lines = children.split("\n");
  const focused = Math.max(0, ...focus.map((item) => item.show));
  return (
    <div data-text style={{ position: "absolute", left: x, top: y, width: w, boxSizing: "border-box", fontSize: size, borderRadius: 18, border: `2.5px solid ${theme.line}`, background: theme.surface, overflow: "hidden", opacity: clamp01(show * 3), translate: `0 ${mix(16, 0, clamp01(show * 1.6))}px` }}>
      {file ? <div style={{ padding: "0.6em 1.3em", borderBottom: `2px solid ${theme.raised}`, fontFamily: theme.mono, fontSize: size * 0.8, color: theme.muted }}>{file}</div> : null}
      <div style={{ padding: `${size * 0.7}px 0` }}>
        {lines.map((line, i) => {
          const lit = Math.max(0, ...focus.filter((item) => item.lines.includes(i + 1)).map((item) => item.show));
          const enter = clamp01((show * (lines.length + 2) - i) / 2);
          return (
            <div key={i} style={{ position: "relative", padding: `0 ${size}px`, fontFamily: theme.mono, fontSize: size, lineHeight: 1.6, fontWeight: 500, whiteSpace: "pre", opacity: enter * mix(1, 0.3, focused * (1 - lit)) }}>
              <div style={{ position: "absolute", inset: 0, borderLeft: `5px solid ${theme.amber}`, background: theme.raised, opacity: lit }} />
              <span style={{ position: "relative" }}>{line ? paint(line) : " "}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
