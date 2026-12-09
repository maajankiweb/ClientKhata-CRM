import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Database,
  ExternalLink,
  FolderKanban,
  Github,
  IndianRupee,
  Lock,
  Menu,
  MessageCircle,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { PwaInstallBanner } from '../components/MobileUI';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

const FEATURES = [
  {
    icon: Database,
    title: '100% Local-First Ownership',
    desc: 'All leads, invoices, payments, and files stay inside SQLite on your own machine or self-hosted server—zero telemetry, zero cloud lock-in.',
  },
  {
    icon: Zap,
    title: 'Today Queue & Follow-ups',
    desc: 'Start each morning with overdue follow-ups, today calls, due payments, and tasks right at the top of your mobile screen.',
  },
  {
    icon: MessageCircle,
    title: 'One-Tap Call & WhatsApp',
    desc: 'Call clients or launch pre-filled WhatsApp follow-up templates directly from any client card on mobile or desktop.',
  },
  {
    icon: FolderKanban,
    title: 'Kanban Pipeline & Projects',
    desc: 'Swipe or move leads between stages, log reasons when deals close, track milestones, and archive completed projects cleanly.',
  },
  {
    icon: IndianRupee,
    title: 'Quotations, Invoices & Ledgers',
    desc: 'Create auto-numbered QT/INV PDFs with GST & discounts, copy WhatsApp covering messages, and track partial payments.',
  },
  {
    icon: ShieldCheck,
    title: 'Installable PWA & Phone Security',
    desc: 'Install to Android or iPhone home screen, use offline read-only cache safely, and connect over local HTTPS (mkcert) or Tailscale.',
  },
];

const FAQS = [
  {
    q: 'Does ClientKhata send my client list to any cloud server?',
    a: 'No. When run locally, ClientKhata stores all data strictly on your machine in SQLite (data/crm.db) with zero outbound cloud calls. When using the hosted Vercel app with your own Turso database, your organization data remains isolated under your organization_id.',
  },
  {
    q: 'How can I install ClientKhata on Android or iPhone?',
    a: 'Open ClientKhata over HTTPS (using mkcert locally, Tailscale Serve, or your HTTPS domain). On Android Chrome tap "Install App"; on iPhone Safari tap Share → Add to Home Screen.',
  },
  {
    q: 'Can I migrate my existing Excel or Google Sheets tracker?',
    a: 'Yes. Use the built-in Excel / CSV importer in Settings or npm run import:local. Re-importing skips existing rows so duplicates are never created.',
  },
  {
    q: 'What happens if my phone loses signal or server connection?',
    a: 'The PWA keeps the app shell cached and displays your current session data in read-only mode with an Offline banner. Once reconnected, live editing resumes automatically.',
  },
  {
    q: 'How do multiple organizations or team members stay separated?',
    a: 'Each registering organization gets its own unique organization_id, isolated client/project/invoice records, httpOnly session cookies, login rate limiting, and role-based permissions.',
  },
];

export function LandingPage({ onNavigate }: LandingPageProps) {
  const { dark, toggle } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const navLink = (id: string, label: string) => (
    <a
      href={`#${id}`}
      onClick={() => setDrawerOpen(false)}
      className="touch-target flex items-center px-3 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
    >
      {label}
    </a>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24 md:pb-0">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 pt-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto h-16 px-4 flex items-center justify-between gap-3">
          <a href="/" className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white font-bold text-xs shadow-sm shrink-0">
              CK
            </div>
            <div className="min-w-0">
              <div className="font-bold text-base tracking-tight truncate">ClientKhata</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                Local-First Agency CRM
              </div>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-1" aria-label="Landing Navigation">
            {navLink('features', 'Features')}
            {navLink('mobile-pwa', 'Mobile PWA')}
            {navLink('security', 'Security')}
            {navLink('faq', 'FAQ')}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggle}
              aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="touch-target flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="hidden md:flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="touch-target px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Sign In
              </button>
              <a
                href="https://github.com/maajankiweb/ClientKhata-CRM"
                target="_blank"
                rel="noreferrer"
                className="touch-target inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm"
              >
                <Github className="w-4 h-4" /> GitHub <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              className="md:hidden touch-target flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Hamburger Drawer */}
        {drawerOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-4 space-y-3 animate-sheet-up">
            <div className="flex flex-col gap-1">
              {navLink('features', 'Features')}
              {navLink('mobile-pwa', 'Mobile PWA')}
              {navLink('security', 'Phone Security')}
              {navLink('faq', 'FAQ')}
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2">
              <a
                href="https://github.com/maajankiweb/ClientKhata-CRM"
                target="_blank"
                rel="noreferrer"
                onClick={() => setDrawerOpen(false)}
                className="touch-target w-full py-3 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Github className="w-4 h-4" /> GitHub Repository <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onNavigate('/login');
                }}
                className="touch-target w-full py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-8 pb-16 space-y-16">
        {/* Mobile-first Hero (Headline, stacked buttons, mockup below) */}
        <section className="text-center space-y-6 pt-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" /> Local-First SQLite CRM • PWA Ready
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white max-w-3xl mx-auto leading-tight">
            Replace messy agency spreadsheets with a fast, private CRM
          </h1>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            Track clients, follow-ups, Kanban pipelines, projects, invoices, and one-tap WhatsApp messages—on desktop and installable on your phone.
          </p>

          {/* Two Buttons Stacked on Mobile */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-md sm:max-w-none mx-auto">
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="touch-target inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-base font-semibold shadow-lg shadow-indigo-600/20 transition cursor-pointer"
            >
              Get Started Free <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="touch-target inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-base font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Sign In to Workspace
            </button>
          </div>

          {/* Product Mockup Below */}
          <div className="pt-4">
            <img
              src="/images/hero-mockup.webp"
              width={960}
              height={580}
              alt="ClientKhata CRM desktop dashboard with pipeline Kanban, revenue analytics, and daily follow-ups"
              fetchPriority="high"
              className="w-full max-w-4xl mx-auto h-auto rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl"
            />
          </div>
        </section>

        {/* Features in a 1-column grid on phones */}
        <section id="features" className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold">Everything an agency needs in one khata</h2>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Designed for real agency workflows without per-seat cloud subscriptions.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-xs"
                >
                  <div className="h-11 w-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{f.title}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Mobile App / PWA Highlight */}
        <section
          id="mobile-pwa"
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center"
        >
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              <Smartphone className="w-3.5 h-3.5" /> Installable Mobile App (PWA)
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold">Built for thumb-friendly mobile speed</h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Swipe follow-ups right to mark Done or left to Snooze +3 days, tap once to call or open pre-filled WhatsApp templates, pull to refresh lists, and access your workspace full-screen from your phone home screen.
            </p>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <li>• Bottom tab navigation + Quick-Add "+" floating sheet</li>
              <li>• Today Screen prioritizes due follow-ups, overdue tasks & dues</li>
              <li>• Offline app shell + session-only read-only fallback</li>
            </ul>
            <PwaInstallBanner compact />
          </div>
          <div className="flex justify-center">
            <img
              src="/images/mobile-preview.webp"
              width={420}
              height={760}
              loading="lazy"
              alt="ClientKhata mobile app showing Today Queue, Call and WhatsApp buttons, and bottom tabs"
              className="w-64 sm:w-72 h-auto rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800"
            />
          </div>
        </section>

        {/* Security Highlight */}
        <section
          id="security"
          className="rounded-3xl bg-slate-900 text-white p-6 sm:p-10 space-y-4"
        >
          <div className="flex items-center gap-2.5 text-indigo-300 text-xs font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" /> Security for Phone Access
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold">Private by default. Hardened for LAN & Tailscale.</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-sm text-slate-300">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <div className="font-semibold text-white mb-1">Localhost Default Bind</div>
              Binds to 127.0.0.1 by default. Opt in to LAN binding (0.0.0.0) in Settings or connect privately via Tailscale.
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <div className="font-semibold text-white mb-1">HttpOnly Cookies & Rate Limits</div>
              Every API & document route enforces auth, httpOnly SameSite cookies, origin-locked CORS, and login brute-force protection.
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <div className="font-semibold text-white mb-1">One-Command Local HTTPS</div>
              Run <code className="font-mono text-indigo-300">npm run setup:https</code> with mkcert to install the PWA securely on phones over your local network.
            </div>
          </div>
        </section>

        {/* Accordion FAQ */}
        <section id="faq" className="max-w-3xl mx-auto space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-center">Frequently Asked Questions</h2>
          <div className="space-y-2.5">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="touch-target w-full px-5 py-4 flex items-center justify-between gap-3 text-left text-sm sm:text-base font-semibold cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-6 px-4 text-center text-xs text-slate-500">
        ClientKhata Open-Source CRM • Build by{' '}
        <span className="font-semibold text-slate-700 dark:text-slate-200">Maajanki Web Tech</span>
      </footer>

      {/* Mobile Sticky Bottom "Get Started" Bar */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="touch-target px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="touch-target flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm cursor-pointer flex items-center justify-center gap-1.5"
          >
            Get Started <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
