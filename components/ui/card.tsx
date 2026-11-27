import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Superficie clara con borde suave. `as` permite usar section/article/aside. */
export function Card({ as: Tag = "div", className, ...props }: { as?: "div" | "section" | "article" | "aside" } & ComponentProps<"div">) {
  return <Tag className={cn("rounded-card border border-line bg-surface", className)} {...props} />;
}
