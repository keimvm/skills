import React, { useEffect, useState } from "react";
import { AbsoluteFill, Composition, Img, cancelRender, continueRender, delayRender,
  registerRoot, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import "@fontsource-variable/noto-sans-jp";
import "@fontsource/noto-serif-jp/700.css";
import { graphicPhases, stateAt } from "./motion.mjs";

const sans = '"Noto Sans JP Variable", sans-serif';
const serif = '"Noto Serif JP", serif';
const ink = "#172d36", rust = "#bd4327", teal = "#116864";

function Graphic({ graphic: g, progress }) {
  const { move, line, reveal } = graphicPhases(progress);
  const record = g.type === "minutes";
  const size = Math.min(record ? 156 : 132, (record ? 1230 : 696) / Math.max(...[g.before, g.after].map(s => [...s].length)));
  const phrase = (text, x, y, color, opacity) =>
    <text x={x} y={y} fill={color} opacity={opacity} textAnchor="middle"
      fontSize={size} fontFamily={serif} fontWeight="700">{text}</text>;
  return <AbsoluteFill style={{ background: record ? "#ded7c8" : "#f3efe5" }}>
    <svg viewBox="0 0 1920 1080" style={{ width: "100%", height: "100%" }}>
      {record && <g transform="rotate(-1 960 520)">
        <rect x="198" y="100" width="1552" height="970" fill="#483720" opacity=".14"/>
        <rect x="181" y="84" width="1552" height="970" fill="#fffdf6"/>
        {[350, 490, 630, 770, 910].map(y =>
          <path key={y} d={"M280 " + y + "h1340"} stroke="#b9b8a9" strokeWidth="2"/>)}
      </g>}
      <path d="M300 221h60" stroke={rust} strokeWidth="10"/>
      <text x="388" y="240" fontSize="44" fill={ink} fontWeight="600" letterSpacing="4">{g.label}</text>
      {record ? <>
        {phrase(g.before, 960, 575 - move * 126, ink, 1 - 0.62 * line)}
        <path d={"M" + (950 - [...g.before].length * size / 2) + " 407h" + ([...g.before].length * size + 20) * line}
          stroke={rust} strokeWidth="8" opacity={line}/>
        {phrase(g.after, 960, 704 - reveal * 20, rust, reveal)}
      </> : <>
        <path d="M300 314h1320" stroke={ink} strokeWidth="3"/>
        {phrase(g.before, 960 - move * 403, 570, teal, 1)}
        <path d={"M960 396v" + line * 249} stroke={ink} strokeWidth="3" opacity=".4"/>
        {phrase(g.after, 1363, 602 - reveal * 32, rust, reveal)}
      </>}
    </svg>
  </AbsoluteFill>;
}

function Shot(props) {
  const { lines, plate, graphic, cover, focus } = props;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { caption, index, progress } = stateAt(props, frame, fps);
  const [ready] = useState(() => delayRender("日本語書体"));
  useEffect(() => {
    const words = [...lines.map(l => l.text), ...Object.values(graphic ?? {}), ...(cover ?? [])].join("");
    Promise.all([document.fonts.load("650 56px " + sans, words), document.fonts.load("700 140px " + serif, words)])
      .then(() => continueRender(ready)).catch(cancelRender);
  }, [ready]);
  return <AbsoluteFill style={{ background: ink, fontFamily: sans, color: "#fff" }}>
    {plate && <Img style={{ width: "100%" }} src={staticFile(plate.key + "/" + String(index).padStart(4, "0") + ".png")}/>}
    {graphic && <AbsoluteFill style={cover ? { transform: "translateX(520px) rotate(-5deg) scale(.48)" } : {}}>
      <Graphic graphic={graphic} progress={cover ? 1 : progress}/>
    </AbsoluteFill>}
    {focus && <svg viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0 }}>
      <circle cx={focus.x * 1920} cy={focus.y * 1080} r="134" fill="none" stroke="#ffda89" strokeWidth="8"
        pathLength="1" strokeDasharray="1" strokeDashoffset={1 - progress} style={{ filter: "drop-shadow(0 2px 5px #152526)" }}/>
    </svg>}
    {cover ? <AbsoluteFill style={{ background: graphic ? "none" : "linear-gradient(95deg, #081722f5, #091929d9 31%, #09192900 89%)",
      justifyContent: "center", paddingLeft: 112, fontFamily: serif, fontWeight: 700, lineHeight: 1.35,
      fontSize: Math.min(195, (graphic ? 888 : 1420) / Math.max(...cover.map(s => [...s].length))), textShadow: "0 6px 20px #0009" }}>
      <div>{cover[0]}</div><div style={{ color: "#ffce7d" }}>{cover[1]}</div>
    </AbsoluteFill> : <>
      <AbsoluteFill style={{ background: "linear-gradient(transparent 64%, #07141b55 74%, #07141be8 91%)" }}/>
      <div style={{ position: "absolute", left: 160, right: 160, bottom: 78, lineHeight: 1.42,
        fontSize: 54, fontWeight: 650, textAlign: "center", textWrap: "balance", overflowWrap: "anywhere",
        textShadow: "0 3px 9px #000,0 1px 4px #000" }}>{caption}</div>
    </>}
  </AbsoluteFill>;
}

function Root() {
  return <Composition id="Shot" component={Shot} fps={30} width={1920} height={1080} durationInFrames={1}
    defaultProps={{ lines: [], marks: {} }}/>;
}
registerRoot(Root);
