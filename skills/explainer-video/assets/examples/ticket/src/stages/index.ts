import { Ticket } from "./ticket";

// キーは script.json の stage。stage を省いたシーンは id。
export const stages: Record<string, React.FC> = {
  ticket: Ticket,
};
