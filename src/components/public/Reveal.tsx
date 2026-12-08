"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

// Stepped entrances (docs/PIXEL_ART.md §7) as progressive enhancement: the
// server HTML is visible. After hydration a list that is still below the fold
// hides its items, then plays the CSS pop (4 held frames, 60ms stagger, see
// src/styles/pixel/site.css) once it scrolls into view. Lists already on
// screen, no-JS readers and reduced motion get no entrance at all.

type Props = { children: React.ReactNode; className?: string; as?: "div" | "ul" | "ol" };

/** A list whose RevealItems pop in one after another. */
export function RevealList({ children, className, as: Tag = "div" }: Props) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < innerHeight) return;
    el.querySelectorAll<HTMLElement>(".reveal-item").forEach((item, i) => item.style.setProperty("--i", String(i)));
    el.dataset.reveal = "wait";
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.dataset.reveal = "show";
        io.disconnect();
      },
      { rootMargin: "0px 0px -80px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag ref={ref as React.Ref<never>} className={className}>
      {children}
    </Tag>
  );
}

/** One child of a RevealList. */
export function RevealItem({
  children,
  className,
  style,
  as: Tag = "div",
}: { children: React.ReactNode; className?: string; style?: React.CSSProperties; as?: "div" | "li" }) {
  return (
    <Tag className={cn("reveal-item", className)} style={style}>
      {children}
    </Tag>
  );
}
