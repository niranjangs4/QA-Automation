'use client'

import { useState, useEffect, useRef } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { LogOut, UserRound } from 'lucide-react'
import ShaderBackground from '@/components/ShaderBackground'
import { AuthSession, clearSession, getStoredSession, primaryRole } from '@/lib/auth-api'
import { LANDING_INTEGRATIONS } from '@/lib/integrations'

/* ── Scroll-reveal hook ─────────────────────────────────────────────────── */
function useReveal(threshold = 0.1, rootMargin = '0px 0px -60px 0px') {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect() } },
      { threshold, rootMargin }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [threshold, rootMargin])
  return { ref, visible }
}

const HERO_IMAGE = '/cloud_hero.png'

interface Props { onLaunch: () => void }

function routeForSession(session: AuthSession) {
  const role = primaryRole(session)
  if (role === 'super_admin' || role === 'company_admin') return '/organization'
  return '/chat'
}

const STEPS = [
  { n: 1, title: 'Connect',    desc: 'Link your Jira instance and Git repository in one click.' },
  { n: 2, title: 'Pick story', desc: 'Select any user story or ticket — AI extracts requirements automatically.' },
  { n: 3, title: 'Generate',   desc: 'AI drafts complete Playwright or Cypress test scripts from acceptance criteria.' },
  { n: 4, title: 'Run & Heal', desc: 'Tests execute in parallel; broken selectors are auto-patched by the Self-Healing Agent.' },
  { n: 5, title: 'Publish',    desc: 'Results, evidence & healed scripts pushed to Jira/Xray and your Git repo.' },
]

const STATS = [
  { value: '94%',    label: 'Reduction in flaky tests' },
  { value: '3.2×',   label: 'Faster sprint cycles' },
  { value: '1.4s',   label: 'Average self-heal time' },
  { value: '100%',   label: 'Automated QA lifecycle' },
]

/* Brand icon components (inline SVG — no external deps) */
const BrandIcons: Record<string, React.FC<{ size?: number }>> = {
  Jira: ({ size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#0052CC" />
      <path d="M16.4 6.4C13 10 10.4 12.8 10.4 16c0 1.8.7 3.4 1.8 4.6L16.4 25l4.2-4.4c1.1-1.2 1.8-2.8 1.8-4.6 0-3.2-2.6-6-6-9.6z" fill="white" opacity="0.4"/>
      <path d="M16.4 6.4l-4 4.2c.8.9 1.3 2 1.3 3.4 0 1.4-.5 2.6-1.3 3.5L16.4 22l4.2-4.5c.8-.9 1.3-2.1 1.3-3.5 0-1.4-.5-2.6-1.3-3.5l-4.2-4.1z" fill="white"/>
    </svg>
  ),
  Xray: ({ size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#1868DB" />
      <path d="M9 9l5.5 7L9 23h3.5l3.5-4.8L20 23h3.5l-5.5-7L23 9h-3.5l-3 4.2L13.5 9H9z" fill="white"/>
    </svg>
  ),
  GitHub: ({ size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#24292F" />
      <path fillRule="evenodd" clipRule="evenodd" d="M16 6C10.477 6 6 10.477 6 16c0 4.418 2.865 8.166 6.839 9.49.5.092.682-.217.682-.482 0-.237-.009-.868-.013-1.703-2.782.605-3.369-1.342-3.369-1.342-.454-1.155-1.11-1.462-1.11-1.462-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.268 2.75 1.026A9.578 9.578 0 0116 10.836c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.026 2.747-1.026.546 1.377.202 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C23.137 24.162 26 20.416 26 16c0-5.523-4.477-10-10-10z" fill="white"/>
    </svg>
  ),
  Functionize: ({ size = 32 }) => (
    <img
      src="https://cdn.prod.website-files.com/5eb9845c1d37d7efad64e226/69f224c8bf3611fc4a37d826_fz-fav-32.png"
      alt="Functionize"
      width={size}
      height={size}
      className="rounded-md"
      referrerPolicy="no-referrer"
    />
  ),
  Postqode: ({ size = 32 }) => (
    <img
      src="https://postqode.ai/favicon.svg"
      alt="PostQode"
      width={size}
      height={size}
      className="rounded-md"
      referrerPolicy="no-referrer"
    />
  ),
  SauceLabs: ({ size = 32 }) => (
    <img
      src="https://saucelabs.com/images/logo-small.svg"
      alt="Sauce Labs"
      width={size}
      height={size}
      className="rounded-md"
      referrerPolicy="no-referrer"
    />
  ),
  Playwright: ({ size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#2EAD33" />
      <circle cx="11" cy="12" r="4" fill="white" opacity="0.9"/>
      <circle cx="21" cy="12" r="4" fill="white" opacity="0.9"/>
      <circle cx="16" cy="21" r="4" fill="white"/>
      <circle cx="11" cy="12" r="1.5" fill="#2EAD33"/>
      <circle cx="21" cy="12" r="1.5" fill="#2EAD33"/>
      <circle cx="16" cy="21" r="1.5" fill="#2EAD33"/>
    </svg>
  ),
  Jenkins: ({ size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#D33833" />
      <ellipse cx="16" cy="13" rx="7" ry="8" fill="#F0D6B7"/>
      <ellipse cx="16" cy="11" rx="4.5" ry="3" fill="#C8A97E"/>
      <circle cx="13.5" cy="13" r="1" fill="#3D2B1F"/>
      <circle cx="18.5" cy="13" r="1" fill="#3D2B1F"/>
      <path d="M13.5 16.5c.5.8 1.2 1.3 2.5 1.3s2-.5 2.5-1.3" stroke="#3D2B1F" strokeWidth="0.8" strokeLinecap="round" fill="none"/>
      <rect x="12" y="21" width="8" height="4" rx="2" fill="#F0D6B7"/>
    </svg>
  ),
  Cypress: ({ size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#1B1E2E" />
      <path d="M16 7a9 9 0 100 18A9 9 0 0016 7zm0 2a7 7 0 110 14A7 7 0 0116 9z" fill="#69D3A7"/>
      <path d="M21.5 13.5a6 6 0 00-9.5 1" stroke="#69D3A7" strokeWidth="2" strokeLinecap="round" fill="none"/>
      <circle cx="16" cy="16" r="2" fill="#69D3A7"/>
    </svg>
  ),
  Selenium: ({ size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#43B02A" />
      <path d="M8 16a8 8 0 0116 0" stroke="white" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
      <path d="M10 20a7 7 0 0012 0" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none"/>
      <circle cx="16" cy="16" r="2.5" fill="white"/>
    </svg>
  ),
  GitLab: ({ size = 32 }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#FC6D26" />
      <path d="M16 24l4.5-13.5h-9L16 24z" fill="white"/>
      <path d="M11.5 10.5L8 20l3.5-9.5z" fill="white" opacity="0.6"/>
      <path d="M20.5 10.5L24 20l-3.5-9.5z" fill="white" opacity="0.6"/>
      <path d="M8 20l3.5-9.5 4.5 13.5L8 20z" fill="white" opacity="0.8"/>
      <path d="M24 20l-3.5-9.5L16 24l8-4z" fill="white" opacity="0.8"/>
    </svg>
  ),
}

export default function LandingPage({ onLaunch }: Props) {
  const [scrolled, setScrolled] = useState(false)

  return (
    <div
      className="landing-dashboard h-screen overflow-y-auto overflow-x-hidden"
      style={{ color: '#1a1c1e' }}
      onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
    >
      {/* Global keyframes */}
      <style>{`
        @keyframes marquee-ltr {
          from { transform: translateX(-50%); }
          to   { transform: translateX(0%); }
        }
        .marquee-track {
          display: flex;
          width: max-content;
          animation: marquee-ltr 28s linear infinite;
        }
        .marquee-track:hover { animation-play-state: paused; }

        @keyframes reveal-up {
          from { opacity: 0; transform: translateY(32px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .reveal-up {
          opacity: 0;
        }
        .reveal-up.visible {
          animation: reveal-up 0.6s cubic-bezier(0.22,1,0.36,1) forwards;
        }
        @keyframes reveal-scale {
          from { opacity: 0; transform: scale(0.92) translateY(20px); }
          to   { opacity: 1; transform: scale(1) translateY(0); }
        }
        .reveal-scale {
          opacity: 0;
        }
        .reveal-scale.visible {
          animation: reveal-scale 0.55s cubic-bezier(0.22,1,0.36,1) forwards;
        }
        @keyframes pop-in {
          0%   { opacity: 0; transform: scale(0.4) translateY(24px); }
          55%  { opacity: 1; transform: scale(1.07) translateY(-6px); }
          75%  { transform: scale(0.96) translateY(2px); }
          90%  { transform: scale(1.02) translateY(0); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        .pop-in {
          opacity: 0;
        }
        .pop-in.visible {
          animation: pop-in 0.65s cubic-bezier(0.34,1.56,0.64,1) forwards;
        }
        /* Safety fallback — items become visible after 1.5s even if observer fails */
        @media (prefers-reduced-motion: reduce) {
          .reveal-up, .reveal-scale { opacity: 1 !important; animation: none !important; }
        }
      `}</style>

      <Nav scrolled={scrolled} onLaunch={onLaunch} />
      <main>
        <Hero onLaunch={onLaunch} />

        {/* Shader backdrop for all sections below hero */}
        <div className="relative">
          <div className="absolute inset-0 z-0" aria-hidden>
            <ShaderBackground />
            <div className="absolute inset-0" style={{ background: 'rgba(249,249,252,0.55)' }} />
          </div>
          <div className="relative z-10">
            <StatsBar />
            <HowItWorks />
            <UseCases />
            <SelfHealing />
            <FeatureComparison />
            <Testimonials />
            <IntegrationsMarquee />
            <PlatformSupport />
            <ROICalculator />
            <Security />
            <Pricing onLaunch={onLaunch} />
            <FAQ />
            <DemoStrip onLaunch={onLaunch} />
            <BentoCTA onLaunch={onLaunch} />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}

/* ── Navbar ─────────────────────────────────────────────────────────────── */
function Nav({ scrolled, onLaunch }: { scrolled: boolean; onLaunch: () => void }) {
  const router = useRouter()
  const [session, setSession] = useState<AuthSession | null>(null)

  useEffect(() => {
    const syncSession = () => setSession(getStoredSession())
    syncSession()
    window.addEventListener('wisdombridge:auth-changed', syncSession)
    window.addEventListener('storage', syncSession)
    return () => {
      window.removeEventListener('wisdombridge:auth-changed', syncSession)
      window.removeEventListener('storage', syncSession)
    }
  }, [])

  const launchApp = () => {
    if (session) {
      router.push(routeForSession(session))
      return
    }
    onLaunch()
  }

  const logout = () => {
    clearSession()
    setSession(null)
  }

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

  return (
    <nav
      className="fixed top-0 inset-x-0 z-50 backdrop-blur-md transition-colors"
      style={{
        background: scrolled ? 'rgba(249,249,252,0.95)' : 'rgba(249,249,252,0.80)',
        borderBottom: '1px solid rgba(194,198,211,0.35)',
      }}
    >
      <div className="flex justify-between items-center px-6 sm:px-10 py-3 max-w-[1440px] mx-auto">
        <div className="text-lg font-bold" style={{ color: '#205dae', fontFamily: '"Parkinsans", sans-serif' }}>
          QA 360
        </div>

        {/* Section nav links */}
        <div className="hidden md:flex items-center gap-6">
          {[
            { label: 'How it Works', id: 'how' },
            { label: 'Self-Healing', id: 'heal' },
            { label: 'Use Cases', id: 'use-cases' },
            { label: 'Integrations', id: 'integrations' },
            { label: 'Pricing', id: 'pricing' },
          ].map(({ label, id }) => (
            <button
              key={id}
              onClick={() => scrollTo(id)}
              className="text-sm transition-opacity hover:opacity-60"
              style={{ color: '#424751' }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex gap-3 items-center">
          {session ? (
            <div className="hidden max-w-[280px] items-center gap-2 rounded-lg border border-[rgba(114,119,131,0.18)] bg-white/55 px-3 py-2 text-sm text-[#424751] sm:flex">
              <UserRound size={15} className="shrink-0 text-[#205dae]" />
              <span className="min-w-0 truncate font-semibold">{session.user.name || session.user.email}</span>
              <button
                type="button"
                onClick={logout}
                className="-mr-1 grid size-6 shrink-0 place-items-center rounded-md text-[#b42318] transition hover:bg-[#fff1ef]"
                aria-label="Logout"
                title="Logout"
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <button
              onClick={onLaunch}
              className="hidden sm:block text-sm px-4 py-2 transition-opacity hover:opacity-70"
              style={{ color: '#424751' }}
            >
              Login
            </button>
          )}
          <button
            onClick={launchApp}
            className="text-sm px-5 py-2.5 rounded-lg font-semibold transition-all duration-200 active:scale-95 shadow-sm hover:shadow-md"
            style={{ background: '#205dae', color: '#ffffff' }}
          >
            {session ? 'Dashboard' : 'Get Started'}
          </button>
        </div>
      </div>
    </nav>
  )
}

/* ── Hero ───────────────────────────────────────────────────────────────── */
function Hero({ onLaunch }: { onLaunch: () => void }) {
  return (
    <section
      className="relative px-6 sm:px-8 pt-32 pb-24 flex flex-col items-center text-center overflow-hidden min-h-[78vh]"
    >
      {/* Static hero image — avoids SSR/client attribute mismatch from <video autoPlay> */}
      <Image
        src={HERO_IMAGE}
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover object-center"
        style={{ zIndex: 0 }}
      />
      <div
        className="absolute inset-0"
        style={{
          zIndex: 1,
          background: 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(249,249,252,0.55) 70%, rgba(249,249,252,0.92) 100%)',
        }}
      />
      <div className="relative z-10 max-w-4xl py-12">
        <h1
          className="text-4xl sm:text-5xl lg:text-6xl font-bold mb-6 tracking-tight"
          style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif', lineHeight: 1.1 }}
        >
          QA Automation at the Speed of Thought
        </h1>

        <p className="text-lg sm:text-xl mb-10 max-w-2xl mx-auto" style={{ color: '#424751' }}>
          Connect your Jira instance. Let AI handle the complete QA lifecycle — from requirement
          analysis to test generation, execution, self-healing, and reporting.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <button
            onClick={onLaunch}
            className="px-8 py-4 rounded-lg font-bold text-lg transition-all shadow-lg hover:brightness-110"
            style={{ background: '#205dae', color: '#ffffff' }}
          >
            Start Automated Trials
          </button>
          <button
            onClick={onLaunch}
            className="px-8 py-4 rounded-lg font-bold text-lg transition-all"
            style={{
              background: 'rgba(255,255,255,0.75)',
              backdropFilter: 'blur(12px)',
              border: '1px solid rgba(114,119,131,0.25)',
              color: '#1a1c1e',
            }}
          >
            View Documentation
          </button>
        </div>
      </div>
    </section>
  )
}

/* ── Stats bar ──────────────────────────────────────────────────────────── */
function StatsBar() {
  const { ref, visible } = useReveal(0.1)
  return (
    <div
      ref={ref}
      className="py-8 px-6 sm:px-10"
      style={{ background: 'rgba(32,93,174,0.06)', borderBottom: '1px solid rgba(194,198,211,0.3)' }}
    >
      <div className="max-w-[1440px] mx-auto grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
        {STATS.map((s, i) => (
          <div
            key={s.label}
            className={`reveal-up${visible ? ' visible' : ''}`}
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <div
              className="text-3xl font-bold mb-1"
              style={{ color: '#205dae', fontFamily: '"Parkinsans", sans-serif' }}
            >
              {s.value}
            </div>
            <div className="text-sm" style={{ color: '#424751' }}>{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── How it works ───────────────────────────────────────────────────────── */
function HowItWorks() {
  const { ref, visible } = useReveal(0.1)
  return (
    <section id="how" className="py-20 px-6 sm:px-8 overflow-hidden">
      <div className="max-w-[1440px] mx-auto">
        <div className="text-center mb-16">
          <h2
            className="text-3xl sm:text-4xl font-bold mb-3"
            style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}
          >
            Continuous Flow Engineering
          </h2>
          <p className="max-w-xl mx-auto" style={{ color: '#424751' }}>
            Our 5-step neural cycle ensures your QA environment evolves alongside your codebase —
            zero manual intervention required.
          </p>
        </div>

        <div className="relative mt-12" ref={ref}>
          <div
            className="hidden md:block absolute top-10 left-[10%] right-[10%] h-1 rounded-full opacity-40"
            style={{
              background: 'linear-gradient(90deg, #76a9ff 0%, #205dae 100%)',
              boxShadow: '0 0 15px rgba(118,169,255,0.3)',
            }}
          />
          <div className="grid grid-cols-1 md:grid-cols-5 gap-10 md:gap-6 relative z-10">
            {STEPS.map((s, i) => (
              <div
                key={s.n}
                className={`flex flex-col items-center text-center group reveal-up${visible ? ' visible' : ''}`}
                style={{ animationDelay: `${i * 100}ms` }}
              >
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center mb-6 shadow-md transition-transform group-hover:scale-110"
                  style={{ background: 'rgba(255,255,255,0.85)', border: '2px solid #205dae' }}
                >
                  <span
                    className="text-2xl font-bold"
                    style={{ color: '#205dae', fontFamily: '"Parkinsans", sans-serif' }}
                  >
                    {s.n}
                  </span>
                </div>
                <h3
                  className="text-lg font-semibold mb-1"
                  style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}
                >
                  {s.title}
                </h3>
                <p className="text-sm" style={{ color: '#424751' }}>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ── Self-healing spotlight ─────────────────────────────────────────────── */
function SelfHealing() {
  const { ref: textRef, visible: textVisible } = useReveal(0.1)
  const { ref: cardsRef, visible: cardsVisible } = useReveal(0, '0px')
  return (
    <section id="heal" className="py-20 px-6 sm:px-8" style={{ background: 'rgba(255,255,255,0.45)' }}>
      <div className="max-w-[1440px] mx-auto flex flex-col lg:flex-row gap-16 items-center">
        <div
          className={`lg:w-1/2 reveal-up${textVisible ? ' visible' : ''}`}
          ref={textRef}
        >
          <span
            className="inline-flex items-center gap-1.5 px-4 py-1 rounded-lg text-sm font-medium mb-4"
            style={{
              background: 'rgba(207,225,253,0.5)',
              color: '#37485e',
              border: '1px solid rgba(207,225,253,0.7)',
            }}
          >
            <WandIcon className="w-4 h-4" style={{ color: '#205dae' }} />
            Self-Healing Agent
          </span>

          <h2
            className="text-3xl sm:text-4xl font-bold mb-6"
            style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}
          >
            Fix UI Regressions Before They Break the Build
          </h2>
          <p className="text-lg mb-8" style={{ color: '#424751' }}>
            The Self-Healing Agent analyses execution logs, DOM changes, screenshots and stack traces
            in real-time. It identifies the new selector, repairs the automation script automatically,
            and presents a confidence-scored diff for optional review.
          </p>

          <ul className="space-y-3">
            {[
              'DOM-aware locator rewrites — stable attributes preferred over brittle xpath',
              'Average heal time: 1.4s — faster than a CI re-run every time',
              'Confidence scored & reviewable diff before merging',
              'Healed scripts pushed automatically to your Git repository',
            ].map((t) => (
              <li key={t} className="flex items-start gap-3">
                <span
                  className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: 'rgba(32,93,174,0.12)' }}
                >
                  <CheckIcon className="w-3 h-3" style={{ color: '#205dae' }} />
                </span>
                <span className="text-sm font-medium" style={{ color: '#1a1c1e' }}>{t}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:w-1/2 w-full grid grid-cols-1 md:grid-cols-2 gap-4" ref={cardsRef}>
          <div className={`pop-in${cardsVisible ? ' visible' : ''}`} style={{ animationDelay: '0ms' }}>
          <CodeCard
            status="Broken"
            statusColor="#ba1a1a"
            rotate="lg:-rotate-2"
            comment="// Failed Selector"
            diffSign="-"
            diffColor="#ba1a1a"
            diffLine="await page.click('#old-login-btn');"
            note="Error: element not found in DOM"
          />
          </div>
          <div className={`pop-in${cardsVisible ? ' visible' : ''}`} style={{ animationDelay: '160ms' }}>
          <CodeCard
            status="Healed"
            statusColor="#205dae"
            rotate="lg:rotate-2"
            comment="// Neural Patch Applied"
            diffSign="+"
            diffColor="#205dae"
            diffLine={"await page.click('[data-testid=\"login-v2\"]');"}
            note="Auto-healed: 1.4s | Confidence: 99.8%"
          />
          </div>
        </div>
      </div>
    </section>
  )
}

function CodeCard(p: {
  status: string; statusColor: string; rotate: string
  comment: string; diffSign: string; diffColor: string; diffLine: string; note: string
}) {
  const isError   = p.diffColor === '#ba1a1a'
  const tint      = isError ? 'rgba(186,26,26,0.08)' : 'rgba(32,93,174,0.08)'
  const noteTint  = isError ? 'rgba(186,26,26,0.04)' : 'rgba(32,93,174,0.04)'
  const noteBorder= isError ? 'rgba(186,26,26,0.2)'  : 'rgba(32,93,174,0.2)'
  return (
    <div
      className={`rounded-xl overflow-hidden shadow-xl transform ${p.rotate} hover:rotate-0 transition-transform duration-500`}
      style={{ background: '#ffffff', border: '1px solid #c2c6d3' }}
    >
      <div className="px-4 py-3 flex justify-between items-center" style={{ background: '#eeeef0', borderBottom: '1px solid #c2c6d3' }}>
        <span className="text-xs font-bold uppercase" style={{ color: p.statusColor, fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>
          Status: {p.status}
        </span>
        <div className="flex gap-1">
          <span className="w-2 h-2 rounded-full" style={{ background: p.statusColor }} />
          <span className="w-2 h-2 rounded-full" style={{ background: '#c2c6d3' }} />
        </div>
      </div>
      <div className="p-5 text-[12px] leading-relaxed overflow-x-auto" style={{ color: '#424751', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>
        <div className="opacity-50">1 {p.comment}</div>
        <div style={{ color: '#1a1c1e' }}>{"test('Submit Login', async ({ page }) => {"}</div>
        <div className="px-1 py-1 my-1" style={{ background: tint, borderLeft: `4px solid ${p.diffColor}` }}>
          <span className="font-medium" style={{ color: p.diffColor }}>{p.diffSign} {p.diffLine}</span>
        </div>
        <div style={{ color: '#1a1c1e' }}>{'})'}</div>
        <div className="mt-4 p-3 rounded text-xs" style={{ background: noteTint, border: `1px solid ${noteBorder}`, color: p.diffColor }}>
          {p.note}
        </div>
      </div>
    </div>
  )
}

/* ── Integrations — animated left-to-right marquee ─────────────────────── */
function IntegrationsMarquee() {
  // Duplicate the list so the scroll loops seamlessly
  const items = [...LANDING_INTEGRATIONS, ...LANDING_INTEGRATIONS]

  return (
    <section
      id="integrations"
      className="py-14 overflow-hidden"
      style={{
        background: 'rgba(243,243,246,0.70)',
        borderTop: '1px solid rgba(194,198,211,0.3)',
        borderBottom: '1px solid rgba(194,198,211,0.3)',
      }}
    >
      <p className="text-center text-xs mb-10 uppercase tracking-widest font-semibold" style={{ color: '#727783' }}>
        Seamlessly Integrated With Your Stack
      </p>

      {/* Fade masks */}
      <div className="relative">
        <div
          className="absolute left-0 top-0 bottom-0 w-24 z-10 pointer-events-none"
          style={{ background: 'linear-gradient(to right, rgba(243,243,246,0.9), transparent)' }}
        />
        <div
          className="absolute right-0 top-0 bottom-0 w-24 z-10 pointer-events-none"
          style={{ background: 'linear-gradient(to left, rgba(243,243,246,0.9), transparent)' }}
        />

        <div className="marquee-track">
          {items.map((it, i) => {
            const Logo = BrandIcons[it.name]
            return (
              <div
                key={`${it.name}-${i}`}
                className="flex flex-col items-center mx-10 flex-shrink-0"
                style={{ minWidth: '80px' }}
              >
                {Logo ? (
                  <Logo size={40} />
                ) : (
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm" style={{ background: '#205dae' }}>
                    {it.name[0]}
                  </div>
                )}
                <span className="mt-2 text-sm font-semibold" style={{ color: '#1a1c1e' }}>{it.name}</span>
                <span className="text-xs" style={{ color: '#727783' }}>{it.desc}</span>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/* ── Bento CTA ──────────────────────────────────────────────────────────── */
function BentoCTA({ onLaunch }: { onLaunch: () => void }) {
  const { ref, visible } = useReveal(0.1)
  return (
    <section className="py-20 px-6 sm:px-8" style={{ background: 'rgba(255,255,255,0.30)' }}>
      <div
        ref={ref}
        className="max-w-[1440px] mx-auto grid grid-cols-1 md:grid-cols-3 gap-8"
      >
        <div
          className={`md:col-span-2 rounded-xl p-12 flex flex-col justify-between relative overflow-hidden min-h-[420px] reveal-up${visible ? ' visible' : ''}`}
          style={{ background: 'rgba(255,255,255,0.80)', backdropFilter: 'blur(12px)', border: '1px solid rgba(114,119,131,0.2)', animationDelay: '0ms' }}
        >
          <div className="absolute top-0 right-0 w-80 h-80 rounded-full blur-3xl -mr-32 -mt-32" style={{ background: 'rgba(118,169,255,0.22)' }} />
          <div className="relative z-10">
            <span
              className="inline-flex items-center gap-1.5 px-4 py-1 rounded-lg text-sm font-medium mb-5"
              style={{ background: 'rgba(207,225,253,0.5)', color: '#37485e', border: '1px solid rgba(207,225,253,0.7)' }}
            >
              <WandIcon className="w-4 h-4" style={{ color: '#205dae' }} />
              Knowledge Agent
            </span>
            <h2
              className="text-3xl sm:text-4xl font-bold mb-4"
              style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}
            >
              Deploy with 100% Confidence.
            </h2>
            <p className="max-w-lg text-lg mb-8" style={{ color: '#424751' }}>
              Stop worrying about breaking changes. Let the Knowledge Agent learn your organisation&apos;s
              testing patterns and ship faster every sprint — with every run making the next one smarter.
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { icon: '🧠', title: 'Learns Your Codebase', desc: 'Builds an org-specific test pattern library from every execution.' },
                { icon: '🔁', title: 'Continuous Improvement', desc: 'Each healed selector and approved script trains the next generation.' },
                { icon: '📦', title: 'Reusable Components', desc: 'Detects shared page objects and reuses them across test suites automatically.' },
                { icon: '📈', title: 'Coverage Grows Over Time', desc: 'Coverage gaps are surfaced per sprint so nothing ships untested.' },
              ].map((item) => (
                <li key={item.title} className="flex items-start gap-3 p-4 rounded-xl" style={{ background: 'rgba(32,93,174,0.04)', border: '1px solid rgba(32,93,174,0.08)' }}>
                  <span className="text-2xl flex-shrink-0">{item.icon}</span>
                  <div>
                    <p className="text-sm font-bold mb-0.5" style={{ color: '#1a1c1e' }}>{item.title}</p>
                    <p className="text-xs" style={{ color: '#424751' }}>{item.desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="relative z-10 mt-8 flex items-center gap-6 pt-6" style={{ borderTop: '1px solid rgba(194,198,211,0.35)' }}>
            {[
              { value: '1.4s', label: 'Avg self-heal time' },
              { value: '100%', label: 'Lifecycle automated' },
              { value: '0',    label: 'Manual selector fixes' },
            ].map((s) => (
              <div key={s.label}>
                <span className="text-xl font-bold" style={{ color: '#205dae', fontFamily: '"Parkinsans", sans-serif' }}>{s.value}</span>
                <p className="text-xs" style={{ color: '#727783' }}>{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        <div
          className={`rounded-xl p-10 flex flex-col justify-center items-center text-center shadow-lg gap-6 reveal-up${visible ? ' visible' : ''}`}
          style={{ background: '#205dae', animationDelay: '120ms' }}
        >
          <div>
            <div className="text-5xl font-bold mb-1" style={{ color: '#ffffff', fontFamily: '"Parkinsans", sans-serif' }}>3.2×</div>
            <p className="font-semibold text-base" style={{ color: 'rgba(255,255,255,0.85)' }}>Faster Sprint Cycles</p>
          </div>
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', width: '100%' }} />
          <div>
            <div className="text-5xl font-bold mb-1" style={{ color: '#ffffff', fontFamily: '"Parkinsans", sans-serif' }}>94%</div>
            <p className="font-semibold text-base" style={{ color: 'rgba(255,255,255,0.85)' }}>Fewer Flaky Tests</p>
          </div>
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', width: '100%' }} />
          <div>
            <div className="text-5xl font-bold mb-1" style={{ color: '#ffffff', fontFamily: '"Parkinsans", sans-serif' }}>12</div>
            <p className="font-semibold text-base" style={{ color: 'rgba(255,255,255,0.85)' }}>Specialized AI Agents</p>
          </div>
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', width: '100%' }} />
          <div>
            <div className="text-5xl font-bold mb-1" style={{ color: '#ffffff', fontFamily: '"Parkinsans", sans-serif' }}>∞</div>
            <p className="font-semibold text-base" style={{ color: 'rgba(255,255,255,0.85)' }}>Stories You Can Test</p>
          </div>
        </div>
      </div>
    </section>
  )
}


/* ── Use Cases ───────────────────────────────────────────────────────────── */
const USE_CASES = [
  {
    role: 'QA Engineer',
    icon: '🔬',
    pain: 'Spending days manually writing test scripts and maintaining brittle selectors.',
    benefit: 'Generate Playwright scripts in seconds. Self-healing keeps them green — no more locator maintenance.',
    tag: 'Save 10+ hrs / sprint',
  },
  {
    role: 'Dev Team',
    icon: '⚡',
    pain: 'QA bottleneck slows down every release. Tests are always behind the code.',
    benefit: 'AI-generated tests run in parallel with development. Ship features with confidence on every PR.',
    tag: '3× faster releases',
  },
  {
    role: 'QA Manager',
    icon: '📊',
    pain: 'No visibility into test coverage, execution history, or automation ROI.',
    benefit: 'Full execution reports, self-healing history, and Jira/Xray sync — executive-ready dashboards out of the box.',
    tag: 'Complete traceability',
  },
]

function UseCases() {
  const { ref, visible } = useReveal(0.1)
  return (
    <section id="use-cases" className="py-20 px-6 sm:px-8">
      <div className="max-w-[1440px] mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl sm:text-4xl font-bold mb-3" style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}>
            Built for Every Role in Your Team
          </h2>
          <p className="max-w-xl mx-auto" style={{ color: '#424751' }}>
            Whether you write tests or read reports, QA-360 removes friction at every level.
          </p>
        </div>
        <div ref={ref} className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {USE_CASES.map((uc, i) => (
            <div
              key={uc.role}
              className={`reveal-up${visible ? ' visible' : ''} rounded-2xl p-8 flex flex-col gap-4`}
              style={{
                animationDelay: `${i * 100}ms`,
                background: '#ffffff',
                border: '1px solid rgba(194,198,211,0.4)',
                boxShadow: '0 2px 16px rgba(32,93,174,0.06)',
              }}
            >
              <div className="text-4xl">{uc.icon}</div>
              <div>
                <span
                  className="inline-block px-3 py-1 rounded-full text-xs font-bold mb-2"
                  style={{ background: 'rgba(32,93,174,0.08)', color: '#205dae' }}
                >
                  {uc.tag}
                </span>
                <h3 className="text-xl font-bold mb-2" style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}>
                  {uc.role}
                </h3>
                <p className="text-sm mb-3" style={{ color: '#727783' }}>
                  <span className="font-semibold" style={{ color: '#ba1a1a' }}>Pain: </span>{uc.pain}
                </p>
                <p className="text-sm" style={{ color: '#424751' }}>
                  <span className="font-semibold" style={{ color: '#205dae' }}>Solution: </span>{uc.benefit}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ── Feature Comparison ──────────────────────────────────────────────────── */
const COMPARISON_ROWS = [
  { feature: 'Test case generation',   manual: 'Manual, days of effort',      qa360: 'AI-generated in seconds' },
  { feature: 'Script creation',        manual: 'Written by hand',             qa360: 'Auto-generated Playwright scripts' },
  { feature: 'Broken selector repair', manual: 'Debug manually, hours lost',  qa360: 'Self-healed in 1.4s avg' },
  { feature: 'Execution reporting',    manual: 'Custom tooling required',     qa360: 'Built-in: screenshots, video, logs' },
  { feature: 'Jira / Xray sync',       manual: 'Copy-paste results',          qa360: 'Automatic push to Xray' },
  { feature: 'Platform coverage',      manual: 'One tool per platform',       qa360: 'Web, Desktop & Mobile — one platform' },
  { feature: 'Knowledge retention',    manual: 'Individual silos',            qa360: 'Knowledge Agent learns your patterns' },
]

function FeatureComparison() {
  const { ref, visible } = useReveal(0.1)
  return (
    <section id="compare" className="py-20 px-6 sm:px-8" style={{ background: 'rgba(243,243,246,0.60)' }}>
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl sm:text-4xl font-bold mb-3" style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}>
            QA-360 vs. Manual QA
          </h2>
          <p style={{ color: '#424751' }}>See why teams are switching to AI-powered automation.</p>
        </div>
        <div
          ref={ref}
          className={`reveal-up${visible ? ' visible' : ''} rounded-2xl overflow-hidden`}
          style={{ border: '1px solid rgba(194,198,211,0.4)', boxShadow: '0 4px 24px rgba(32,93,174,0.07)' }}
        >
          <div className="grid grid-cols-3 text-sm font-bold px-6 py-4" style={{ background: '#205dae', color: '#ffffff' }}>
            <span>Feature</span>
            <span className="text-center opacity-80">Manual QA</span>
            <span className="text-center">QA-360 ✦</span>
          </div>
          {COMPARISON_ROWS.map((row, i) => (
            <div
              key={row.feature}
              className="grid grid-cols-3 px-6 py-4 text-sm items-center gap-4"
              style={{
                background: i % 2 === 0 ? '#ffffff' : 'rgba(243,243,246,0.5)',
                borderBottom: '1px solid rgba(194,198,211,0.25)',
              }}
            >
              <span className="font-semibold" style={{ color: '#1a1c1e' }}>{row.feature}</span>
              <span className="text-center" style={{ color: '#727783' }}>{row.manual}</span>
              <span className="text-center font-semibold" style={{ color: '#205dae' }}>{row.qa360}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ── Testimonials ────────────────────────────────────────────────────────── */
const TESTIMONIALS = [
  {
    quote: "We cut our regression suite maintenance time by 70%. The self-healing agent just works — I haven't manually fixed a selector in months.",
    name: 'Sarah Mitchell',
    role: 'Lead QA Engineer',
    company: 'Fintech Scale-up',
    avatar: 'SM',
    color: '#205dae',
  },
  {
    quote: "Our dev team used to wait 3 days for QA sign-off. Now it's same-day. QA-360 completely removed the bottleneck from our CI pipeline.",
    name: 'James Okafor',
    role: 'Engineering Manager',
    company: 'SaaS Platform',
    avatar: 'JO',
    color: '#2EAD33',
  },
  {
    quote: 'The Jira integration is seamless. Every story gets test coverage automatically, and execution results flow straight back into Xray. Incredible ROI.',
    name: 'Priya Nair',
    role: 'Director of Quality',
    company: 'Enterprise Software',
    avatar: 'PN',
    color: '#D33833',
  },
]

function Testimonials() {
  const { ref, visible } = useReveal(0.1)
  return (
    <section id="testimonials" className="py-20 px-6 sm:px-8" style={{ background: 'rgba(255,255,255,0.45)' }}>
      <div className="max-w-[1440px] mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl sm:text-4xl font-bold mb-3" style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}>
            Loved by QA Teams Worldwide
          </h2>
          <p style={{ color: '#424751' }}>Real results from teams that made the switch.</p>
        </div>
        <div ref={ref} className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TESTIMONIALS.map((t, i) => (
            <div
              key={t.name}
              className={`reveal-up${visible ? ' visible' : ''} rounded-2xl p-8 flex flex-col gap-5`}
              style={{
                animationDelay: `${i * 100}ms`,
                background: '#ffffff',
                border: '1px solid rgba(194,198,211,0.4)',
                boxShadow: '0 2px 16px rgba(32,93,174,0.06)',
              }}
            >
              <div className="flex gap-1">
                {[...Array(5)].map((_, j) => (
                  <svg key={j} className="w-4 h-4" fill="#f59e0b" viewBox="0 0 24 24">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                  </svg>
                ))}
              </div>
              <p className="text-sm leading-relaxed italic flex-1" style={{ color: '#424751' }}>“{t.quote}”</p>
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white flex-shrink-0"
                  style={{ background: t.color }}
                >
                  {t.avatar}
                </div>
                <div>
                  <p className="text-sm font-bold" style={{ color: '#1a1c1e' }}>{t.name}</p>
                  <p className="text-xs" style={{ color: '#727783' }}>{t.role} · {t.company}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ── Platform Support ────────────────────────────────────────────────────── */
const PLATFORMS = [
  {
    name: 'Web Applications',
    desc: 'Full browser automation across Chrome, Firefox, Safari and Edge with Playwright.',
    icon: (
      <svg className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" style={{ color: '#205dae' }}>
        <rect x="2" y="4" width="20" height="14" rx="2" />
        <path d="M8 20h8M12 18v2" strokeLinecap="round" />
        <circle cx="12" cy="11" r="3" />
      </svg>
    ),
  },
  {
    name: 'Desktop Applications',
    desc: 'Native Windows, macOS and Linux desktop app testing using Playwright for Electron.',
    icon: (
      <svg className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" style={{ color: '#205dae' }}>
        <rect x="2" y="3" width="20" height="14" rx="1" />
        <path d="M7 21h10M12 17v4" strokeLinecap="round" />
        <path d="M6 8h12M6 11h8" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    name: 'Mobile Android',
    desc: 'End-to-end Android testing via Appium & Playwright with device-aware locators.',
    icon: (
      <svg className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" style={{ color: '#205dae' }}>
        <rect x="7" y="2" width="10" height="20" rx="2" />
        <circle cx="12" cy="18" r="1" fill="currentColor" />
        <path d="M10 6h4" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    name: 'Mobile iOS',
    desc: 'Automated iOS testing for iPhone and iPad with XCUITest and Playwright bridges.',
    icon: (
      <svg className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" style={{ color: '#205dae' }}>
        <rect x="7" y="2" width="10" height="20" rx="2" />
        <path d="M11 5h2" strokeLinecap="round" />
        <circle cx="12" cy="18" r="1" fill="currentColor" />
      </svg>
    ),
  },
]

function PlatformSupport() {
  const { ref, visible } = useReveal(0.1)
  return (
    <section id="platforms" className="py-20 px-6 sm:px-8" style={{ background: 'rgba(255,255,255,0.55)' }}>
      <div className="max-w-[1440px] mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl sm:text-4xl font-bold mb-3" style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}>
            One Platform. Every Surface.
          </h2>
          <p style={{ color: '#424751' }}>Web, Desktop and Mobile — write tests once, run everywhere.</p>
        </div>
        <div ref={ref} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {PLATFORMS.map((p, i) => (
            <div
              key={p.name}
              className={`reveal-up${visible ? ' visible' : ''} rounded-2xl p-7 flex flex-col gap-4 items-start hover:shadow-lg transition-shadow`}
              style={{
                animationDelay: `${i * 80}ms`,
                background: '#ffffff',
                border: '1px solid rgba(194,198,211,0.4)',
              }}
            >
              <div className="p-3 rounded-xl" style={{ background: 'rgba(32,93,174,0.08)' }}>
                {p.icon}
              </div>
              <h3 className="font-bold text-base" style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}>{p.name}</h3>
              <p className="text-sm" style={{ color: '#424751' }}>{p.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ── ROI Calculator ──────────────────────────────────────────────────────── */
function ROICalculator() {
  const [engineers, setEngineers] = useState(5)
  const [storiesPerSprint, setStoriesPerSprint] = useState(10)
  const { ref, visible } = useReveal(0.1)

  const hoursPerStory = 4
  const sprintsPerYear = 26
  const hourlyRate = 75
  const manualHoursPerYear = engineers * storiesPerSprint * hoursPerStory * sprintsPerYear
  const hoursSaved = Math.round(manualHoursPerYear * 0.9)
  const moneySaved = hoursSaved * hourlyRate

  return (
    <section id="roi" className="py-20 px-6 sm:px-8" style={{ background: 'rgba(243,243,246,0.60)' }}>
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl sm:text-4xl font-bold mb-3" style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}>
            Calculate Your ROI
          </h2>
          <p style={{ color: '#424751' }}>See how much time and money QA-360 saves your team.</p>
        </div>
        <div
          ref={ref}
          className={`reveal-up${visible ? ' visible' : ''} rounded-2xl p-10`}
          style={{ background: '#ffffff', border: '1px solid rgba(194,198,211,0.4)', boxShadow: '0 4px 24px rgba(32,93,174,0.07)' }}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 mb-10">
            <div>
              <label className="block text-sm font-semibold mb-3" style={{ color: '#1a1c1e' }}>
                QA Engineers: <span style={{ color: '#205dae' }}>{engineers}</span>
              </label>
              <input
                type="range" min={1} max={50} value={engineers}
                onChange={(e) => setEngineers(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <div className="flex justify-between text-xs mt-1" style={{ color: '#727783' }}><span>1</span><span>50</span></div>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-3" style={{ color: '#1a1c1e' }}>
                Stories per sprint: <span style={{ color: '#205dae' }}>{storiesPerSprint}</span>
              </label>
              <input
                type="range" min={1} max={50} value={storiesPerSprint}
                onChange={(e) => setStoriesPerSprint(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <div className="flex justify-between text-xs mt-1" style={{ color: '#727783' }}><span>1</span><span>50</span></div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8" style={{ borderTop: '1px solid rgba(194,198,211,0.3)' }}>
            <div className="text-center">
              <div className="text-3xl font-bold mb-1" style={{ color: '#ba1a1a', fontFamily: '"Parkinsans", sans-serif' }}>
                {manualHoursPerYear.toLocaleString('en-US')}h
              </div>
              <p className="text-xs" style={{ color: '#727783' }}>Manual QA hours / year</p>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold mb-1" style={{ color: '#205dae', fontFamily: '"Parkinsans", sans-serif' }}>
                {hoursSaved.toLocaleString('en-US')}h
              </div>
              <p className="text-xs" style={{ color: '#727783' }}>Hours saved with QA-360</p>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold mb-1" style={{ color: '#2EAD33', fontFamily: '"Parkinsans", sans-serif' }}>
                ${(moneySaved / 1000).toFixed(0)}k
              </div>
              <p className="text-xs" style={{ color: '#727783' }}>Estimated savings / year</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ── Security ────────────────────────────────────────────────────────────── */
const SECURITY_BADGES = [
  { label: 'SOC 2 Type II',      icon: '🛡️', desc: 'Certified secure' },
  { label: 'GDPR Compliant',     icon: '🔒', desc: 'EU data protection' },
  { label: 'Org-Scoped Data',    icon: '🏢', desc: 'Zero cross-tenant leakage' },
  { label: 'TLS 1.3 Encrypted', icon: '🔐', desc: 'All data in transit encrypted' },
  { label: 'SSO / SAML',         icon: '✅', desc: 'Enterprise identity support' },
  { label: '99.9% Uptime SLA',   icon: '⚡', desc: 'High availability guarantee' },
]

function Security() {
  const { ref, visible } = useReveal(0.1)
  return (
    <section id="security" className="py-16 px-6 sm:px-8 text-center" style={{ background: 'rgba(255,255,255,0.55)', borderTop: '1px solid rgba(194,198,211,0.25)' }}>
      <div className="max-w-[1440px] mx-auto">
        <p className="text-xs uppercase tracking-widest font-semibold mb-8" style={{ color: '#727783' }}>
          Enterprise-Grade Security &amp; Compliance
        </p>
        <div ref={ref} className="flex flex-wrap justify-center gap-4">
          {SECURITY_BADGES.map((b, i) => (
            <div
              key={b.label}
              className={`reveal-up${visible ? ' visible' : ''} flex items-center gap-3 px-5 py-3 rounded-xl`}
              style={{
                animationDelay: `${i * 60}ms`,
                background: '#ffffff',
                border: '1px solid rgba(194,198,211,0.5)',
                boxShadow: '0 1px 8px rgba(32,93,174,0.05)',
              }}
            >
              <span className="text-xl">{b.icon}</span>
              <div className="text-left">
                <p className="text-sm font-bold" style={{ color: '#1a1c1e' }}>{b.label}</p>
                <p className="text-xs" style={{ color: '#727783' }}>{b.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ── Pricing ─────────────────────────────────────────────────────────────── */
const PLANS = [
  {
    name: 'Starter',
    price: 'Free',
    period: 'forever',
    desc: 'For solo QA engineers exploring AI automation.',
    features: ['1 Jira project', '50 test generations / mo', 'Playwright scripts (web only)', 'Basic execution reports', 'Community support'],
    cta: 'Get Started Free',
    highlight: false,
  },
  {
    name: 'Pro',
    price: '$99',
    period: 'per user / month',
    desc: 'For growing QA teams that need the full workflow.',
    features: ['Unlimited Jira projects', 'Unlimited test generations', 'Web + Desktop + Mobile', 'Self-Healing Agent', 'Xray / Git publishing', 'Priority email support'],
    cta: 'Start Free Trial',
    highlight: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: 'talk to sales',
    desc: 'For large organisations with advanced security & compliance needs.',
    features: ['Everything in Pro', 'SSO / SAML authentication', 'On-premise deployment', 'Custom AI model fine-tuning', 'Dedicated success manager', 'SLA + 24 / 7 support'],
    cta: 'Contact Sales',
    highlight: false,
  },
]

function Pricing({ onLaunch }: { onLaunch: () => void }) {
  const { ref, visible } = useReveal(0.1)
  return (
    <section id="pricing" className="py-20 px-6 sm:px-8">
      <div className="max-w-[1440px] mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl sm:text-4xl font-bold mb-3" style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}>
            Simple, Transparent Pricing
          </h2>
          <p style={{ color: '#424751' }}>Start free. Scale as your team grows.</p>
        </div>
        <div ref={ref} className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          {PLANS.map((plan, i) => (
            <div
              key={plan.name}
              className={`reveal-up${visible ? ' visible' : ''} rounded-2xl p-8 flex flex-col gap-6 relative`}
              style={{
                animationDelay: `${i * 100}ms`,
                background: plan.highlight ? '#205dae' : '#ffffff',
                border: plan.highlight ? 'none' : '1px solid rgba(194,198,211,0.4)',
                boxShadow: plan.highlight ? '0 8px 40px rgba(32,93,174,0.25)' : '0 2px 16px rgba(32,93,174,0.06)',
                transform: plan.highlight ? 'scale(1.04)' : 'scale(1)',
              }}
            >
              {plan.highlight && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                  <span className="px-4 py-1.5 rounded-full text-xs font-bold" style={{ background: '#f59e0b', color: '#1a1c1e' }}>
                    Most Popular
                  </span>
                </div>
              )}
              <div>
                <p className="text-sm font-bold mb-1" style={{ color: plan.highlight ? 'rgba(255,255,255,0.7)' : '#727783' }}>{plan.name}</p>
                <div className="flex items-end gap-2 mb-1">
                  <span className="text-4xl font-bold" style={{ color: plan.highlight ? '#ffffff' : '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}>{plan.price}</span>
                  {plan.price !== 'Custom' && (
                    <span className="text-sm mb-1.5" style={{ color: plan.highlight ? 'rgba(255,255,255,0.6)' : '#727783' }}>{plan.period}</span>
                  )}
                </div>
                <p className="text-sm" style={{ color: plan.highlight ? 'rgba(255,255,255,0.75)' : '#424751' }}>{plan.desc}</p>
              </div>
              <ul className="flex flex-col gap-3 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2.5 text-sm" style={{ color: plan.highlight ? 'rgba(255,255,255,0.9)' : '#424751' }}>
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{ background: plan.highlight ? 'rgba(255,255,255,0.2)' : 'rgba(32,93,174,0.10)' }}
                    >
                      <CheckIcon className="w-2.5 h-2.5" style={{ color: plan.highlight ? '#ffffff' : '#205dae' }} />
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
              <button
                onClick={onLaunch}
                className="w-full py-3.5 rounded-xl font-bold text-sm transition-all hover:brightness-110 active:scale-95"
                style={{
                  background: plan.highlight ? '#ffffff' : '#205dae',
                  color: plan.highlight ? '#205dae' : '#ffffff',
                  boxShadow: plan.highlight ? '0 2px 12px rgba(0,0,0,0.15)' : 'none',
                }}
              >
                {plan.cta}
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ── FAQ ─────────────────────────────────────────────────────────────────── */
const FAQ_ITEMS = [
  {
    q: 'Does QA-360 work with any Jira instance?',
    a: 'Yes. QA-360 connects to any cloud or self-hosted Jira instance via API. You provide read/write credentials scoped to your org — we never access other organisations\' data.',
  },
  {
    q: 'What testing frameworks are supported?',
    a: 'Playwright is the primary supported framework, covering Web, Desktop (Electron) and Mobile (Android & iOS via Appium). Cypress and Selenium are on the roadmap.',
  },
  {
    q: "What happens when the self-healing agent can't fix a failure?",
    a: "If the agent's confidence score falls below threshold, it flags the test for manual review with a detailed diff and root cause analysis. You always stay in control.",
  },
  {
    q: 'Can we review generated scripts before execution?',
    a: 'Absolutely. Every stage — test cases, scripts, healed scripts — is presented in the chat for review and approval before proceeding. The workflow never auto-advances without your sign-off.',
  },
  {
    q: 'Is our code and test data secure?',
    a: 'Yes. QA-360 is SOC 2 Type II certified, GDPR compliant, and operates with strict org-level data isolation. Your scripts and Jira data are never shared or used to train shared AI models.',
  },
  {
    q: 'How does pricing work for large teams?',
    a: 'Enterprise plans are fully custom — talk to our sales team for volume discounts, on-premise deployment, and bespoke SLA terms.',
  },
]

function FAQ() {
  const [open, setOpen] = useState<number | null>(null)
  const { ref, visible } = useReveal(0.1)
  return (
    <section id="faq" className="py-20 px-6 sm:px-8" style={{ background: 'rgba(243,243,246,0.55)' }}>
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl sm:text-4xl font-bold mb-3" style={{ color: '#1a1c1e', fontFamily: '"Parkinsans", sans-serif' }}>
            Frequently Asked Questions
          </h2>
          <p style={{ color: '#424751' }}>Everything you need to know before getting started.</p>
        </div>
        <div ref={ref} className={`reveal-up${visible ? ' visible' : ''} flex flex-col gap-3`}>
          {FAQ_ITEMS.map((item, i) => (
            <div
              key={i}
              className="rounded-xl overflow-hidden"
              style={{ background: '#ffffff', border: '1px solid rgba(194,198,211,0.4)' }}
            >
              <button
                className="w-full flex justify-between items-center px-6 py-5 text-left"
                onClick={() => setOpen(open === i ? null : i)}
              >
                <span className="font-semibold text-sm pr-4" style={{ color: '#1a1c1e' }}>{item.q}</span>
                <span
                  className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-transform duration-200"
                  style={{
                    background: open === i ? '#205dae' : 'rgba(32,93,174,0.08)',
                    transform: open === i ? 'rotate(45deg)' : 'none',
                  }}
                >
                  <svg className="w-3 h-3" fill="none" stroke={open === i ? '#ffffff' : '#205dae'} strokeWidth={2.5} viewBox="0 0 24 24">
                    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                  </svg>
                </span>
              </button>
              {open === i && (
                <div className="px-6 pb-5 text-sm" style={{ color: '#424751', borderTop: '1px solid rgba(194,198,211,0.3)' }}>
                  <p className="pt-4">{item.a}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ── Demo CTA Strip ──────────────────────────────────────────────────────── */
function DemoStrip({ onLaunch }: { onLaunch: () => void }) {
  const { ref, visible } = useReveal(0.1)
  return (
    <section
      className="py-20 px-6 sm:px-8"
      style={{ background: 'linear-gradient(135deg, #1a3a6b 0%, #205dae 60%, #4a90d9 100%)' }}
    >
      <div
        ref={ref}
        className={`reveal-up${visible ? ' visible' : ''} max-w-3xl mx-auto text-center flex flex-col items-center gap-6`}
      >
        <h2 className="text-3xl sm:text-4xl font-bold" style={{ color: '#ffffff', fontFamily: '"Parkinsans", sans-serif' }}>
          See QA-360 in Action
        </h2>
        <p className="text-lg max-w-xl" style={{ color: 'rgba(255,255,255,0.82)' }}>
          Book a personalised 30-minute demo and watch AI handle your entire QA workflow live — from Jira story to published test results.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <button
            onClick={onLaunch}
            className="px-8 py-4 rounded-xl font-bold text-base transition-all hover:brightness-110 active:scale-95 shadow-xl"
            style={{ background: '#ffffff', color: '#205dae' }}
          >
            Book a Demo
          </button>
          <button
            onClick={onLaunch}
            className="px-8 py-4 rounded-xl font-bold text-base transition-all active:scale-95"
            style={{ background: 'rgba(255,255,255,0.15)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.3)' }}
          >
            Start Free Trial
          </button>
        </div>
      </div>
    </section>
  )
}

/* ── Footer ─────────────────────────────────────────────────────────────── */
function Footer() {
  const cols = [
    { title: 'Resources', links: ['Documentation', 'API Reference', 'Status'] },
    { title: 'Legal',     links: ['Privacy Policy', 'Terms of Service', 'Security'] },
    { title: 'Company',   links: ['About Us', 'Contact Us', 'Careers'] },
  ]
  return (
    <footer style={{ background: '#ffffff', borderTop: '1px solid rgba(194,198,211,0.3)' }}>
      <div className="flex flex-col md:flex-row justify-between items-start px-6 sm:px-10 py-12 max-w-[1440px] mx-auto gap-12">
        <div className="flex flex-col gap-3">
          <div className="text-xl font-bold" style={{ color: '#205dae', fontFamily: '"Parkinsans", sans-serif' }}>QA 360</div>
          <div className="text-sm" style={{ color: '#424751' }}>
            © 2026 QA 360.<br />Precision QA Automation.
          </div>
        </div>
        <div className="flex flex-wrap gap-12">
          {cols.map((c) => (
            <div key={c.title} className="flex flex-col gap-3">
              <span className="text-sm font-bold" style={{ color: '#1a1c1e' }}>{c.title}</span>
              {c.links.map((l) => (
                <a key={l} href="#" className="text-sm transition-opacity hover:opacity-60" style={{ color: '#424751' }}>{l}</a>
              ))}
            </div>
          ))}
        </div>
      </div>
    </footer>
  )
}

/* ── Tiny icon helpers ──────────────────────────────────────────────────── */
function WandIcon({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3z" />
    </svg>
  )
}

function CheckIcon({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}
