import { Server, User } from "lucide-react";
import { useCue } from "../components/cues";
import { Arrow, Flow, Node, type Box } from "../components/diagram";
import { theme } from "../theme";

const users: Box[] = [510, 330, 690].map((y) => ({ x: 400, y, w: 320, h: 150 }));
const server: Box = { x: 1400, y: 510, w: 420, h: 260 };

export const Problem: React.FC = () => {
  const down = useCue("down") > 0.5;
  return (
    <>
      {users.map((user, i) => {
        const at = i === 0 ? "server" : "crowd";
        return (
          <div key={i}>
            <Node box={user} label="利用者" icon={<User size={48} color={theme.muted} />} at={i === 0 ? "client" : "crowd"} />
            <Arrow from={user} to={server} at={at} delay={i * 4} color={down ? theme.line : undefined} />
            <Flow from={user} to={server} at={at} until="down" every={i === 0 ? 0.9 : 0.35} offset={0.5} />
          </div>
        );
      })}
      <Node
        box={server}
        label="サーバー"
        note={down ? "応答なし" : "1台で処理"}
        icon={<Server size={72} color={down ? theme.danger : theme.muted} />}
        at="server"
        tone={down ? "danger" : "normal"}
      />
    </>
  );
};
