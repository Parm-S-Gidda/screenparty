import { Mascot, type MascotExpression } from "@/components/cartoon/Mascot";
import { cn } from "@/lib/utils";

// Renders the player's cartoon mascot. Kept as AvatarBadge so every game view
// (trivia, TTAL, WYR, lobby, phone) upgrades without touching call sites.
export function AvatarBadge({
  avatarId,
  size = "md",
  expression = "idle",
  className,
}: {
  avatarId: string;
  size?: "sm" | "md" | "lg" | "xl";
  expression?: MascotExpression;
  className?: string;
}) {
  // whole-number scales of the 32px sprite (1x-4x); on the big screen
  // sprites.css bumps sm/md up one scale (pass className="px-fixed-size" to opt out)
  const sizes = { sm: 32, md: 64, lg: 96, xl: 128 };
  return (
    <Mascot
      avatarId={avatarId}
      expression={expression}
      size={sizes[size]}
      animate={size !== "sm"}
      className={cn(className)}
    />
  );
}
