import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

export default function Navbar() {
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      setScrolled(window.scrollY > 10);
      setProgress(max > 0 ? (window.scrollY / max) * 100 : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const linkClass = (path) =>
    `px-3 py-2 text-sm font-medium rounded-md transition ${
      pathname === path
        ? "text-[var(--primary)] bg-[var(--primary-soft)]"
        : "text-[var(--text)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)]"
    }`;

  return (
    <nav
      className={`sticky top-0 z-50 backdrop-blur border-b border-[var(--border)] transition-all duration-300 ${
        scrolled ? "bg-white/95 shadow-lg" : "bg-white"
      }`}
    >
      <div
        className={`max-w-6xl mx-auto px-4 md:px-6 flex justify-between items-center gap-4 transition-all duration-300 ${
          scrolled ? "py-1.5" : "py-3"
        }`}
      >
        <Link to="/" className="flex items-center gap-3 min-w-0">
          <img
            src="/images/logo.png"
            alt="University of Lucknow"
            className={`object-contain shrink-0 transition-all duration-300 ${
              scrolled ? "h-10 w-10" : "h-12 w-12 md:h-14 md:w-14"
            }`}
          />
          <span className="flex flex-col min-w-0 leading-tight">
            <span className="text-sm md:text-base font-bold text-[var(--primary)] truncate font-['Playfair_Display',serif]">
              Faculty of Engineering and Technology
            </span>
            <span className="text-[11px] md:text-xs text-[var(--text-muted)] tracking-wide">
              University of Lucknow · Grievance Portal
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-1 md:gap-2 shrink-0">
          <Link to="/" className={`${linkClass("/")} hidden sm:inline-block`}>Home</Link>
          <Link to="/team" className={linkClass("/team")}>Team</Link>
          <Link
            to="/login"
            className="border border-[var(--primary)] text-[var(--primary)] px-3 py-1.5 md:px-4 rounded-md text-sm font-semibold hover:bg-[var(--primary-soft)] transition"
          >
            Login
          </Link>
          <Link
            to="/signup"
            className="bg-[var(--primary)] text-white px-3 py-1.5 md:px-4 rounded-md text-sm font-semibold hover:bg-[var(--primary-dark)] hover:-translate-y-0.5 transition"
          >
            Sign Up
          </Link>
        </div>
      </div>
      {/* scroll progress */}
      <div className="absolute bottom-0 left-0 h-[3px] bg-[var(--accent)]" style={{ width: `${progress}%` }} />
    </nav>
  );
}