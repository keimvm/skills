import { UserRound, Utensils } from "lucide-react";
import { useCues } from "../components/cues";
import { Label, Layer } from "../components/diagram";
import { Sfx } from "../components/Sfx";
import { mix, pulse } from "../motion";
import { theme, tint } from "../theme";

const minutes = [1, 2, 6];
const mean = minutes.reduce((sum, n) => sum + n, 0) / minutes.length;
const x = (n: number) => 404 + n * 185;

/** 平均の線を固定し、同じ 3 人の棒の長さだけを変えて比べる。 */
export const Diagram: React.FC = () => {
  const { t, at, on } = useCues();
  const order = on("order", { seconds: 0.9, ease: "move" });
  const grow = on("equal", { seconds: 1.1, ease: "move" });
  const change = on("spread", { seconds: 1.5, ease: "move" });
  const focus = on("longest") * (1 - on("conclude"));
  const sum = on("sum") * (1 - on("same", { delay: -0.4, seconds: 0.3 }));
  const twice = on("twice") * (1 - on("conclude", { delay: -0.4, seconds: 0.3 }));
  return (
    <>
      <Label x={960} y={mix(540, 222, order)} size={68} show={1 - on("change", { seconds: 0.3 })}>
        <Utensils size={62} strokeWidth={1.6} style={{ verticalAlign: "-0.1em", marginRight: 28 }} />料理が届くまで
      </Label>
      <Label x={960} y={222} size={62} show={sum}>1 分 ＋ 2 分 ＋ 6 分 ＝ 9 分</Label>
      <Label x={960} y={222} size={62} show={on("same") * (1 - on("answer"))}>9 分 ÷ 3 人 ＝ 3 分</Label>
      <Label x={960} y={222} size={62} color={theme.amber} show={twice}>3 分 × 2 ＝ 6 分</Label>
      <Label x={960} y={222} size={68} show={on("conclude")}>同じ平均、違う待ち時間</Label>
      {minutes.map((n, i) => {
        const y = 385 + i * 195;
        const value = mix(mean, n, change) * grow;
        const longest = n === Math.max(...minutes);
        const color = longest ? tint(theme.amber, focus * 100, theme.blue) : theme.blue;
        return (
          <div key={i} style={{ opacity: on("order", { delay: 0.65 + i * 0.16 }) * (longest ? 1 : 1 - 0.68 * focus) }}>
            <UserRound size={70} strokeWidth={1.5} style={{ position: "absolute", left: 245, top: y - 35 }} />
            <Layer>
              <path d={`M ${x(0)} ${y} H ${x(6)}`} stroke={theme.raised} strokeWidth={66} strokeLinecap="butt" />
              <rect x={x(0)} y={y - 33} width={x(value) - x(0)} height={66} rx={8} fill={color} />
              {longest ? <rect x={x(0)} y={y - 33} width={x(mean) - x(0)} height={66} rx={8} fill={theme.blue} opacity={twice} /> : null}
            </Layer>
            <Label x={x(value) + 38} y={y} align="left" size={48} show={grow ** 4 * Math.abs(2 * change - 1) ** 4}>
              {change < 0.5 ? mean : n} 分
            </Label>
          </div>
        );
      })}
      <Layer opacity={on("mean")}>
        <path d={`M ${x(mean)} 299 V 868`} stroke={theme.bg} strokeWidth={12} />
        <path d={`M ${x(mean)} 299 V 868`} stroke={theme.amber} strokeWidth={5} strokeDasharray="10 12" />
      </Layer>
      <Label x={x(mean)} y={925} size={44} weight={750} color={theme.amber} show={on("mean")} pop={pulse(t - at("same"))}>平均 {mean} 分</Label>
      <Sfx sound="pop" at="equal" />
      <Sfx sound="chime" at="same" />
    </>
  );
};
