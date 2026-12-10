import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

export default function Navbar() {
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      setScrolled(window.scrollY > 10);
      setProgress(max > 0 ? (window.scrollY / max) * 100 : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // close mobile menu on route change
  useEffect(() => setOpen(false), [pathname]);

  const linkClass = (path) =>
    `px-3 py-2 text-sm font-medium rounded-md transition ${
      pathname === path
        ? "text-[var(--primary)] bg-[var(--primary-soft)]"
        : "text-[var(--text)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)]"
    }`;

  return (
    <>
      <nav
        className={`fixed top-0 inset-x-0 z-50 backdrop-blur border-b border-[var(--border)] transition-all duration-300 ${
          scrolled ? "bg-white/95 shadow-lg" : "bg-white"
        }`}
      >
        <div
          className={`max-w-6xl mx-auto px-4 md:px-6 flex justify-between items-center gap-3 transition-all duration-300 ${
            scrolled ? "py-1.5" : "py-2 md:py-3"
          }`}
        >
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img
              src="/images/logo.png"
              alt="University of Lucknow"
              className={`object-contain shrink-0 transition-all duration-300 ${
                scrolled ? "h-9 w-9 md:h-10 md:w-10" : "h-10 w-10 md:h-14 md:w-14"
              }`}
            />
            <span className="flex flex-col min-w-0 leading-tight">
              <span className="text-[13px] sm:text-sm md:text-base font-bold text-[var(--primary)] font-['Playfair_Display',serif] md:truncate">
                Faculty of Engineering and Technology
              </span>
              <span className="hidden sm:block text-[11px] md:text-xs text-[var(--text-muted)] tracking-wide">
                University of Lucknow · Grievance Portal
              </span>
            </span>
          </Link>

          {/* Desktop links */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <Link to="/" className={linkClass("/")}>Home</Link>
            <Link to="/team" className={linkClass("/team")}>Team</Link>
            <Link
              to="/login"
              className="border border-[var(--primary)] text-[var(--primary)] px-4 py-1.5 rounded-md text-sm font-semibold hover:bg-[var(--primary-soft)] transition"
            >
              Login
            </Link>
            <Link
              to="/signup"
              className="bg-[var(--primary)] text-white px-4 py-1.5 rounded-md text-sm font-semibold hover:bg-[var(--primary-dark)] hover:-translate-y-0.5 transition"
            >
              Sign Up
            </Link>
          </div>

          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label="Toggle menu"
            aria-expanded={open}
            className="md:hidden shrink-0 p-2 rounded-md text-[var(--primary)] hover:bg-[var(--primary-soft)] transition"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>

        {/* Mobile menu */}
        <div
          className={`md:hidden overflow-hidden transition-all duration-300 ${
            open ? "max-h-72 border-t border-[var(--border)]" : "max-h-0"
          }`}
        >
          <div className="px-4 py-3 flex flex-col gap-2">
            <Link to="/" className={linkClass("/")}>Home</Link>
            <Link to="/team" className={linkClass("/team")}>Team</Link>
            <div className="flex gap-2 pt-1">
              <Link
                to="/login"
                className="flex-1 text-center border border-[var(--primary)] text-[var(--primary)] px-4 py-2 rounded-md text-sm font-semibold hover:bg-[var(--primary-soft)] transition"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="flex-1 text-center bg-[var(--primary)] text-white px-4 py-2 rounded-md text-sm font-semibold hover:bg-[var(--primary-dark)] transition"
              >
                Sign Up
              </Link>
            </div>
          </div>
        </div>

        {/* scroll progress */}
        <div
          className="absolute bottom-0 left-0 h-[3px] bg-[var(--accent)]"
          style={{ width: `${progress}%` }}
        />
      </nav>

      {/* spacer so page content doesn't hide under the fixed navbar */}
      <div aria-hidden="true" className="h-[58px] md:h-[81px]" />
    </>
  );
}