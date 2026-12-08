"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND_NAME } from "@/lib/constants";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { IconArrowRight, IconX } from "@/components/pixel/icons";

const NAV_LINKS = [
  { label: "Games", href: "/games" },
  { label: "How It Works", href: "/how-it-works" },
  { label: "Virtual Host", href: "/virtual-host" },
  { label: "Occasions", href: "/occasions" },
  { label: "Store", href: "/store" },
  { label: "Pricing", href: "/pricing" },
];

// Pixel site chrome (src/styles/pixel/site.css): a solid ink bar, game-menu
// links with a ▶ cursor, px-btn CTAs.
export function PublicNav() {
  const pathname = usePathname();
  // the menu belongs to the page it was opened on, so a route change closes it
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (v: boolean) => setOpenOn(v ? pathname : null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  // Escape closes the menu and hands focus back to the button
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpenOn(null);
      burgerRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="pixel site-nav relative z-40 w-full">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 lg:h-20">
        <Link href="/" className="site-logo font-display flex items-center gap-2 leading-none">
          <PixelSprite avatarId="party" size={32} paused className="site-logo-sprite" />
          <span>
            <span style={{ color: "var(--p-mustard-2)" }}>{BRAND_NAME.slice(0, 6)}</span>
            <span style={{ color: "var(--p-coral-2)" }}>{BRAND_NAME.slice(6)}</span>
          </span>
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center xl:flex">
          {NAV_LINKS.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className="site-nav-link font-hand"
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-4 xl:flex">
          <Link href="/join" className="px-btn site-btn site-btn--ink site-btn--sm">
            Join a Game
          </Link>
          <Link href="/signup" className="px-btn site-btn site-btn--mustard site-btn--sm">
            Host Free
          </Link>
        </div>

        <button
          ref={burgerRef}
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen(!open)}
          className="site-burger flex h-11 w-11 items-center justify-center xl:hidden"
        >
          {open ? <IconX size={32} /> : <span aria-hidden className="site-burger-bars" />}
        </button>
      </div>

      {open && (
        <nav id="mobile-nav" aria-label="Mobile navigation" className="site-menu xl:hidden">
          <div className="flex flex-col px-5 py-4">
            {NAV_LINKS.map(({ label, href }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={isActive(href) ? "page" : undefined}
                className="site-menu-link font-hand"
              >
                <IconArrowRight size={16} className="site-menu-cursor" />
                {label}
              </Link>
            ))}
            <div className="site-menu-ctas mt-4 grid grid-cols-2 gap-4 pt-5">
              <Link href="/join" onClick={() => setOpen(false)} className="px-btn site-btn site-btn--ink site-btn--sm">
                Join a Game
              </Link>
              <Link href="/signup" onClick={() => setOpen(false)} className="px-btn site-btn site-btn--mustard site-btn--sm">
                Host Free
              </Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
