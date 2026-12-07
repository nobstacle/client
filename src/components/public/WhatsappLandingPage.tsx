"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { MdWhatsapp } from "react-icons/md";
import {
  HiOutlineUsers,
  HiOutlineMegaphone,
  HiOutlineDocumentCheck,
  HiOutlineCurrencyDollar,
  HiOutlineChartBar,
  HiOutlineArrowRight,
  HiOutlineCalendarDays,
  HiOutlineSparkles,
} from "react-icons/hi2";
import Header from "@/components/home/Header";
import Footer from "@/components/home/Footer";
import { ContactPopup, OPEN_CONTACT_POPUP_EVENT } from "@/components/public/ContactPopup";
import "@/styles/home.css";

const FEATURES = [
  {
    title: "Team Collaboration",
    description:
      "Let your entire team manage customer conversations through one shared WhatsApp account.",
    Icon: HiOutlineUsers,
    accentBg: "bg-emerald-50",
    accentText: "text-[#008069]",
    accentBorder: "border-emerald-100",
  },
  {
    title: "Easy Campaign Creation",
    description:
      "Create and send WhatsApp marketing campaigns using all supported message formats and templates.",
    Icon: HiOutlineMegaphone,
    accentBg: "bg-sky-50",
    accentText: "text-[#3b5998]",
    accentBorder: "border-sky-100",
  },
  {
    title: "Template Management",
    description:
      "Create, organize, and manage your WhatsApp-approved message templates in one simple place.",
    Icon: HiOutlineDocumentCheck,
    accentBg: "bg-teal-50",
    accentText: "text-teal-700",
    accentBorder: "border-teal-100",
  },
  {
    title: "Campaign Cost Tracking",
    description:
      "Know exactly how much your campaigns cost, without complicated spreadsheets.",
    Icon: HiOutlineCurrencyDollar,
    accentBg: "bg-amber-50",
    accentText: "text-amber-700",
    accentBorder: "border-amber-100",
  },
  {
    title: "Delivery Statistics",
    description:
      "Monitor campaign delivery and performance so you always know what's happening.",
    Icon: HiOutlineChartBar,
    accentBg: "bg-indigo-50",
    accentText: "text-indigo-700",
    accentBorder: "border-indigo-100",
  },
];

export function WhatsappLandingPage() {
  const [contactOpen, setContactOpen] = useState(false);

  const openContactPopup = useCallback(() => {
    if (typeof window !== "undefined" && typeof (window as any).gtag === "function") {
      (window as any).gtag("event", "conversion", {
        send_to: "AW-17688003710/AbCdEfGhIjKLMn",
      });
    }
    setContactOpen(true);
  }, []);

  useEffect(() => {
    const handleOpen = () => setContactOpen(true);
    window.addEventListener(OPEN_CONTACT_POPUP_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_CONTACT_POPUP_EVENT, handleOpen);
  }, []);

  return (
    <div
      className="min-h-dvh flex flex-col bg-[#f8fafc] text-slate-900 overflow-x-hidden"
      style={{ fontFamily: "var(--font-sans)" }}
    >
      <Header theme="light" onBookDemoClick={openContactPopup} />

      <main className="flex-1">
        {/* ── Hero Section ──────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#f2fbf6] to-[#f8fafc] pt-28 pb-12 sm:pt-32 sm:pb-16 lg:pt-36 lg:pb-20">
          {/* Subtle architectural dot backdrop */}
          <div className="pointer-events-none absolute inset-0 opacity-[0.04] bg-[radial-gradient(#00a884_1.5px,transparent_1.5px)] [background-size:24px_24px]" />
          {/* Soft ambient emerald & navy glows */}
          <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[36rem] -translate-x-1/2 rounded-full bg-[#00a884]/12 blur-[110px]" />
          <div className="pointer-events-none absolute top-40 right-0 h-64 w-64 rounded-full bg-[#3b5998]/8 blur-[100px]" />

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-3xl text-center">
              {/* Top Pill */}
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-4 py-1.5 text-xs font-semibold tracking-wide text-[#008069] shadow-xs sm:text-sm">
                <MdWhatsapp className="h-4 w-4 text-[#00a884]" aria-hidden="true" />
                <span>Nobstacle WhatsApp for Teams</span>
              </div>

              {/* Headline */}
              <h1
                className="mb-4 text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-6xl"
                style={{ fontFamily: "var(--font-display)", lineHeight: 1.1 }}
              >
                WhatsApp.{" "}
                <span className="bg-gradient-to-r from-[#00a884] to-[#16a34a] bg-clip-text text-transparent">
                  Simplified.
                </span>
              </h1>

              {/* Subheadline */}
              <p className="mb-5 text-lg font-semibold text-[#3b5998] sm:text-xl lg:text-2xl">
                One platform. Your whole team. Complete control.
              </p>

              {/* Lead Copy */}
              <p className="mx-auto mb-3 max-w-2xl text-base font-semibold text-slate-800 sm:text-lg">
                Your team&apos;s WhatsApp communication, all in one place.
              </p>
              <p className="mx-auto mb-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base sm:leading-7">
                Manage your WhatsApp Business account as a team, create and send
                marketing campaigns, manage approved message templates, and
                track every campaign&apos;s performance and costs.
              </p>
              <p className="mx-auto mb-6 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Everything you need to communicate with customers professionally.
                Nothing you don&apos;t.
              </p>

              {/* Tagline Badge */}
              <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs sm:text-sm">
                <HiOutlineSparkles className="h-4 w-4 text-[#00a884]" aria-hidden="true" />
                <span>Less complexity. More communication.</span>
              </div>

              {/* Hero CTAs */}
              <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center sm:gap-4">
                <button
                  type="button"
                  onClick={openContactPopup}
                  style={{ color: "#ffffff" }}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#00a884] px-7 py-3.5 text-base font-semibold text-white shadow-[0_12px_28px_-10px_rgba(0,168,132,0.7)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#008f72] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#00a884]/40"
                >
                  <span>Get Started</span>
                  <HiOutlineArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={openContactPopup}
                  style={{ color: "#1e293b" }}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-7 py-3.5 text-base font-semibold text-slate-800 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3b5998] hover:bg-slate-50 hover:text-[#3b5998] focus:outline-none focus:ring-2 focus:ring-[#3b5998]/30"
                >
                  <HiOutlineCalendarDays className="h-4 w-4" aria-hidden="true" />
                  <span>Book a Demo</span>
                </button>
              </div>
            </div>

            {/* ── Dashboard Visual Showcase ─────────────────────────────────── */}
            <div className="mx-auto mt-10 max-w-5xl sm:mt-14 lg:mt-16">
              <div className="relative rounded-2xl border border-emerald-200/70 bg-white/90 p-2 shadow-[0_30px_80px_-32px_rgba(15,23,42,0.28)] ring-1 ring-slate-900/5 sm:rounded-3xl sm:p-3">
                <div className="overflow-hidden rounded-xl border border-slate-100 bg-white sm:rounded-2xl">
                  <Image
                    src="/whatsapp-team-growth-dashboard-4k.webp?v=2"
                    alt="WhatsApp Team Growth Dashboard — manage team conversations, templates, campaigns, delivery analytics, and costs in one platform"
                    width={3840}
                    height={2560}
                    priority
                    unoptimized
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 92vw, 1024px"
                    className="block h-auto w-full"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Features Grid Section ─────────────────────────────────────────── */}
        <section className="border-t border-slate-200/70 bg-white py-14 sm:py-20 lg:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto mb-10 max-w-2xl text-center sm:mb-14">
              <span className="mb-3 inline-block rounded-full bg-slate-100 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#3b5998]">
                Core Capabilities
              </span>
              <h2
                className="mb-3 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl lg:text-4xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Everything you need. Nothing you don&apos;t.
              </h2>
              <p className="text-sm text-slate-600 sm:text-base">
                Purpose-built tools for teams managing customer conversations and
                WhatsApp campaigns together.
              </p>
            </div>

            {/* Responsive balanced grid: 1 col mobile, 2 cols tablet, 3+2 balanced bento on laptop */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-6 lg:gap-6">
              {FEATURES.map((feature, index) => {
                const Icon = feature.Icon;
                const colSpanClass =
                  index < 3
                    ? "lg:col-span-2"
                    : index === 3
                      ? "lg:col-span-3"
                      : "sm:col-span-2 lg:col-span-3";

                return (
                  <article
                    key={feature.title}
                    className={`group flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_8px_30px_-20px_rgba(15,23,42,0.22)] transition-all duration-200 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-[0_20px_45px_-22px_rgba(0,168,132,0.25)] sm:p-7 ${colSpanClass}`}
                  >
                    <div
                      className={`mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl border ${feature.accentBg} ${feature.accentText} ${feature.accentBorder} transition-transform duration-200 group-hover:scale-105`}
                    >
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>

                    <h3
                      className="mb-2.5 text-lg font-bold text-slate-900 sm:text-xl"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {feature.title}
                    </h3>

                    <p className="m-0 text-sm leading-relaxed text-slate-600 sm:text-[0.95rem] sm:leading-7">
                      {feature.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── Philosophy & Final CTA Section ────────────────────────────────── */}
        <section className="bg-[#f8fafc] py-14 sm:py-20 lg:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f172a] via-[#1c3057] to-[#0d4a3e] px-6 py-12 text-center shadow-[0_32px_80px_-28px_rgba(15,23,42,0.55)] sm:px-12 sm:py-16 lg:px-16 lg:py-20">
              {/* Soft decorative glows */}
              <div className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-[#00a884]/25 blur-[90px]" />
              <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#3b5998]/30 blur-[90px]" />

              <div className="relative z-10 mx-auto max-w-2xl">
                <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-200 backdrop-blur-xs">
                  <MdWhatsapp className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                  <span>Built for Real Teams</span>
                </div>

                <h2
                  className="mb-5 text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl"
                  style={{ fontFamily: "var(--font-display)", color: "#ffffff" }}
                >
                  Powerful WhatsApp management doesn&apos;t have to be
                  complicated.
                </h2>

                <p className="mb-3 text-sm leading-relaxed text-slate-200 sm:text-base sm:leading-7">
                  We believe business communication tools should make your life
                  easier, not give you another system to learn.
                </p>

                <p className="mb-7 text-sm leading-relaxed text-slate-200 sm:text-base sm:leading-7">
                  That&apos;s why we focus on the features your team actually
                  needs, wrapped in a clean, straightforward experience.
                </p>

                <p className="mb-9 text-base font-bold tracking-tight text-white sm:text-lg lg:text-xl">
                  Get your team on WhatsApp. Keep things simple. Get things done.
                </p>

                <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center sm:gap-4">
                  <button
                    type="button"
                    onClick={openContactPopup}
                    style={{ color: "#ffffff" }}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#00a884] px-7 py-3.5 text-base font-semibold text-white shadow-[0_14px_30px_-10px_rgba(0,168,132,0.75)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#00bf96] hover:text-white focus:outline-none focus:ring-2 focus:ring-emerald-300/60"
                  >
                    <span>Get Started</span>
                    <HiOutlineArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={openContactPopup}
                    style={{ color: "#ffffff" }}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-7 py-3.5 text-base font-semibold text-white backdrop-blur-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-white/60 hover:bg-white/20 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/40"
                  >
                    <HiOutlineCalendarDays className="h-4 w-4" aria-hidden="true" />
                    <span>Book a Demo</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer onBookDemoClick={openContactPopup} />

      <ContactPopup
        isOpen={contactOpen}
        onClose={() => setContactOpen(false)}
      />
    </div>
  );
}
