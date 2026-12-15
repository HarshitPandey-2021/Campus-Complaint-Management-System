import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, EyeOff, Search, ShieldCheck } from "lucide-react";
import { Reveal } from "./motion";
import { serif } from "../../utils/authStyles";

const points = [
  { icon: EyeOff, text: "Send anonymous. Your name stays off the office view." },
  { icon: Search, text: "Follow every complaint from received to closed." },
  { icon: ShieldCheck, text: "One written record, routed to the concerned section." },
];

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen bg-[var(--background)] lg:grid lg:grid-cols-[1fr_1fr]">
      {/* Brand panel (desktop) */}
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden text-white bg-gradient-to-br from-[#580018] via-[#800020] to-[#001F65] lg:sticky lg:top-0 lg:h-screen self-start p-12">
        <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#DD8701]/15 blur-3xl anim-blob" />
        <div className="absolute bottom-0 right-0 h-[26rem] w-[26rem] rounded-full bg-[#2f55c9]/25 blur-3xl anim-blob-slow" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)", backgroundSize: "22px 22px" }}
        />

        <Link to="/" className="relative z-10 flex items-center gap-3 !text-white hover:!text-white">
          <span className="h-14 w-14 shrink-0 rounded-full bg-white p-1 ring-2 ring-[#DD8701]">
            <img src="/images/logo.png" alt="University of Lucknow" className="h-full w-full object-contain" />
          </span>
          <span className="leading-tight">
            <span className={`block text-lg font-bold text-white ${serif}`}>
              Faculty of Engineering and Technology
            </span>
            <span className="block text-xs text-white/85 tracking-wide">
              University of Lucknow · Grievance Portal
            </span>
          </span>
        </Link>

        <div className="relative z-10">
          <Reveal>
            <h2 className={`text-5xl font-bold leading-[1.1] text-white ${serif}`}>
              Your voice,
              <br />
              <span className="text-[#F2BD55]">on record.</span>
            </h2>
          </Reveal>
          <ul className="mt-8 space-y-4 max-w-md">
            {points.map(({ icon: Icon, text }, i) => (
              <Reveal as="li" key={text} delay={150 + i * 120} variant="left" className="flex items-start gap-3">
                <span className="h-9 w-9 shrink-0 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center">
                  <Icon className="w-4 h-4 text-[#F2BD55]" />
                </span>
                <span className="text-sm text-white/90 leading-relaxed pt-1.5">{text}</span>
              </Reveal>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-white/70">
          © {new Date().getFullYear()} Faculty of Engineering and Technology, University of Lucknow
        </p>
      </aside>

      {/* Form side */}
      <main className="min-h-screen flex flex-col">
        {/* Mobile brand bar */}
        <Link
          to="/"
          className="lg:hidden flex items-center gap-3 px-4 py-3 !text-white hover:!text-white bg-gradient-to-r from-[#800020] to-[#001F65] border-b-4 border-[var(--accent)]"
        >
          <span className="h-10 w-10 rounded-full bg-white p-0.5 shrink-0">
            <img src="/images/logo.png" alt="University of Lucknow" className="h-full w-full object-contain" />
          </span>
          <span className="leading-tight min-w-0">
            <span className={`block text-sm font-bold text-white ${serif}`}>
              Faculty of Engineering and Technology
            </span>
            <span className="block text-[11px] text-white/85">Grievance Portal</span>
          </span>
        </Link>

        {/* Back link: visible on all screen sizes */}
        <div className="px-4 sm:px-6 pt-4 lg:pt-6">
          <Link
            to="/"
            className="group inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-[var(--primary)]"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back to portal
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center px-4 pt-4 pb-10">
          <Reveal variant="zoom" className="w-full max-w-md">
            <div className="relative bg-white border border-[var(--border)] rounded-2xl shadow-xl overflow-hidden">
              <div className="h-1.5 bg-gradient-to-r from-[var(--primary)] via-[var(--accent)] to-[var(--secondary)] anim-gradient" />
              <div className="p-6 sm:p-8">
                <h1 className={`text-3xl font-bold text-[var(--primary)] ${serif}`}>{title}</h1>
                {subtitle && <p className="mt-1.5 mb-6 text-sm text-[var(--text-muted)]">{subtitle}</p>}
                {children}
                {footer && <div className="mt-6 text-center text-sm text-[var(--text-muted)]">{footer}</div>}
              </div>
            </div>
          </Reveal>
        </div>
      </main>
    </div>
  );
}