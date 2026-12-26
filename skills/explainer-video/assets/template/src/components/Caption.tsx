import { theme } from "../theme";

export const Caption: React.FC<{ text: string }> = ({ text }) => (
  <div
    lang="ja"
    style={{
      position: "absolute",
      left: 160,
      right: 160,
      bottom: 22,
      height: 116,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      textAlign: "center",
      textWrap: "balance",
      // 文節の途中や「ー」の前で改行させない
      wordBreak: "auto-phrase" as never,
      lineBreak: "strict",
      fontSize: 42,
      fontWeight: 700,
      lineHeight: 1.36,
      color: theme.ink,
    }}
  >
    <span data-text>{text}</span>
  </div>
);
