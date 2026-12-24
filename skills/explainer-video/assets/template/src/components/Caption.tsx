import { theme } from "../theme";

export const Caption: React.FC<{ text: string }> = ({ text }) => (
  <div
    lang="ja"
    style={{
      position: "absolute",
      left: 160,
      right: 160,
      bottom: 48,
      height: 144,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      textAlign: "center",
      textWrap: "balance",
      // 文節の途中や「ー」の前で改行させない
      wordBreak: "auto-phrase" as never,
      lineBreak: "strict",
      fontSize: 46,
      fontWeight: 700,
      lineHeight: 1.45,
      color: theme.ink,
    }}
  >
    <span>{text}</span>
  </div>
);
