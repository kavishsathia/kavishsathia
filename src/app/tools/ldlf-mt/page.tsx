import type { Metadata } from "next";
import ToolShell from "@/components/tools/ToolShell";
import LdlfMtTool from "./LdlfMtTool";

export const metadata: Metadata = {
  title: "LDLf modulo theories | Kavish Sathia",
  description:
    "LDLf with linear integer predicates as atoms: Z3 finds which combinations can happen, and Lydia builds the automaton, in the browser.",
};

export default function LdlfMtPage() {
  return (
    <ToolShell slug="ldlf-mt">
      <LdlfMtTool />
    </ToolShell>
  );
}
