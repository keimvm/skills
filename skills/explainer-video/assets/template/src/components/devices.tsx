import { clamp01, mix } from "../motion";
import { theme } from "../theme";
import { useStroke } from "./camera";
import { place } from "./diagram";
import type { Box } from "./geometry";

const PHONE = { w: 300, h: 618 };

/**
 * スマートフォン。children は幅 300 高さ 618 の座標で描く画面。
 * 遠景の小さな姿と、寄ったときの画面を同じ部品で兼ねる。
 */
export const Phone: React.FC<{ box: Box; show?: number; color?: string; children?: React.ReactNode }> = ({ box, show = 1, color = theme.ink, children }) => {
  const stroke = useStroke();
  const k = box.w / PHONE.w;
  return (
    <div style={{ ...place(box), opacity: clamp01(show * 2.5), scale: String(mix(0.86, 1, show)) }}>
      <div
        style={{
          width: PHONE.w,
          height: PHONE.h,
          transformOrigin: "0 0",
          transform: `scale(${k})`,
          position: "relative",
          borderRadius: 46,
          overflow: "hidden",
          background: theme.surface,
          boxShadow: `0 0 0 ${stroke(3.6) / k}px ${color}`,
        }}
      >
        {children}
        <div style={{ position: "absolute", left: 108, top: 13, width: 84, height: 22, borderRadius: 11, background: theme.bg }} />
      </div>
    </div>
  );
};

/** ブラウザの窓。url は番地欄の文字。children は番地欄より下の中身。 */
export const Browser: React.FC<{ box: Box; url?: string; show?: number; color?: string; children?: React.ReactNode }> = ({ box, url, show = 1, color = theme.ink, children }) => {
  const stroke = useStroke();
  return (
    <div style={{ ...place(box), opacity: clamp01(show * 2.5), scale: String(mix(0.94, 1, show)), borderRadius: 18, overflow: "hidden", background: theme.surface, boxShadow: `0 0 0 ${stroke(3.6)}px ${color}` }}>
      <div style={{ height: 64, display: "flex", alignItems: "center", gap: 12, padding: "0 22px", background: theme.raised }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ width: 14, height: 14, borderRadius: 7, background: theme.line }} />
        ))}
        <div data-text style={{ marginLeft: 14, flex: 1, height: 40, borderRadius: 20, padding: "0 20px", display: "flex", alignItems: "center", background: theme.bg, color: theme.ink, fontFamily: theme.mono, fontSize: 24 }}>
          {url}
        </div>
      </div>
      <div style={{ position: "relative", height: box.h - 64 }}>{children}</div>
    </div>
  );
};
