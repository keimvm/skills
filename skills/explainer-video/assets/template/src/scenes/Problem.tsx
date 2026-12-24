import { PhoneArt, ServerArt } from "../components/art";
import { useCue } from "../components/cues";
import { Flow, Link, Node, Tag, type Box } from "../components/diagram";
import { theme } from "../theme";

const phones: Box[] = [510, 280, 740].map((y) => ({ x: 380, y, w: 85, h: 160 }));
const server: Box = { x: 1380, y: 510, w: 230, h: 276 };
const limit: Box = { x: 1380, y: 270, w: 360, h: 80 };
const load: Box = { x: 860, y: 270, w: 300, h: 80 };

export const Problem: React.FC = () => {
  const down = useCue("down") > 0.5;
  return (
    <>
      {phones.map((phone, i) => {
        const at = i === 0 ? "server" : "crowd";
        return (
          <div key={i}>
            <Node box={phone} art={PhoneArt} at={at} />
            <Link from={phone} to={server} at={at} />
            <Flow from={phone} to={server} at={at} until="down" every={i === 0 ? 0.6 : 0.25} offset={0.4} />
          </div>
        );
      })}
      <Node box={server} art={ServerArt} label={down ? "応答なし" : "サーバー"} at="server" color={down ? theme.red : undefined} />
      <Tag box={limit} text="上限 100件/秒" at="limit" color={theme.green} />
      <Tag box={load} text="300件/秒" at="crowd" color={theme.red} />
    </>
  );
};
