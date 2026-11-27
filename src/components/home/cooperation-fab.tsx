"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Handshake } from "lucide-react";
import { EASING } from "@/lib/easing";

/**
 * Floating "Співпраця" pill on the homepage — fixed bottom-left (the cookie
 * banner lives bottom-right), stays put while scrolling, links to the B2B
 * page. Rounded and compact so it never blocks the content it floats over.
 */
export function CooperationFab() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: 1.4, duration: 0.6, ease: EASING.smooth }}
      className="fixed bottom-5 left-5 lg:bottom-7 lg:left-7 z-40"
    >
      <Link
        href="/cooperation"
        aria-label="Співпраця з Batch"
        className="group flex items-center gap-2.5 rounded-full bg-[var(--color-text-primary)] text-[var(--color-text-inverse)] h-12 lg:h-14 pl-3.5 pr-5 shadow-[0_10px_30px_-8px_rgba(0,0,0,0.45)] hover:opacity-90 transition-opacity"
      >
        <span className="grid h-7 w-7 lg:h-8 lg:w-8 place-items-center rounded-full bg-white/15 shrink-0">
          <Handshake className="h-4 w-4 lg:h-[18px] lg:w-[18px]" strokeWidth={1.7} />
        </span>
        <span className="text-[13px] lg:text-sm tracking-[0.04em] font-medium">
          Співпраця
        </span>
      </Link>
    </motion.div>
  );
}
