import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/common/NavBar";
import { Reveal, CountUp, useInView } from "../components/common/Motion";
import {
  FileText, Search, Lock, EyeOff, UserCheck, ShieldCheck, Star, ArrowRight,
  CheckCircle2, Clock, Building2, FlaskConical, GraduationCap, Library,
  Landmark, MessageSquare, ChevronDown, Route, Inbox,
} from "lucide-react";

const serif = "font-['Playfair_Display',serif]";

const typed = ["hostel", "laboratory", "classroom", "library", "campus"];

const trust = [
  { title: "One written record", desc: "No chats or forwards. The office works from one record.", icon: FileText },
  { title: "Live status", desc: "Received, in review or closed. Check it any time.", icon: Search },
  { title: "Anonymous option", desc: "Your name stays off the office view.", icon: EyeOff },
  { title: "Routed to the section", desc: "Goes to the concerned office, not a general inbox.", icon: Route },
];

const categories = [
  { label: "Hostel", icon: Building2 },
  { label: "Laboratory", icon: FlaskConical },
  { label: "Classroom", icon: GraduationCap },
  { label: "Library", icon: Library },
  { label: "Administration", icon: Landmark },
  { label: "Other", icon: MessageSquare },
];

const flow = [
  { step: "01", title: "Sign in", text: "Use your student account so the complaint is tied to a real campus user.", icon: UserCheck },
  { step: "02", title: "Choose how to send", text: "With your name, or anonymous so the office does not see it.", icon: EyeOff },
  { step: "03", title: "Submit details", text: "Say what happened, where, and what needs fixing.", icon: FileText },
  { step: "04", title: "Office reviews", text: "It reaches the concerned section, which updates the status.", icon: ShieldCheck },
  { step: "05", title: "You follow it", text: "Watch it on your dashboard until it is marked closed.", icon: CheckCircle2 },
];

const statuses = [
  { t: "Received", d: "Complaint recorded", icon: Inbox },
  { t: "In review", d: "Concerned section is looking at it", icon: Clock },
  { t: "Closed", d: "Marked closed by the office", icon: CheckCircle2 },
];

const stats = [
  { to: 5, suffix: "", label: "Steps from form to closure" },
  { to: 3, suffix: "", label: "Clear statuses to track" },
  { to: 6, suffix: "", label: "Complaint categories" },
  { to: 0, suffix: "", label: "Names shown on anonymous complaints" },
];

const faqs = [
  { q: "Can the office see my name if I send anonymously?", a: "No. The handling section sees the issue, not your name. You still sign in, so the complaint stays on your own dashboard and you can follow its status." },
  { q: "Who can use this portal?", a: "Students of the Faculty of Engineering and Technology, University of Lucknow, with a student account." },
  { q: "What makes a complaint get acted on?", a: "A clear note: what happened, where, when, and what you want fixed. Vague notes are harder for the office to act on." },
  { q: "How do I know my complaint was received?", a: "Every complaint gets a status. Open your dashboard to see whether it is received, in review or closed." },
  { q: "Is anonymous meant for any kind of message?", a: "Anonymous is for fair reports. Blank or abusive complaints are not what it is for." },
];

// Add REAL student feedback here (with permission). Section stays hidden while empty.
// Example: { name: "Name", meta: "B.Tech, 3rd year", stars: 4, msg: "..." }
const testimonials = [];

function useTypewriter(words, speed = 90, pause = 1300) {
  const [text, setText] = useState("");
  const [i, setI] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const word = words[i % words.length];
    let t;
    if (!deleting && text === word) {
      t = setTimeout(() => setDeleting(true), pause);
    } else if (deleting && text === "") {
      setDeleting(false);
      setI((n) => n + 1);
    } else {
      t = setTimeout(
        () => setText(deleting ? word.slice(0, text.length - 1) : word.slice(0, text.length + 1)),
        deleting ? speed / 2 : speed
      );
    }
    return () => clearTimeout(t);
  }, [text, deleting, i, words, speed, pause]);

  return text;
}

function tiltMove(e) {
  const r = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;
  const y = (e.clientY - r.top) / r.height - 0.5;
  e.currentTarget.style.transform = `perspective(900px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg)`;
}
function tiltLeave(e) {
  e.currentTarget.style.transform = "perspective(900px) rotateY(0deg) rotateX(0deg)";
}

function FaqItem({ q, a, open, onToggle }) {
  return (
    <div className={`bg-white border rounded-xl transition-all ${open ? "border-[var(--primary)]/40 shadow-md" : "border-[var(--border)]"}`}>
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-4 text-left px-5 py-4 font-semibold text-[var(--text)]"
      >
        {q}
        <ChevronDown className={`w-5 h-5 shrink-0 text-[var(--primary)] transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      <div className={`grid transition-all duration-300 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="overflow-hidden">
          <p className="px-5 pb-4 text-sm text-[var(--text-muted)] leading-relaxed">{a}</p>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const navigate = useNavigate();
  const heroRef = useRef(null);
  const word = useTypewriter(typed);
  const [status, setStatus] = useState(0);
  const [anon, setAnon] = useState(true);
  const touched = useRef(false);
  const [openFaq, setOpenFaq] = useState(0);
  const [flowRef, flowInView] = useInView(0.25);

  useEffect(() => {
    document.title = "Campus Grievance Portal | University of Lucknow";
  }, []);

  useEffect(() => {
    const id = setInterval(() => setStatus((s) => (s + 1) % statuses.length), 2400);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      if (!touched.current) setAnon((a) => !a);
    }, 3200);
    return () => clearInterval(id);
  }, []);

  const onHeroMove = (e) => {
    const el = heroRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  return (
    <div className="bg-[var(--background)] min-h-screen overflow-x-hidden">
      <Navbar />

      {/* HERO */}
      <section
        ref={heroRef}
        onMouseMove={onHeroMove}
        className="relative bg-cover bg-center"
        style={{ backgroundImage: "url('https://www.lkouniv.ac.in/site/writereaddata/HomePage/Header/H_202403191545264198.jpg')" }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-[#580018]/95 via-[#800020]/88 to-[#001F65]/92 anim-gradient" />
        <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#DD8701]/30 blur-3xl anim-blob" />
        <div className="absolute bottom-0 right-0 h-[28rem] w-[28rem] rounded-full bg-[#2f55c9]/30 blur-3xl anim-blob-slow" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)", backgroundSize: "22px 22px" }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: "radial-gradient(420px circle at var(--mx, 70%) var(--my, 30%), rgba(242,189,85,.18), transparent 60%)" }}
        />

        <div className="relative z-10 max-w-6xl mx-auto px-6 pt-16 pb-36 md:pt-24 md:pb-44 grid lg:grid-cols-2 gap-12 items-center">
          <div className="text-white">
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs tracking-[0.14em] uppercase text-[#F2BD55]">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inset-0 rounded-full bg-[#F2BD55] anim-ring" />
                  <span className="relative h-2 w-2 rounded-full bg-[#F2BD55]" />
                </span>
                Faculty of Engineering and Technology
              </span>
            </Reveal>
            <Reveal delay={100}>
              <h1 className={`mt-5 text-4xl md:text-6xl font-bold leading-[1.1] text-white ${serif}`}>
                Your voice,
                <br />
                <span className="text-[#F2BD55]">on record.</span>
              </h1>
            </Reveal>
            <Reveal delay={200}>
              <p className="mt-5 text-lg md:text-xl text-white/90 h-8">
                Report a{" "}
                <span className="font-semibold text-[#F2BD55] border-b-2 border-[#F2BD55]/50">
                  {word}
                  <span className="anim-caret">|</span>
                </span>{" "}
                issue
              </p>
            </Reveal>
            <Reveal delay={300}>
              <p className="mt-3 max-w-lg text-base text-white/80 leading-relaxed">
                Raise a campus complaint with your name or anonymously, and follow it until the office closes it.
              </p>
            </Reveal>
            <Reveal delay={400}>
              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => navigate("/login")}
                  className="btn-shine inline-flex items-center justify-center gap-2 bg-[var(--accent)] text-white px-7 py-3 font-semibold rounded-full shadow-lg hover:brightness-110 hover:-translate-y-0.5 transition group"
                >
                  Report a complaint
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
                <a
                  href="#how-it-flows"
                  className="inline-flex items-center justify-center border border-white/60 text-white px-7 py-3 font-semibold rounded-full hover:bg-white/10 transition"
                >
                  See how it works
                </a>
              </div>
            </Reveal>
          </div>

          {/* live status card */}
          <Reveal variant="right" delay={250} className="hidden lg:block">
            <div className="anim-float">
              <div
                onMouseMove={tiltMove}
                onMouseLeave={tiltLeave}
                className="relative mx-auto max-w-sm transition-transform duration-200 ease-out"
              >
                <div className="absolute -inset-4 rounded-3xl bg-white/15 blur-2xl" />
                <div className="relative rounded-2xl bg-white shadow-2xl p-6">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold tracking-wider uppercase text-[var(--text-light)]">Sample view</span>
                    <span
                      key={status}
                      className={`animate-scaleIn inline-flex items-center gap-1 rounded-full text-xs font-semibold px-2.5 py-1 ${
                        status === 2
                          ? "bg-[var(--success-light)] text-[var(--success)]"
                          : status === 1
                          ? "bg-[var(--warning-light)] text-[var(--warning)]"
                          : "bg-[var(--secondary-light)] text-[var(--secondary)]"
                      }`}
                    >
                      {statuses[status].t}
                    </span>
                  </div>
                  <h3 className={`mt-3 text-lg font-bold text-[var(--text)] ${serif}`}>Ceiling fan not working</h3>
                  <p className="text-xs text-[var(--text-muted)]">Hostel · Sent anonymously</p>

                  <ol className="mt-5 space-y-0">
                    {statuses.map((s, idx) => {
                      const done = idx < status;
                      const current = idx === status;
                      const Icon = s.icon;
                      return (
                        <li key={s.t} className="relative flex items-start gap-3 pb-5 last:pb-0">
                          {idx < statuses.length - 1 && (
                            <span className="absolute left-[11px] top-6 bottom-0 w-0.5 bg-gray-200">
                              <span
                                className="block w-full bg-[var(--success)] transition-all duration-700"
                                style={{ height: done ? "100%" : "0%" }}
                              />
                            </span>
                          )}
                          <span
                            className={`relative mt-0.5 h-6 w-6 rounded-full flex items-center justify-center text-white shrink-0 transition-all duration-500 ${
                              done ? "bg-[var(--success)]" : current ? "bg-[var(--accent)] scale-110" : "bg-gray-200"
                            }`}
                          >
                            {current && <span className="absolute inset-0 rounded-full bg-[var(--accent)] anim-ring" />}
                            <Icon className="relative w-3.5 h-3.5" />
                          </span>
                          <div>
                            <p className={`text-sm font-semibold transition-colors ${done || current ? "text-[var(--text)]" : "text-[var(--text-light)]"}`}>{s.t}</p>
                            <p className="text-xs text-[var(--text-muted)]">{s.d}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
            </div>
          </Reveal>
        </div>

        <svg className="absolute bottom-0 left-0 w-full h-10 md:h-16 text-[var(--background)]" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
          <path fill="currentColor" d="M0,80 L0,40 Q360,0 720,30 T1440,30 L1440,80 Z" />
        </svg>
      </section>

      {/* TRUST CARDS */}
      <section className="max-w-6xl mx-auto px-6 -mt-20 md:-mt-24 relative z-20">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {trust.map(({ title, desc, icon: Icon }, i) => (
            <Reveal key={title} delay={i * 90}>
              <div className="group h-full bg-white rounded-2xl border border-[var(--border)] shadow-lg p-5 hover:-translate-y-2 hover:shadow-2xl hover:border-[var(--primary)]/40 transition-all duration-300">
                <span className="h-11 w-11 rounded-xl bg-[var(--primary-light)] group-hover:bg-[var(--primary)] flex items-center justify-center transition-colors duration-300">
                  <Icon className="w-5 h-5 text-[var(--primary)] group-hover:text-white transition-colors duration-300" />
                </span>
                <h2 className="mt-3 text-sm font-bold text-[var(--text)]">{title}</h2>
                <p className="mt-1 text-xs text-[var(--text-muted)] leading-snug">{desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* CATEGORY TICKER */}
      <section className="pt-16">
        <Reveal className="text-center max-w-2xl mx-auto px-6">
          <p className="text-xs font-bold tracking-[0.18em] uppercase text-[var(--accent)]">What can you report</p>
          <h2 className={`mt-2 text-3xl md:text-4xl font-bold ${serif}`}>Any campus issue, one place</h2>
        </Reveal>
        <div className="marquee mt-8 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
          <div className="anim-marquee flex w-max gap-4 py-2">
            {[...categories, ...categories, ...categories, ...categories].map(({ label, icon: Icon }, i) => (
              <div
                key={i}
                className="flex items-center gap-3 bg-white border border-[var(--border)] rounded-full pl-3 pr-6 py-2.5 shadow-sm hover:border-[var(--primary)] hover:shadow-md transition"
              >
                <span className="h-9 w-9 rounded-full bg-[var(--primary-light)] flex items-center justify-center">
                  <Icon className="w-4 h-4 text-[var(--primary)]" />
                </span>
                <span className="text-sm font-semibold text-[var(--text)] whitespace-nowrap">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FLOW */}
      <section id="how-it-flows" className="scroll-mt-24 mt-16 bg-white border-y border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-6 py-16">
          <Reveal className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold tracking-[0.18em] uppercase text-[var(--accent)]">The procedure</p>
            <h2 className={`mt-2 text-3xl md:text-4xl font-bold ${serif}`}>How a complaint moves</h2>
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              One path from the form to a closed case. You can see the status whichever way you send it.
            </p>
          </Reveal>

          <ol ref={flowRef} className="relative mt-14 grid sm:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-4">
            <div className="hidden lg:block absolute top-7 left-[10%] right-[10%] h-1 rounded bg-gray-100 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[var(--primary)] via-[var(--accent)] to-[var(--secondary)] transition-all duration-[2200ms] ease-out"
                style={{ width: flowInView ? "100%" : "0%" }}
              />
            </div>
            {flow.map(({ step, title, text, icon: Icon }, i) => (
              <Reveal as="li" key={step} variant="zoom" delay={i * 220} className="group relative text-center px-2">
                <span className="relative mx-auto h-14 w-14 rounded-full bg-[var(--primary)] text-white flex items-center justify-center shadow-lg ring-4 ring-white group-hover:bg-[var(--secondary)] group-hover:scale-110 transition-all duration-300">
                  <Icon className="w-6 h-6" />
                  <span className="absolute -top-1 -right-1 h-6 w-6 rounded-full bg-[var(--accent)] text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                    {step}
                  </span>
                </span>
                <h3 className="mt-4 text-base font-bold text-[var(--text)]">{title}</h3>
                <p className="mt-1 text-sm text-[var(--text-muted)] leading-relaxed">{text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* ANONYMOUS */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#001F65] via-[#0a1a4d] to-[#580018] text-white anim-gradient">
        <div className="absolute -top-20 right-0 h-80 w-80 rounded-full bg-[#DD8701]/20 blur-3xl anim-blob" />
        <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)", backgroundSize: "22px 22px" }} />
        <div className="relative max-w-6xl mx-auto px-6 py-20 grid lg:grid-cols-2 gap-12 items-center">
          <Reveal variant="left">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs tracking-wider uppercase text-[#F2BD55]">
              <Lock className="w-3.5 h-3.5" /> Anonymous complaints
            </span>
            <h2 className={`mt-4 text-3xl md:text-4xl font-bold text-white ${serif}`}>Send anonymous</h2>
            <p className="mt-4 text-white/85 leading-relaxed max-w-xl">
              Some issues are easier to report when your name is not on the complaint the office reads. Choose anonymous when
              you submit: the handling section sees the issue, not your name. You still sign in, so the complaint stays on your
              own dashboard and you can watch its status.
            </p>
            <p className="mt-3 text-sm text-white/65 max-w-xl">
              Anonymous is for fair reports, not blank or abusive ones. Write what happened, where, and what you need fixed.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm">
              {["Name hidden from the office view", "Still trackable after login", "A clear description gets it acted on"].map((t) => (
                <li key={t} className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F2BD55] shrink-0" /> {t}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal variant="right" delay={150}>
            <div className="rounded-3xl bg-white/10 border border-white/20 backdrop-blur p-5 md:p-6">
              <button
                onClick={() => {
                  touched.current = true;
                  setAnon((a) => !a);
                }}
                className="w-full flex items-center justify-between rounded-xl bg-white/10 hover:bg-white/15 px-4 py-3 transition"
                aria-pressed={anon}
              >
                <span className="text-sm font-semibold">Send anonymously</span>
                <span className={`relative h-6 w-11 rounded-full transition-colors duration-300 ${anon ? "bg-[var(--accent)]" : "bg-white/30"}`}>
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-300 ${anon ? "left-[22px]" : "left-0.5"}`} />
                </span>
              </button>

              <div className="mt-4 grid sm:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-white text-[var(--text)] p-5 shadow-xl">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[var(--primary)]">Your dashboard</p>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div><dt className="text-xs text-[var(--text-muted)]">Complainant</dt><dd className="font-semibold">You</dd></div>
                    <div><dt className="text-xs text-[var(--text-muted)]">Issue</dt><dd className="font-semibold">Lab component missing</dd></div>
                    <div><dt className="text-xs text-[var(--text-muted)]">Status</dt><dd className="font-semibold text-[var(--warning)]">In review</dd></div>
                  </dl>
                </div>
                <div className="rounded-2xl bg-[#0b1740]/80 border border-white/25 p-5">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#F2BD55]">Office view</p>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div>
                      <dt className="text-xs text-white/60">Complainant</dt>
                      <dd key={String(anon)} className="animate-fadeIn font-semibold">
                        {anon ? <span className="italic text-[#F2BD55]">Anonymous</span> : "Student name"}
                      </dd>
                    </div>
                    <div><dt className="text-xs text-white/60">Issue</dt><dd className="font-semibold">Lab component missing</dd></div>
                    <div><dt className="text-xs text-white/60">Status</dt><dd className="font-semibold">In review</dd></div>
                  </dl>
                </div>
              </div>
              <p className="mt-3 text-center text-[11px] text-white/50">Illustration. Tap the switch to compare.</p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* STATS */}
      <section className="bg-[var(--primary-dark)] text-white">
        <div className="max-w-6xl mx-auto px-6 py-10 grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
          {stats.map((s, i) => (
            <Reveal key={s.label} delay={i * 100}>
              <p className={`text-4xl md:text-5xl font-bold text-[#F2BD55] ${serif}`}>
                <CountUp to={s.to} suffix={s.suffix} />
              </p>
              <p className="mt-1 text-xs md:text-sm text-white/75">{s.label}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* TESTIMONIALS (only when real ones exist) */}
      {testimonials.length > 0 && (
        <section className="bg-white border-b border-[var(--border)]">
          <div className="max-w-6xl mx-auto px-6 py-16">
            <Reveal><h2 className={`text-3xl font-bold text-center ${serif}`}>What students say</h2></Reveal>
            <div className="mt-8 grid md:grid-cols-3 gap-4">
              {testimonials.map((item, i) => (
                <Reveal key={item.name} delay={i * 120}>
                  <figure className="h-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-5 hover:-translate-y-1 hover:shadow-lg transition">
                    <div className="flex gap-0.5 mb-2" aria-label={`${item.stars} out of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} className={`w-4 h-4 ${n <= item.stars ? "fill-[var(--accent)] text-[var(--accent)]" : "text-gray-300"}`} />
                      ))}
                    </div>
                    <blockquote className="text-sm leading-relaxed">“{item.msg}”</blockquote>
                    <figcaption className="mt-3 text-sm">
                      <span className="font-semibold">{item.name}</span>
                      <span className="block text-xs text-[var(--text-muted)]">{item.meta}</span>
                    </figcaption>
                  </figure>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ */}
      <section className="max-w-3xl mx-auto px-6 py-16">
        <Reveal className="text-center">
          <p className="text-xs font-bold tracking-[0.18em] uppercase text-[var(--accent)]">Good to know</p>
          <h2 className={`mt-2 text-3xl md:text-4xl font-bold ${serif}`}>Common questions</h2>
        </Reveal>
        <div className="mt-8 space-y-3">
          {faqs.map((f, i) => (
            <Reveal key={f.q} delay={i * 70}>
              <FaqItem q={f.q} a={f.a} open={openFaq === i} onToggle={() => setOpenFaq(openFaq === i ? -1 : i)} />
            </Reveal>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-6xl mx-auto px-6 pb-12">
        <Reveal variant="zoom">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#800020] via-[#4a1040] to-[#001F65] anim-gradient text-white px-6 py-12 md:px-12 md:flex md:items-center md:justify-between gap-6 shadow-xl">
            <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-[#DD8701]/30 blur-3xl anim-blob" />
            <div className="relative">
              <h2 className={`text-2xl md:text-3xl font-bold text-white ${serif}`}>Something on campus needs fixing?</h2>
              <p className="mt-2 text-white/80 text-sm md:text-base">Sign in, write it down, and follow it until it is closed.</p>
            </div>
            <button
              onClick={() => navigate("/login")}
              className="btn-shine relative mt-6 md:mt-0 shrink-0 inline-flex items-center gap-2 bg-[var(--accent)] text-white px-7 py-3 font-semibold rounded-full hover:brightness-110 hover:-translate-y-0.5 transition group"
            >
              Report a complaint <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </Reveal>
      </section>

      {/* ABOUT + CONTACT */}
      <section className="max-w-6xl mx-auto px-6 pb-14">
        <Reveal>
          <div className="bg-white border border-[var(--border)] rounded-2xl grid md:grid-cols-2 md:divide-x divide-[var(--border)]">
            <div className="p-6">
              <h2 className={`text-lg font-bold ${serif}`}>About this portal</h2>
              <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">
                For students of the Faculty of Engineering and Technology, University of Lucknow: one written complaint, one status, one place to check it.
              </p>
              <Link to="/team" className="group inline-flex items-center gap-1 mt-3 text-sm font-semibold text-[var(--primary)]">
                Meet the student team <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
            <div className="p-6">
              <h2 className={`text-lg font-bold ${serif}`}>Contact</h2>
              <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">
                Official phone, email and office hours will be added after confirmation from the college. Until then, sign in and use the complaint form so the request stays on record.
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="bg-[var(--primary-dark)] text-white/80 py-6 text-center text-sm border-t-4 border-[var(--accent)]">
        <p>© {new Date().getFullYear()} Faculty of Engineering and Technology, University of Lucknow</p>
      </footer>
    </div>
  );
}