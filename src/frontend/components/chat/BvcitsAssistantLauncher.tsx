"use client";

import React, { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { Mic, X, ChevronRight } from "lucide-react";
import BvcitsAiAvatar from "./BvcitsAiAvatar";
import BvcitsAssistantModal from "./BvcitsAssistantModal";
import { tri, type Lang } from "@/shared/bridge/shared";
import { assistantCookieLanguage, DEFAULT_CHAT_LANGUAGE } from "@/shared/campus-agent/language";

// A dashboard layout survives client-side navigation. Observe link changes
// here so /dashboard?assistant=1 also works from inside the dashboard.
function AssistantLink({ open }: { open: () => void }) {
  const search = useSearchParams();
  useEffect(() => {
    if (search.get("assistant") !== "1") return;
    open();
    const url = new URL(window.location.href);
    url.searchParams.delete("assistant");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [search, open]);
  return null;
}

export default function BvcitsAssistantLauncher({
  inline = false,
  bubble = true,
  eventOnly = false,
  label,
}: {
  inline?: boolean;
  /** The map provides its own button in the toolbar. */
  eventOnly?: boolean;
  /** The public site shows a greeting. The dashboard turns it off. */
  bubble?: boolean;
  /** Button label, translated by the dashboard. */
  label?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [showBubble, setShowBubble] = useState(false);
  const [language, setLanguage] = useState<Lang>(DEFAULT_CHAT_LANGUAGE);
  const lastPortalLanguage = React.useRef<Lang | undefined>(undefined);
  const buttonLabel = label ?? tri(language, "AI assistant", "AI సహాయకుడు", "AI सहायक");

  // Keep the visitor's in-chat selection on reopen until the portal preference changes.
  const syncLanguage = React.useCallback(() => {
    let cookies = "";
    try { cookies = document.cookie; } catch { /* Cookies may be disabled. */ }
    const current = assistantCookieLanguage(cookies);
    if (lastPortalLanguage.current === current) return;
    lastPortalLanguage.current = current;
    setLanguage(current);
  }, []);

  // Show greeting after 2s
  useEffect(() => {
    if (!bubble) return;
    const t = setTimeout(() => {
      syncLanguage();
      setShowBubble(true);
    }, 2000);
    return () => clearTimeout(t);
  }, [bubble, syncLanguage]);

  // "Ask CampusBridge" and other links open this same assistant: either by an event
  // on the current page or with ?assistant=1 in the address.
  const open = React.useCallback(() => {
    syncLanguage();
    setIsOpen(true);
    setShowBubble(false);
  }, [syncLanguage]);
  useEffect(() => {
    window.addEventListener("bvcits:open-assistant", open);
    return () => window.removeEventListener("bvcits:open-assistant", open);
  }, [open]);

  // Unlock browser audio autoplay restriction on user click
  const handleOpenModal = () => {
    if (typeof window !== "undefined") {
      try {
        const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContext) {
          const ctx = new AudioContext();
          ctx.resume().then(() => ctx.close());
        }
      } catch {
        // ignore
      }
      try {
        const dummy = new Audio();
        dummy.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
        dummy.play().catch(() => {});
      } catch {
        // ignore
      }
      try {
        if ("speechSynthesis" in window) {
          const u = new SpeechSynthesisUtterance("");
          window.speechSynthesis.speak(u);
        }
      } catch {
        // ignore
      }
    }
    open();
  };

  const assistant = <>
    <Suspense fallback={null}><AssistantLink open={open} /></Suspense>
    <BvcitsAssistantModal isOpen={isOpen} onClose={() => setIsOpen(false)}
      preferredLang={language} onLanguageChange={setLanguage} />
  </>;
  if (eventOnly) return assistant;

  return (
    <>
      <div className={inline
        ? "flex justify-center bg-surface-subtle pb-8"
        : "fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5 sm:bottom-6 sm:right-6"
      }>
        {/* Simple greeting bubble */}
        <AnimatePresence>
          {!inline && showBubble && !isOpen && (
            <motion.div
              lang={language}
              initial={{ opacity: 0, y: 12, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.92 }}
              className="relative max-w-[240px] rounded-2xl bg-white border border-gray-200 p-3 shadow-xl"
            >
              <button
                type="button"
                aria-label={tri(language, "Dismiss greeting", "స్వాగతం మూసివేయండి", "स्वागत संदेश बंद करें")}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowBubble(false);
                }}
                className="absolute top-2 right-2 text-gray-400 hover:text-gray-600"
              >
                <X className="h-3 w-3" />
              </button>

              <p className="text-sm font-semibold text-navy pr-4">
                {tri(language, "Hello!", "నమస్కారం!", "नमस्ते!")}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {tri(language, "Need help with fees, admissions or directions?", "ఫీజులు, అడ్మిషన్ లేదా దారి గురించి అడగండి.", "फ़ीस, प्रवेश या रास्ते के बारे में पूछें।")}
              </p>

              <button
                type="button"
                onClick={handleOpenModal}
                className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-navy to-crimson py-2 text-xs font-bold text-white hover:brightness-110"
              >
                {tri(language, "Ask the assistant", "మాట్లాడండి", "सहायक से पूछें")} <ChevronRight className="h-3 w-3" />
              </button>

              <div className="absolute -bottom-1.5 right-6 h-3 w-3 rotate-45 border-r border-b border-gray-200 bg-white" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Button */}
        <motion.button
          type="button"
          onClick={() => {
            if (isOpen) {
              setIsOpen(false);
            } else {
              handleOpenModal();
            }
          }}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          className="group relative flex items-center justify-center rounded-full bg-gradient-to-br from-navy to-crimson p-1 text-white shadow-xl shadow-navy/25 hover:shadow-2xl"
          aria-label={buttonLabel}
        >
          {/* Glow */}
          <span className="absolute -inset-1 rounded-full bg-gradient-to-r from-gold-400 via-crimson to-gold-400 opacity-50 blur-sm group-hover:opacity-80" />

          <div className="relative flex items-center gap-2 rounded-full bg-navy-900 px-3.5 py-2.5">
            <BvcitsAiAvatar size="sm" showStatus={false} />
            <span className="hidden sm:block text-xs font-bold text-gold-300">{buttonLabel}</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-crimson">
              <Mic className="h-4 w-4" />
            </span>
          </div>
        </motion.button>
      </div>

      {assistant}
    </>
  );
}
