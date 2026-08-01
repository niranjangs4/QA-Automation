'use client'

import type { ReactNode } from 'react'

const CODE_KEYWORDS = new Set([
  'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'def', 'del', 'elif', 'else',
  'except', 'export', 'extends', 'False', 'finally', 'for', 'from', 'function', 'if', 'import', 'in', 'interface',
  'is', 'lambda', 'let', 'new', 'None', 'not', 'of', 'pass', 'raise', 'return', 'static', 'super', 'switch',
  'this', 'throw', 'True', 'try', 'type', 'typeof', 'undefined', 'var', 'while', 'with', 'yield',
])

export default function LightCodeViewer({ code, language = '', maxHeight, className = '' }: { code: string; language?: string; maxHeight?: string | number; className?: string }) {
  const lines = code.replace(/\r\n/g, '\n').split('\n')
  return (
    <div className={`overflow-auto bg-white py-3 font-mono text-[12px] leading-6 selection:bg-[#b6d7ff] ${className}`} style={{ maxHeight }}>
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, index) => (
            <tr key={index} className="hover:bg-[#f6f8fa]">
              <td className="w-14 select-none border-r border-[#eef1f4] pr-3 text-right align-top text-[#8c959f]">{index + 1}</td>
              <td className="whitespace-pre pl-4 pr-6 text-[#24292f]">{highlightLine(line, language)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function highlightLine(line: string, language: string): ReactNode[] {
  const python = language.toLowerCase().includes('python')
  const json = language.toLowerCase().includes('json')
  const tokenPattern = /(`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/.*|#.*|\/\*.*?\*\/|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/g
  const parts = line.split(tokenPattern).filter(Boolean)
  let previousWord = ''

  return parts.map((part, index) => {
    let color = '#24292f'
    let fontWeight: 400 | 500 | 600 = 400
    if (/^(?:`|"|')/.test(part)) {
      color = json && new RegExp(`${escapeRegExp(part)}\\s*:`).test(line) ? '#0451a5' : '#a31515'
      fontWeight = json && color === '#0451a5' ? 500 : 400
    }
    else if (/^(?:\/\/|#|\/\*)/.test(part)) color = '#008000'
    else if (/^\d/.test(part)) color = '#098658'
    else if (CODE_KEYWORDS.has(part)) { color = '#0000ff'; fontWeight = 500 }
    else if (part === 'true' || part === 'false' || part === 'null') color = '#0000ff'
    else if (previousWord === 'class' || previousWord === 'interface' || previousWord === 'type' || /^[A-Z]/.test(part)) { color = '#267f99'; fontWeight = 500 }
    else if (/^[A-Za-z_$][\w$]*$/.test(part) && new RegExp(`\\b${part.replace(/[$]/g, '\\$&')}\\s*\\(`).test(line) && !CODE_KEYWORDS.has(part)) color = '#795e26'
    else if (!python && (part === 'test' || part === 'expect')) { color = '#795e26'; fontWeight = 600 }
    if (/^[A-Za-z_$]/.test(part)) previousWord = part
    return <span key={`${index}-${part}`} style={{ color, fontWeight }}>{part}</span>
  })
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
