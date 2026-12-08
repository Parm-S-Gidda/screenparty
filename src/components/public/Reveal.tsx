"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";

// Stepped pixel entrances (docs/PIXEL_ART.md §7): 4 held frames over 160ms,
// played once when scrolled into view. Reduced motion: no entrance at all.
const steps = (n: number) => (t: number) => (t >= 1 ? 1 : Math.floor(t * n) / n);
const POP = { duration: 0.16, ease: steps(4) };

const item: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: POP },
};
const itemReduced: Variants = {
  hidden: { opacity: 1 },
  show: { opacity: 1 },
};

type Props = { children: React.ReactNode; className?: string; as?: "div" | "ul" | "ol" };

/** A list whose children pop in one after another (60ms stagger). */
export function RevealList({ children, className, as = "div" }: Props) {
  const Tag = motion[as];
  return (
    <Tag
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-80px" }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}
    >
      {children}
    </Tag>
  );
}

/** One child of a RevealList (or a standalone reveal when used alone). */
export function RevealItem({
  children,
  className,
  style,
  as = "div",
}: { children: React.ReactNode; className?: string; style?: React.CSSProperties; as?: "div" | "li" }) {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  return (
    <Tag className={className} style={style} variants={reduce ? itemReduced : item}>
      {children}
    </Tag>
  );
}
