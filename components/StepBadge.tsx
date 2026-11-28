import type { Step } from "@/lib/data";
import { STEPS } from "@/lib/data";

const STYLES: Record<Step, string> = {
  registered: "bg-gray-100 text-gray-600",
  pulled: "bg-[#d6f1fb] text-[#0a7ea4]",
  summarized: "bg-[#e4e1fd] text-[#4b3fc4]",
  checklist: "bg-[#ffecc7] text-[#a86400]",
  signed: "bg-[#dde9ff] text-[#1f57c4]",
  issued: "bg-[#d3f5e0] text-[#1b7a4b]",
};

export function stepLabel(s: Step): string {
  return STEPS.find((x) => x.key === s)?.label ?? s;
}

export default function StepBadge({ step }: { step: Step }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${STYLES[step]}`}>
      {stepLabel(step)}
    </span>
  );
}

export function FlagTag({ flag }: { flag: "normal" | "borderline" | "abnormal" }) {
  if (flag === "normal") return null;
  return (
    <span
      className={`ml-2 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
        flag === "abnormal" ? "bg-[#fde4e4] text-[#c0392b]" : "bg-[#ffecc7] text-[#a86400]"
      }`}
    >
      {flag === "abnormal" ? "ผิดปกติ" : "ใกล้เกณฑ์"}
    </span>
  );
}
