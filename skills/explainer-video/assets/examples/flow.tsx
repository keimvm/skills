// 台本例　スマホから[send]リクエストを送ります。サーバーが処理を終えると、[reply]返事が戻ります。
import { Check, Send } from "lucide-react";
import { ServerArt } from "../components/art";
import { useCues } from "../components/cues";
import { Phone } from "../components/devices";
import { Dot, Label, Layer, Spot, Wire } from "../components/diagram";
import { along, anchor, straight } from "../components/geometry";
import { theme } from "../theme";

const phone = { x: 350, y: 540, w: 220, h: 453 };
const server = { x: 1500, y: 540, w: 360, h: 264 };
const track = straight(anchor(phone, "right"), anchor(server, "left"));

export const Diagram: React.FC = () => {
  const { on } = useCues();
  const send = on("send", { seconds: 1.4, ease: "linear" });
  const reply = on("reply", { seconds: 1.4, ease: "linear" });
  const received = on("reply", { delay: 1.4 });
  const icon = { position: "absolute", left: 79, top: 238 } as const;
  return (
    <>
      <Layer>
        <Wire track={track} side={-34} width={22} color={theme.road} />
        <Wire track={track} side={34} width={22} color={theme.road} />
        <Dot at={along(track, send, -34)} radius={18} color={theme.blue} opacity={Math.min(1, send * 12, (1 - send) * 12)} />
        <Dot at={along(track, 1 - reply, 34)} radius={18} color={theme.green} opacity={Math.min(1, reply * 12, (1 - reply) * 12)} />
      </Layer>
      <Phone box={phone}>
        <Send size={142} strokeWidth={1.4} color={theme.blue} style={{ ...icon, opacity: 1 - on("send") }} />
        <Check size={142} color={theme.green} style={{ ...icon, opacity: received }} />
      </Phone>
      <Spot box={server}><ServerArt {...server} active={[on("send", { delay: 1.4 }) * (1 - on("reply"))]} /></Spot>
      <Label x={890} y={430} size={48} color={theme.blue} show={on("send")}>リクエスト →</Label>
      <Label x={890} y={650} size={48} color={theme.green} show={on("reply")}>← 返事</Label>
    </>
  );
};
