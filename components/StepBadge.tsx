import type { Step } from "@/lib/data";
import { STEPS } from "@/lib/data";

const STYLES: Record<Step, string> = {
  registered: "bg-gray-100 text-gray-600",
  pulled: "bg-sky-100 text-sky-700",
  summarized: "bg-indigo-100 text-indigo-700",
  checklist: "bg-amber-100 text-amber-700",
  signed: "bg-violet-100 text-violet-700",
  issued: "bg-emerald-100 text-emerald-700",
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
        flag === "abnormal" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
      }`}
    >
      {flag === "abnormal" ? "ผิดปกติ" : "ใกล้เกณฑ์"}
    </span>
  );
}
