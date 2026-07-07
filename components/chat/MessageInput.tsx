'use client'

import { useRef, useState, KeyboardEvent } from 'react'

interface Props {
  onSend: (text: string) => void
  disabled?: boolean
  projectKey?: string
}

const SUGGESTION_ICONS: Record<string, React.ReactNode> = {
  'Test': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>,
  'Generate': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>,
  'Approve': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polyline points="20 6 9 17 4 12"/></svg>,
  'Run': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polygon points="5 3 19 12 5 21 5 3"/></svg>,
  'Publish': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>,
}

function getIcon(label: string) {
  for (const [key, icon] of Object.entries(SUGGESTION_ICONS)) {
    if (label.startsWith(key)) return icon
  }
  return null
}

export default function MessageInput({ onSend, disabled, projectKey = 'PROJ' }: Props) {
  const SUGGESTIONS = [
    `Test ${projectKey}-123`,
    'Generate 3 test cases',
    'Approve selected',
    'Run the tests',
    'Publish results to Jira',
  ]
  const [text, setText] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  function handleSend() {
    const trimmed = text.trim()
    if (!trimmed || disabled) return
    onSend(trimmed)
    setText('')
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  function handleInput() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }

  function handleSuggestion(s: string) {
    onSend(s)
  }

  return (
    <div className="px-4 pb-4 pt-2" style={{ background: '#f4f7fb' }}>
      <div className="">
        {/* Suggestion chips */}
        <div className="flex gap-2 flex-wrap mb-2.5">
          {SUGGESTIONS.map((s) => {
            const icon = getIcon(s)
            return (
              <button
                key={s}
                onClick={() => handleSuggestion(s)}
                disabled={disabled}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-all disabled:opacity-40 hover:shadow-sm"
                style={{
                  background: '#ffffff',
                  borderColor: '#e0e7f0',
                  color: '#4e6077',
                  fontFamily: 'var(--font-jetbrains-mono, monospace)',
                }}
              >
                {icon && <span style={{ color: '#205dae' }}>{icon}</span>}
                {s}
              </button>
            )
          })}
        </div>

        {/* Input card */}
        <div
          className="rounded-2xl shadow-sm transition-all"
          style={{ background: '#ffffff', border: '1px solid #e0e7f0' }}
          onFocusCapture={e => {
            const el = e.currentTarget as HTMLDivElement
            el.style.borderColor = '#205dae'
            el.style.boxShadow = '0 0 0 3px rgba(32,93,174,0.1)'
          }}
          onBlurCapture={e => {
            const el = e.currentTarget as HTMLDivElement
            el.style.borderColor = '#e0e7f0'
            el.style.boxShadow = '0 1px 3px rgba(0,0,0,0.06)'
          }}
        >
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            disabled={disabled}
            placeholder={`Message QA-360... (e.g. Test ${projectKey}-123)`}
            rows={1}
            className="w-full bg-transparent resize-none text-sm outline-none leading-relaxed max-h-32 disabled:opacity-50 px-4 pt-3.5 pb-10"
            style={{ color: '#1a1c1e' }}
          />
          <div className="flex items-center justify-end px-3 pb-3 -mt-8 relative z-10">
            <button
              onClick={handleSend}
              disabled={!text.trim() || disabled}
              className="w-8 h-8 flex items-center justify-center text-white rounded-full transition-all disabled:opacity-30 shadow-sm hover:shadow-md hover:brightness-110 active:scale-95"
              style={{ background: '#205dae' }}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
              </svg>
            </button>
          </div>
        </div>

        <p className="text-xs text-center mt-2" style={{ color: '#aab0bb' }}>
          QA-360 may make mistakes. Review generated test cases and scripts before executing.
        </p>
      </div>
    </div>
  )
}
