import type { Metadata } from "next";
import ToolShell from "@/components/tools/ToolShell";
import CelTool from "./CelTool";

export const metadata: Metadata = {
  title: "CEL verifier | Kavish Sathia",
  description:
    "Check CEL expressions and policies for satisfiability, validity, equivalence and invariants with cel-java's verifier and Z3, in the browser.",
};

export default function CelPage() {
  return (
    <ToolShell slug="cel" related="cel/units">
      <CelTool />
    </ToolShell>
  );
}
