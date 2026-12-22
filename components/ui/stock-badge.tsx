import { Badge } from "@/components/ui/badge";
import { stockLabel, stockLevel } from "@/lib/format";

export function StockBadge({ stock, onDemand, className }: { stock: number; onDemand?: boolean; className?: string }) {
  const level = stockLevel(stock, onDemand);
  return <Badge dot tone={level === "available" ? "success" : level === "low" ? "warning" : level === "onDemand" ? "neutral" : "danger"} className={className}>{stockLabel[level]}</Badge>;
}
