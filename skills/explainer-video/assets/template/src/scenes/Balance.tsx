import { PhoneArt, RouterArt, ServerArt } from "../components/art";
import { useCue } from "../components/cues";
import { Flow, Link, Node, Tag, type Box } from "../components/diagram";
import { theme } from "../theme";

const phone: Box = { x: 260, y: 525, w: 100, h: 188 };
const lb: Box = { x: 820, y: 525, w: 200, h: 200 };
const load: Box = { x: 540, y: 440, w: 240, h: 76 };
const servers: Box[] = [260, 430, 600, 770].map((y) => ({ x: 1330, y, w: 110, h: 132 }));
const shares: Box[] = servers.map(({ y }) => ({ x: 1590, y, w: 300, h: 76 }));
const BROKEN = 1;
const SPARE = 3;

export const Balance: React.FC = () => {
  const failed = useCue("fail") > 0.5;
  const rerouted = useCue("reroute") > 0.5;
  const spare = useCue("spare") > 0.5;
  return (
    <>
      <Node box={phone} art={PhoneArt} label="利用者" />
      <Tag box={load} text="300件/秒" color={theme.blue} />
      <Link from={phone} to={lb} at="lb" />
      <Flow from={phone} to={lb} at="lb" every={0.2} offset={0.4} />
      <Node box={lb} art={RouterArt} label="ロードバランサー" at="lb" color={theme.green} />
      {servers.map((server, i) => {
        const dead = failed && i === BROKEN;
        const overloaded = rerouted && !spare && !dead;
        const at = i === SPARE ? "spare" : "spread";
        const text = dead ? "故障" : overloaded ? "150件/秒" : "100件/秒";
        return (
          <div key={i}>
            <Link from={lb} to={server} at={at} delay={i * 4} dashed={dead} color={dead ? theme.red : undefined} />
            <Flow from={lb} to={server} at={at} until={i === BROKEN ? "fail" : "end"} every={0.6} offset={0.5 + (i % 3) * 0.2} />
            <Node box={server} art={ServerArt} at={at} delay={i === SPARE ? 0 : i * 4} color={dead ? theme.red : undefined} />
            <Tag
              box={shares[i]!}
              text={text}
              at={i === SPARE ? "spare" : "share"}
              color={dead || overloaded ? theme.red : theme.green}
            />
          </div>
        );
      })}
    </>
  );
};
