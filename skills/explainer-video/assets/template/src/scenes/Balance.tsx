import { Network, Server, User } from "lucide-react";
import { useCue } from "../components/cues";
import { Arrow, Flow, Node, type Box } from "../components/diagram";
import { theme } from "../theme";

const user: Box = { x: 300, y: 510, w: 300, h: 160 };
const lb: Box = { x: 860, y: 510, w: 400, h: 260 };
const servers: Box[] = [280, 510, 740].map((y) => ({ x: 1520, y, w: 380, h: 180 }));
const BROKEN = 1;

export const Balance: React.FC = () => {
  const failed = useCue("fail") > 0.5;
  return (
    <>
      <Node box={user} label="利用者" icon={<User size={48} color={theme.muted} />} />
      <Arrow from={user} to={lb} at="lb" />
      <Flow from={user} to={lb} at="spread" every={0.4} />
      <Node box={lb} label="ロードバランサー" note="順番に振り分ける" icon={<Network size={72} color={theme.accent} />} at="lb" tone="accent" />
      {servers.map((server, i) => {
        const dead = failed && i === BROKEN;
        return (
          <div key={i}>
            <Arrow from={lb} to={server} at="spread" delay={i * 5} color={dead ? theme.line : undefined} />
            <Flow from={lb} to={server} at="spread" until={i === BROKEN ? "fail" : undefined} every={1.2} offset={0.5 + i * 0.4} />
            {i !== BROKEN ? <Flow from={lb} to={server} at="reroute" every={1.2} offset={i * 0.3} /> : null}
            <Node
              box={server}
              label={dead ? "故障" : `サーバー ${i + 1}`}
              icon={<Server size={48} color={dead ? theme.danger : theme.muted} />}
              at="spread"
              delay={i * 5}
              tone={dead ? "danger" : "normal"}
            />
          </div>
        );
      })}
    </>
  );
};
