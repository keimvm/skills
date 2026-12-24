import { theme } from "../theme";

export const Heading: React.FC<{ number: number | null; title: string; color: string }> = ({ number, title, color }) => (
  <div style={{ position: "absolute", left: 52, top: 48, display: "flex", alignItems: "center", gap: 26 }}>
    {number === null ? null : (
      <div
        style={{
          width: 68,
          height: 68,
          borderRadius: 12,
          display: "grid",
          placeItems: "center",
          background: color,
          color: theme.bg,
          fontFamily: theme.mono,
          fontSize: 46,
          fontWeight: 800,
        }}
      >
        {number}
      </div>
    )}
    <div style={{ fontSize: 52, fontWeight: 700 }}>{title}</div>
  </div>
);
