import { Balance } from "./Balance";
import { Problem } from "./Problem";

// キーは script.json のシーン id。
export const scenes: Record<string, React.FC> = {
  problem: Problem,
  balance: Balance,
};
