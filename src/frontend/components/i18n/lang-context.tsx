"use client";

import { createContext, useContext } from "react";
import { tri, type Lang } from "@/shared/bridge/shared";

const LangContext = createContext<Lang>("en");

/** Provides the selected language to nested client panels without threading props. */
export const LangProvider = LangContext.Provider;

export function useLang(): Lang {
  return useContext(LangContext);
}

export function useT() {
  const lang = useContext(LangContext);
  return (en: string, te: string, hi: string) => tri(lang, en, te, hi);
}
