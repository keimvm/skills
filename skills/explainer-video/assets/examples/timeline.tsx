// 台本例　午前9時に[order]注文を受け付けました。10時に[ship]発送し、午後3時に[arrive]届きます。
import { Package, PackageCheck, Truck } from "lucide-react";
import { useCues } from "../components/cues";
import { Label, Layer } from "../components/diagram";
import { theme } from "../theme";

// 横の距離は物語の中で経過した時間。動き始める瞬間は台本で決める。
const steps = [
  { cue: "order", hour: 9, name: "受付", Icon: Package },
  { cue: "ship", hour: 10, name: "発送", Icon: Truck },
  { cue: "arrive", hour: 15, name: "到着", Icon: PackageCheck },
];
const x = (hour: number) => 255 + (hour - 9) * 235;

export const Diagram: React.FC = () => {
  const { on } = useCues();
  const hour = 9 + on("ship", { ease: "move" }) + 5 * on("arrive", { seconds: 1, ease: "move" });
  return (
    <>
      <Layer>
        <path d="M 255 540 H 1665" stroke={theme.raised} strokeWidth={12} />
        <path d={`M 255 540 H ${x(hour)}`} stroke={theme.blue} strokeWidth={12} />
        {Array.from({ length: 7 }, (_, i) => <circle key={i} cx={x(9 + i)} cy={540} r={8} fill={theme.ink} />)}
      </Layer>
      {steps.map(({ cue, hour, name, Icon }, i) => (
        <div key={cue} style={{ opacity: on(cue, { delay: [0, 0.45, 0.85][i] }) }}>
          <Icon size={108} strokeWidth={1.4} style={{ position: "absolute", left: x(hour) - 54, top: 354 }} />
          <Label x={x(hour)} y={626} size={44}>{hour}時</Label>
          <Label x={x(hour)} y={708} size={52} color={theme.amber}>{name}</Label>
        </div>
      ))}
    </>
  );
};
