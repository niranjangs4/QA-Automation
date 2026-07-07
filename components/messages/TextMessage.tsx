'use client'

import { useEffect, useState } from 'react'

interface Props {
  text: string
  streaming?: boolean
}

const BULLET_ICONS: Record<string, React.ReactNode> = {
  'Analyze': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>,
  'Generate': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>,
  'Create': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>,
  'Execute': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
  'Publish': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>,
}

function renderLine(line: string): React.ReactNode {
  // Quote block: lines starting with >
  if (line.startsWith('> ') || line.startsWith('>')) {
    const content = line.replace(/^>\s*/, '')
    const parsed = parseInline(content)
    return (
      <div className="flex gap-3 my-3 rounded-r-lg py-2 px-3" style={{ borderLeft: '3px solid #205dae', background: 'rgba(32,93,174,0.04)' }}>
        <p className="text-sm italic leading-relaxed" style={{ color: '#4e6077' }}>{parsed}</p>
      </div>
    )
  }
  // Bullet: lines starting with • or -
  if (line.startsWith('• ') || line.startsWith('- ') || line.startsWith('* ')) {
    const content = line.replace(/^[•\-\*]\s+/, '')
    const bold = content.match(/^\*\*([^*]+)\*\*/)
    const keyword = bold?.[1]
    const icon = keyword ? BULLET_ICONS[keyword] : null
    const rest = bold ? content.slice(bold[0].length) : content
    return (
      <li className="flex items-start gap-2.5 text-sm leading-relaxed py-0.5">
        <span className="mt-0.5 w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(32,93,174,0.1)', color: '#205dae' }}>
          {icon ?? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polyline points="20 6 9 17 4 12"/></svg>}
        </span>
        <span style={{ color: '#1a1c1e' }}>
          {keyword && <strong style={{ color: '#1a1c1e' }}>{keyword}</strong>}
          {rest}
        </span>
      </li>
    )
  }
  return <span>{parseInline(line)}</span>
}

function parseInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/)
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={i} style={{ color: '#205dae' }}>{p.slice(2, -2)}</strong>
    if (p.startsWith('*') && p.endsWith('*') && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>
    if (p.startsWith('`') && p.endsWith('`')) return <code key={i} className="px-1 py-0.5 rounded text-xs" style={{ background: 'rgba(32,93,174,0.08)', color: '#205dae', fontFamily: 'monospace' }}>{p.slice(1, -1)}</code>
    return <span key={i}>{p}</span>
  })
}

export default function TextMessage({ text, streaming }: Props) {
  const [shownLen, setShownLen] = useState(() => (streaming ? 0 : text.length))

  useEffect(() => {
    if (!streaming) return
    let i = 0
    const step = Math.max(1, Math.round(text.length / 60))
    const timer = setInterval(() => {
      i += step
      setShownLen(i >= text.length ? text.length : i)
      if (i >= text.length) clearInterval(timer)
    }, 18)
    return () => clearInterval(timer)
  }, [text, streaming])

  const shown = text.slice(0, shownLen)
  const isStreaming = streaming && shownLen < text.length
  const lines = shown.split('\n')

  const hasBullets = lines.some(l => l.startsWith('• ') || l.startsWith('- ') || l.startsWith('* '))

  const content = (
    <div className="text-sm leading-relaxed space-y-1" style={{ color: '#1a1c1e' }}>
      {hasBullets ? (
        (() => {
          const nodes: React.ReactNode[] = []
          let bullets: React.ReactNode[] = []
          lines.forEach((line, i) => {
            const isBullet = line.startsWith('• ') || line.startsWith('- ') || line.startsWith('* ')
            if (isBullet) {
              bullets.push(<span key={i}>{renderLine(line)}</span>)
            } else {
              if (bullets.length) {
                nodes.push(<ul key={`ul-${i}`} className="space-y-1 my-2">{bullets}</ul>)
                bullets = []
              }
              if (line.trim()) nodes.push(<p key={i} className="leading-relaxed">{renderLine(line)}</p>)
              else if (i > 0) nodes.push(<div key={i} className="h-1" />)
            }
          })
          if (bullets.length) nodes.push(<ul key="ul-last" className="space-y-1 my-2">{bullets}</ul>)
          return nodes
        })()
      ) : (
        lines.map((line, i) => (
          line.trim()
            ? <p key={i} className="leading-relaxed">{renderLine(line)}</p>
            : i > 0 ? <div key={i} className="h-1" /> : null
        ))
      )}
      {isStreaming && (
        <span className="inline-block w-1.5 h-4 ml-0.5 align-text-bottom animate-pulse" style={{ background: '#205dae' }} />
      )}
    </div>
  )

  return content
}
