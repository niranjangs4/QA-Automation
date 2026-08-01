'use client'

import { useEffect, useState } from 'react'
import { Bot, GitBranch, MonitorSmartphone, Sparkles } from 'lucide-react'
import type { OrgSettings, TestPlatform } from '@/lib/types'

const SETTINGS_KEY = 'qa360.settings'

const DEFAULT_SETTINGS: OrgSettings = {
  autoHeal: false,
  reviewHealedScripts: true,
  framework: 'playwright',
  defaultPlatform: 'web',
  defaultRepo: '',
}

const PLATFORMS: { value: TestPlatform; label: string }[] = [
  { value: 'web', label: 'Web' },
  { value: 'desktop', label: 'Desktop' },
  { value: 'mobile-android', label: 'Android' },
  { value: 'mobile-ios', label: 'iOS' },
]

export default function PreferencesPanel() {
  const [settings, setSettings] = useState<OrgSettings>(DEFAULT_SETTINGS)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY)
      if (raw) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) })
    } catch { /* ignore */ }
  }, [])

  function update<K extends keyof OrgSettings>(key: K, value: OrgSettings[K]) {
    setSaved(false)
    setSettings((current) => {
      const next = { ...current, [key]: value }
      return next.autoHeal ? { ...next, reviewHealedScripts: false } : next
    })
  }

  function save() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) } catch { /* ignore */ }
    setSaved(true)
    window.dispatchEvent(new CustomEvent('qa360:preferences-changed', { detail: settings }))
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-y-auto bg-[#f4f6fb] text-[#152033]">
      <header className="shrink-0 px-6 pt-6 pb-2 lg:px-8">
        <div className="mx-auto flex max-w-[1240px] items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#1a1c1e]">Preferences</h1>
            <p className="mt-1 text-sm text-[#5e6674]">Manage your local QA workflow defaults. Integrations and organization connections are configured in their dedicated pages.</p>
          </div>
          <button onClick={save} className="inline-flex h-11 items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#205dae,#8c76e8)] px-5 text-sm font-semibold text-white shadow-[0_10px_22px_rgba(74,107,203,0.28)] transition hover:brightness-105">
            <Sparkles size={16} />
            Save preferences
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-5 px-4 pt-4 pb-8 lg:px-6 lg:pt-6 lg:pb-10">
        {saved && <div className="rounded-2xl border border-[#bde5ce] bg-[#e9f8ef] px-4 py-3 text-sm text-[#087443]">Preferences saved in this browser.</div>}

        <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="rounded-[28px] border border-[#d8e0ec] bg-white p-6 shadow-[0_10px_30px_rgba(16,24,40,0.06)]">
            <div className="flex items-start gap-4">
              <div className="grid size-12 place-items-center rounded-2xl bg-[linear-gradient(145deg,#eef5ff,#ffffff)] text-[#205dae] shadow-sm">
                <Bot size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#1d2939]">Automation behavior</h2>
                <p className="mt-1 text-sm text-[#667085]">Control how healing and review should work for your local QA workflow.</p>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <PreferenceToggle
                label="Auto-heal and re-run"
                hint="Re-execute healed scripts automatically without a review step."
                checked={settings.autoHeal}
                onChange={(value) => update('autoHeal', value)}
              />
              <PreferenceToggle
                label="Review healed scripts"
                hint="Show repaired scripts for approval before continuing."
                checked={settings.reviewHealedScripts}
                disabled={settings.autoHeal}
                onChange={(value) => update('reviewHealedScripts', value)}
              />
            </div>
          </section>

          <section className="rounded-[28px] border border-[#d8e0ec] bg-white p-6 shadow-[0_10px_30px_rgba(16,24,40,0.06)]">
            <div className="flex items-start gap-4">
              <div className="grid size-12 place-items-center rounded-2xl bg-[linear-gradient(145deg,#eef5ff,#ffffff)] text-[#205dae] shadow-sm">
                <MonitorSmartphone size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#1d2939]">Execution defaults</h2>
                <p className="mt-1 text-sm text-[#667085]">Pick the platform and repository defaults that prefill your local experience.</p>
              </div>
            </div>

            <div className="mt-6">
              <p className="text-sm font-semibold text-[#344054]">Default platform</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {PLATFORMS.map((platform) => {
                  const active = settings.defaultPlatform === platform.value
                  return (
                    <button
                      key={platform.value}
                      type="button"
                      onClick={() => update('defaultPlatform', platform.value)}
                      className={`rounded-2xl border px-4 py-3 text-sm font-semibold transition ${active ? 'border-[#bcd2ff] bg-[linear-gradient(135deg,#edf3ff,#f2edff)] text-[#205dae] shadow-[0_6px_16px_rgba(74,107,203,0.16)]' : 'border-[#d7deea] bg-[#fbfcff] text-[#475467] hover:bg-[#f8faff]'}`}
                    >
                      {platform.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <label className="mt-6 block text-sm font-semibold text-[#344054]">
              Default repository
              <div className="relative mt-2">
                <GitBranch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#98a2b3]" />
                <input
                  value={settings.defaultRepo}
                  onChange={(event) => update('defaultRepo', event.target.value)}
                  placeholder="acme/qa-automation-suite"
                  className="h-11 w-full rounded-2xl border border-[#d7deea] bg-[#f8faff] pl-10 pr-3.5 text-[15px] text-[#152033] outline-none transition focus:border-[#76a9ff] focus:bg-white focus:ring-2 focus:ring-[#eaf1ff]"
                />
              </div>
            </label>

            <div className="mt-6 rounded-2xl border border-[#e7ecf3] bg-[#fbfcff] px-4 py-3 text-xs leading-6 text-[#667085]">
              Integrations like Jira and GitHub are no longer managed here. Use the Integrations page for connection, testing, mapping, and sync actions.
            </div>
          </section>
        </div>
      </div>
    </section>
  )
}

function PreferenceToggle({ label, hint, checked, onChange, disabled }: { label: string; hint: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return (
    <div className={`flex items-start justify-between gap-4 rounded-2xl border px-4 py-4 ${disabled ? 'border-[#eaecf0] bg-[#f8fafc] opacity-60' : 'border-[#d8e0ec] bg-[#fbfcff]'}`}>
      <div>
        <p className="text-sm font-semibold text-[#1d2939]">{label}</p>
        <p className="mt-1 text-xs leading-6 text-[#667085]">{hint}</p>
      </div>
      <button
        type="button"
        onClick={() => !disabled && onChange(!checked)}
        className={`relative mt-1 h-6 w-11 rounded-full transition ${checked ? 'bg-[#205dae]' : 'bg-[#c9d2e3]'}`}
        disabled={disabled}
      >
        <span className={`absolute top-1 size-4 rounded-full bg-white transition ${checked ? 'left-6' : 'left-1'}`} />
      </button>
    </div>
  )
}
