import type { Metadata } from "next";
import ToolShell from "@/components/tools/ToolShell";
import LdlfTool from "./LdlfTool";

export const metadata: Metadata = {
  title: "LDLf | Kavish Sathia",
  description: "Turn a Linear Dynamic Logic formula over finite traces into an automaton, in the browser.",
};

export default function LdlfPage() {
  return (
    <ToolShell slug="ldlf">
      <LdlfTool />
    </ToolShell>
  );
}
