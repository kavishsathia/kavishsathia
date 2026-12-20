import type { Metadata } from "next";
import ToolShell from "@/components/tools/ToolShell";
import DafnyTool from "./DafnyTool";

export const metadata: Metadata = {
  title: "Dafny | Kavish Sathia",
  description: "Write a Dafny program with a specification and verify it as you type, in the browser.",
};

export default function DafnyPage() {
  return (
    <ToolShell slug="dafny">
      <DafnyTool />
    </ToolShell>
  );
}
