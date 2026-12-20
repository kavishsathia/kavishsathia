import type { Metadata } from "next";
import ToolShell from "@/components/tools/ToolShell";
import UnitsTool from "./UnitsTool";

export const metadata: Metadata = {
  title: "CEL translation units | Kavish Sathia",
  description:
    "Map concrete events to CSP events with CEL predicates, prove the mapping disjoint and exhaustive with cel-java's verifier and Z3, and translate sample events, in the browser.",
};

export default function CelUnitsPage() {
  return (
    <ToolShell slug="cel/units" related="cel">
      <UnitsTool />
    </ToolShell>
  );
}
