"use client";

import React, { useEffect, useState } from "react";
import { HiOutlineXMark } from "react-icons/hi2";
import { MdWhatsapp } from "react-icons/md";

const JOTFORM_CONTACT_URL = "https://form.jotform.com/252644934510052";
export const OPEN_CONTACT_POPUP_EVENT = "nobstacle:open-contact-popup";

export function dispatchOpenContactPopup() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_CONTACT_POPUP_EVENT));
  }
}

interface ContactPopupProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
}

export function ContactPopup({
  isOpen,
  onClose,
  title = "Get Started & Book a Demo",
  subtitle = "Leave your details and our team will reach out shortly.",
}: ContactPopupProps) {
  const [iframeLoaded, setIframeLoaded] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={title}
      className="fixed inset-x-3 bottom-3 z-[1050] flex h-[min(640px,calc(100dvh-5.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_70px_-16px_rgba(15,23,42,0.42)] ring-1 ring-slate-900/5 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[430px]"
    >
      {/* Popup Header */}
      <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-[#0f172a] via-[#1c3057] to-[#008069] px-4 py-3.5 text-white">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-[#25D366]">
            <MdWhatsapp className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              className="m-0 text-sm font-bold leading-snug text-white sm:text-base"
              style={{ color: "#ffffff" }}
            >
              {title}
            </h2>
            <p
              className="m-0 mt-0.5 text-xs leading-snug text-slate-200"
              style={{ color: "#e2e8f0" }}
            >
              {subtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close contact form"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/40"
        >
          <HiOutlineXMark className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Form Body */}
      <div className="relative flex-1 bg-white">
        {!iframeLoaded && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white text-slate-500">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-[#00a884]" />
            <span className="text-xs font-medium">Loading contact form...</span>
          </div>
        )}
        <iframe
          id="JotFormIFrame-252644934510052-Popup"
          title="Nobstacle Contact Form"
          src={JOTFORM_CONTACT_URL}
          onLoad={() => setIframeLoaded(true)}
          allow="geolocation; microphone; camera; fullscreen"
          frameBorder="0"
          scrolling="auto"
          className="block h-full w-full border-0"
          style={{
            minWidth: "100%",
            maxWidth: "100%",
            height: "100%",
            border: "none",
          }}
        />
      </div>
    </div>
  );
}
