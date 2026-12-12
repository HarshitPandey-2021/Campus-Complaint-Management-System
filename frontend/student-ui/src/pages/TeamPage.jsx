import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/common/NavBar";
import { Reveal } from "../components/common/motion";

const team = [
  { img: "/images/Shakti.png", fallback: "/images/shakti.jpeg", name: "Shakti Ishan", role: "Frontend and UI",
    intro: "As a GRC member, I believe this portal is vital to a responsive campus. Every concern matters here. I warmly encourage you to utilise this portal." },
  { img: "/images/Harshit.png", fallback: "/images/harshit.jpeg", name: "Harshit Pandey", role: "Student dashboard and Backend Integration",
    intro: "Worked on frontend development, interactive dashboards, API integration, and backend functionality. Contributed to connecting different modules of the system and improving the overall user experience." },
  { img: "/images/Somesh.jpg", fallback: "/images/somu.jpeg", name: "Somesh Pandey", role: "Backend and APIs",
    intro: " On CCMS, I work on the backend API and manage the overall backend structure. I also handle authentication and the external services we rely on. My focus is keeping the platform secure, reliable, and ready to scale." },
  { img: "/images/Shiva.png", fallback: "/images/shiva.jpeg", name: "Shiva Singh", role: "Backend and Database Developer",
    intro: "Designed the database, managed data, and built the backend APIs connecting frontend to server for the Campus Complaint Management System, along with complaint handling and status tracking for smooth submission, follow-up, and resolution." },
];

export default function TeamPage() {
  useEffect(() => {
    document.title = "Team | Campus Grievance Portal";
  }, []);

  return (
    <div className="bg-[var(--background)] min-h-screen overflow-x-hidden">
      <Navbar />
      <section className="relative bg-gradient-to-br from-[#580018] via-[#800020] to-[#001F65] anim-gradient text-white">
        <div className="absolute -top-16 -right-10 h-72 w-72 rounded-full bg-[#DD8701]/30 blur-3xl anim-blob" />
        <div className="relative max-w-5xl mx-auto px-6 py-14">
          <Reveal>
            <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#F2BD55]">Faculty of Engineering and Technology</p>
            <h1 className="mt-2 text-4xl md:text-5xl font-bold text-white font-['Playfair_Display',serif]">Development team</h1>
            <p className="mt-3 max-w-2xl text-white/85 leading-relaxed">Students who built the Campus Grievance Portal.</p>
          </Reveal>
        </div>
      </section>

      <main className="max-w-5xl mx-auto px-6 py-12">
        <div className="grid sm:grid-cols-2 gap-5">
          {team.map((m, i) => (
            <Reveal key={m.name} delay={i * 120}>
              <article className="group h-full bg-white border border-[var(--border)] border-l-4 border-l-[var(--primary)] rounded-xl p-5 flex gap-4 hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300">
                <div className="h-32 w-28 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                  <img
                    src={m.img}
                    alt={m.name}
                    className="h-full w-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = m.fallback;
                    }}
                  />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">{m.name}</h2>
                  <p className="text-xs font-semibold text-[var(--primary)]">{m.role}</p>
                  <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">{m.intro}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>

        <Link to="/" className="inline-block mt-10 text-sm font-semibold text-[var(--primary)] hover:underline">
          ← Back to the portal
        </Link>
      </main>

      <footer className="bg-[var(--primary-dark)] text-white/80 py-6 text-center text-sm border-t-4 border-[var(--accent)]">
        <p>© {new Date().getFullYear()} Faculty of Engineering and Technology, University of Lucknow</p>
      </footer>
    </div>
  );
}