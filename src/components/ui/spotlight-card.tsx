"use client";

import { useRef, type HTMLAttributes, type MouseEvent } from "react";
import { cn } from "@/lib/format";

/**
 * Bento card whose 1px border lights up in emerald around the cursor.
 * The glow is a radial-gradient positioned with CSS variables, so mouse moves never re-render React.
 */
export function SpotlightCard({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement | null>(null);

  const onMove = (event: MouseEvent<HTMLDivElement>) => {
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    node.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    node.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
  };

  return (
    <div ref={ref} onMouseMove={onMove} className={cn("spotlight-card group relative rounded-xl p-px", className)} {...props}>
      <div className="relative h-full rounded-[11px] bg-surface">{children}</div>
    </div>
  );
}
