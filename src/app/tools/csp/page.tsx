import type { Metadata } from "next";
import ToolShell from "@/components/tools/ToolShell";
import CspTool from "./CspTool";

export const metadata: Metadata = {
  title: "CSP# trace checker | Kavish Sathia",
  description:
    "Write a CSP# model, paste a trace, and see whether the model can produce it, with the events enabled at each step. In the browser.",
};

export default function CspPage() {
  return (
    <ToolShell slug="csp">
      <CspTool />
    </ToolShell>
  );
}
