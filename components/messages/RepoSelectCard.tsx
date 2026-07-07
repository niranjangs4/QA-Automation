'use client'

import { useState } from 'react'
import { Repository } from '@/lib/types'

interface Props {
  repositories: Repository[]
  interactive?: boolean
  onPublish: (choice: { mode: 'existing' | 'new'; value: string }) => void
}

export default function RepoSelectCard({ repositories, interactive = true, onPublish }: Props) {
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [selectedId, setSelectedId] = useState(repositories[0]?.id ?? '')
  const [newName, setNewName] = useState('qa-360-login-tests')

  const canPublish = mode === 'new' ? newName.trim().length > 0 : !!selectedId

  function publish() {
    if (mode === 'new') onPublish({ mode: 'new', value: newName.trim() })
    else onPublish({ mode: 'existing', value: repositories.find((r) => r.id === selectedId)?.name ?? '' })
  }

  return (
    <div className="shadow-emerald overflow-hidden" style={{ border: '1px solid var(--outline-variant)', borderRadius: '0.5rem', background: 'var(--surface-container-lowest, #fff)' }}>
      <div className="px-4 py-3 flex items-center gap-2" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--outline-variant)' }}>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--primary)' }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2 1 3 3 3h10c2 0 3-1 3-3V9c0-2-1-3-3-3h-5L9 4H7C5 4 4 5 4 7z" />
        </svg>
        <span className="text-sm font-semibold" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-parkinsans, Parkinsans, sans-serif)' }}>Publish to Git Repository</span>
      </div>

      {/* Mode tabs */}
      <div className="px-4 pt-3 flex gap-2">
        {(['existing', 'new'] as const).map((m) => (
          <button
            key={m}
            onClick={() => interactive && setMode(m)}
            className="text-xs font-medium px-3 py-1.5 rounded transition-colors"
            style={{
              background: mode === m ? 'var(--primary)' : 'var(--surface)',
              color: mode === m ? '#fff' : 'var(--on-surface-variant)',
              border: `1px solid ${mode === m ? 'var(--primary)' : 'var(--outline-variant)'}`,
            }}
          >
            {m === 'existing' ? 'Select existing' : 'Create new'}
          </button>
        ))}
      </div>

      <div className="px-4 py-3 space-y-2">
        {mode === 'existing' ? (
          repositories.map((repo) => {
            const active = selectedId === repo.id
            return (
              <button
                key={repo.id}
                onClick={() => interactive && setSelectedId(repo.id)}
                className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded transition-colors"
                style={{ background: active ? 'var(--primary-muted, #eaf1ff)' : 'var(--surface)', border: `1px solid ${active ? 'var(--primary)' : 'var(--outline-variant)'}` }}
              >
                <span className="w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0" style={{ border: `1.5px solid ${active ? 'var(--primary)' : 'var(--outline)'}` }}>
                  {active && <span className="w-2 h-2 rounded-full" style={{ background: 'var(--primary)' }} />}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>{repo.name}</p>
                  <p className="text-xs truncate" style={{ color: 'var(--outline)' }}>{repo.url} · {repo.defaultBranch} · updated {repo.lastUpdated}</p>
                </div>
                {repo.private && <span className="text-xs px-2 py-0.5 rounded-full flex-shrink-0" style={{ background: 'var(--surface-container-high, #dce9ff)', color: 'var(--on-surface-variant)', fontSize: '10px' }}>private</span>}
              </button>
            )
          })
        ) : (
          <label className="block">
            <span className="text-xs font-medium" style={{ color: 'var(--on-surface-variant)' }}>New repository name</span>
            <div className="mt-1 flex items-center rounded" style={{ background: 'var(--surface)', border: '1px solid var(--outline-variant)' }}>
              <span className="text-xs pl-3" style={{ color: 'var(--outline)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}>acme/</span>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="flex-1 text-sm px-2 py-2 bg-transparent outline-none"
                style={{ color: 'var(--on-surface)', fontFamily: 'var(--font-jetbrains-mono, monospace)' }}
              />
            </div>
          </label>
        )}
      </div>

      {interactive && (
        <div className="px-4 py-3" style={{ borderTop: '1px solid var(--surface-container-low, #eff4ff)' }}>
          <button
            onClick={publish}
            disabled={!canPublish}
            className="flex items-center gap-1.5 px-3 py-1.5 text-white text-sm font-medium rounded transition-colors disabled:opacity-40"
            style={{ background: 'var(--primary)' }}
            onMouseEnter={(e) => { if (canPublish) e.currentTarget.style.background = 'var(--primary-hover, #1a4f97)' }}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--primary)')}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
            </svg>
            Publish scripts, evidence & results
          </button>
        </div>
      )}
    </div>
  )
}
