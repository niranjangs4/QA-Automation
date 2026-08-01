'use client'

import { useRef, useState, KeyboardEvent } from 'react'

interface Props {
  onSend: (text: string) => void
  disabled?: boolean
  projectKey?: string
}

export default function MessageInput({ onSend, disabled, projectKey = 'PROJ' }: Props) {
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

  return (
    <div className="px-4 pb-4 pt-2" style={{ background: 'linear-gradient(180deg,rgba(244,247,251,0),#f4f6fb 30%)' }}>
      <div className="">
        {/* Input card */}
        <div
          className="rounded-2xl shadow-sm transition-all"
          style={{ background: '#ffffff', border: '1px solid #d9e1ee', boxShadow: '0 8px 24px rgba(50,71,112,0.07)' }}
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
              style={{ background: 'linear-gradient(145deg,#205dae,#7459dd)' }}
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
