import { Diagram } from "./Diagram";

// キーは script.json の stage。stage を省いたシーンは id。
export const stages: Record<string, React.FC> = { main: Diagram };
