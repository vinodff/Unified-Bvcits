"use client";

import { useReducedMotion as useMotionPreference } from "motion/react";
import { useHydrated } from "@/frontend/components/bridge/useHydrated";

// The server cannot read media queries. Match its markup on the first render,
// then switch to the user's motion preference once React owns the page.
export function useReducedMotion() {
  const preference = useMotionPreference();
  return useHydrated() && preference;
}
