'use client'

import { useEffect, useRef } from 'react'
import { Message } from '@/lib/types'
import MessageRenderer from '../messages/MessageRenderer'

interface Props {
  messages: Message[]
  isProcessing?: boolean
  onAction: (action: string, payload?: unknown) => void
}

export default function MessageList({ messages, isProcessing, onAction }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isProcessing])

  const lastId = messages[messages.length - 1]?.id

  return (
    <div className="flex-1 overflow-y-auto" style={{ background: '#f4f7fb' }}>
      <div className="px-6 py-6 space-y-5">
        {messages.map((message) => (
          <div key={message.id} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {message.role === 'assistant' && (
              <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm" style={{ background: '#205dae' }}>
                <svg className="w-4.5 h-4.5 text-white" fill="currentColor" viewBox="0 0 24 24" style={{ width: '18px', height: '18px' }}>
                  <path d="M12 2a2 2 0 012 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 017 7h1a1 1 0 010 2h-1v1a2 2 0 01-2 2H5a2 2 0 01-2-2v-1H2a1 1 0 010-2h1a7 7 0 017-7h1V5.73c-.6-.34-1-.99-1-1.73a2 2 0 012-2z" />
                </svg>
              </div>
            )}

            <div
              className={`${message.role === 'user'
                ? 'max-w-[75%] text-white rounded-2xl rounded-tr-sm px-4 py-2.5'
                : 'min-w-0 rounded-2xl px-5 py-4 shadow-sm'
              }`}
              style={message.role === 'user'
                ? { background: '#205dae' }
                : { background: '#ffffff', border: '1px solid #e8edf5', width: '75%' }
              }
            >
              {message.role === 'user' ? (
                <p className="text-sm leading-relaxed">{message.content.text}</p>
              ) : (
                <MessageRenderer
                  content={message.content}
                  interactive={message.id === lastId && !isProcessing}
                  onAction={onAction}
                />
              )}
            </div>

            {message.role === 'user' && (
              <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: '#e8edf5' }}>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: '#4e6077' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
            )}
          </div>
        ))}

        {isProcessing && (
          <div className="flex gap-3 justify-start">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm" style={{ background: '#205dae' }}>
              <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2a2 2 0 012 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 017 7h1a1 1 0 010 2h-1v1a2 2 0 01-2 2H5a2 2 0 01-2-2v-1H2a1 1 0 010-2h1a7 7 0 017-7h1V5.73c-.6-.34-1-.99-1-1.73a2 2 0 012-2z" />
              </svg>
            </div>
            <div className="flex items-center gap-1.5 rounded-2xl px-5 py-4 shadow-sm" style={{ background: '#ffffff', border: '1px solid #e8edf5', width: '75%' }}>
              {[0, 1, 2].map((i) => (
                <span key={i} className="w-2 h-2 rounded-full animate-bounce" style={{ background: '#aab0bb', animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
