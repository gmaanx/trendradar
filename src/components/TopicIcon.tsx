import {
  BatteryCharging,
  Blocks,
  Cloud,
  CodeXml,
  Coffee,
  Cpu,
  Keyboard,
  ShieldCheck,
  ShoppingBag,
  Watch,
  type LucideIcon,
} from "lucide-react";

const topics = new Map<string, [LucideIcon, string]>([
  ["Developer Tools", [CodeXml, "#72e1bf"]],
  ["Clean Energy", [BatteryCharging, "#a1b6ff"]],
  ["Cybersecurity", [ShieldCheck, "#efb66f"]],
  ["Consumer Wearables", [Watch, "#c4a2ff"]],
  ["Cloud Infrastructure", [Cloud, "#78ceef"]],
  ["Peripherals", [Keyboard, "#a3d98c"]],
  ["Web3 Commerce", [ShoppingBag, "#ed978a"]],
  ["Consumer Gadgets", [Coffee, "#daa989"]],
  ["Hardware", [Cpu, "#9abfff"]],
]);

export function TopicIcon({ category }: { category: string }) {
  const [Icon, color] = topics.get(category) ?? [Blocks, "#9eb2cc"];
  return (
    <span
      aria-hidden="true"
      className="inline-grid size-8 shrink-0 place-items-center rounded-lg"
      style={{ color, backgroundColor: color + "19" }}
    >
      <Icon size={17} strokeWidth={1.7} />
    </span>
  );
}
