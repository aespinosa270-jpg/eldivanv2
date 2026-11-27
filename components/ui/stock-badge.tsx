import { Badge } from "@/components/ui/badge";
import { stockLabel, stockLevel } from "@/lib/format";

export function StockBadge({ stock, className }: { stock: number; className?: string }) {
  const level = stockLevel(stock);
  return <Badge dot tone={level === "available" ? "success" : level === "low" ? "warning" : "danger"} className={className}>{stockLabel[level]}</Badge>;
}
