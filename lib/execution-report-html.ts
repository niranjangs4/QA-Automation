import type { ExecutionRecord } from '@/lib/execution-store'

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function richText(value: unknown): string {
  return esc(value)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/\r?\n/g, '<br />')
}

function detailList(title: string, items?: string[], ordered = false): string {
  if (!items?.length) return ''
  const tag = ordered ? 'ol' : 'ul'
  return `<section class="case-detail"><h4>${esc(title)}</h4><${tag}>${items.map((item) => `<li>${richText(item)}</li>`).join('')}</${tag}></section>`
}

function fmtDuration(ms?: number | null): string {
  if (!ms || ms <= 0) return '—'
  if (ms < 1000) return `${ms} ms`
  const sec = ms / 1000
  if (sec < 60) return `${sec.toFixed(1)} s`
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return `${m}m ${s}s`
}

function fmtWhen(iso?: string): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  } catch {
    return iso
  }
}

function statusTone(status: string): { bg: string; fg: string; label: string } {
  const s = status.toLowerCase()
  if (s === 'passed') return { bg: '#d8f5e2', fg: '#0f6b35', label: 'PASSED' }
  if (s === 'failed') return { bg: '#fde2e2', fg: '#9b1c1c', label: 'FAILED' }
  if (s === 'running') return { bg: '#e0ecff', fg: '#1e4b99', label: 'RUNNING' }
  return { bg: '#eef1f6', fg: '#4b5565', label: status.toUpperCase() }
}

function passRate(passed: number, total: number): number {
  if (!total) return 0
  return Math.round((passed / total) * 100)
}

/**
 * Standalone printable HTML execution report — stories, cases, results, screenshots, logs.
 */
export function buildExecutionReportHtml(record: ExecutionRecord): string {
  const ctx = record.report_context
  const summary = record.summary || {
    total: record.scripts.length,
    passed: record.scripts.filter((s) => s.status === 'passed').length,
    failed: record.scripts.filter((s) => s.status === 'failed').length,
    skipped: 0,
  }
  const rate = passRate(summary.passed, summary.total)
  const cases = ctx?.test_cases || []
  const shots = record.screenshots || []
  const generatedAt = fmtWhen(new Date().toISOString())
  const durationTotal = record.scripts.reduce((acc, s) => acc + (s.duration_ms || 0), 0)

  const caseById = new Map(cases.map((c) => [c.id, c]))

  const resultRows = record.scripts
    .map((s) => {
      const tone = statusTone(s.status)
      const meta = caseById.get(s.test_case_id)
      const hasStructuredDetails = Boolean(meta?.preconditions?.length || meta?.steps?.length || meta?.expected_results?.length)
      const caseShots = shots.filter((sh) => sh.test_case_id === s.test_case_id)
      const shotHtml = caseShots
        .slice(-3)
        .map(
          (sh) => `
          <figure class="shot">
            <img src="data:image/jpeg;base64,${sh.base64}" alt="${esc(sh.label)}" />
            <figcaption>${esc(sh.label)} · ${esc(fmtWhen(sh.captured_at))}</figcaption>
          </figure>`
        )
        .join('')

      return `
      <article class="result-card ${s.status}">
        <header>
          <div>
            <p class="eyebrow">${esc(s.test_case_id)}${meta?.story_key ? ` · ${esc(meta.story_key)}` : ''}</p>
            <h3>${richText(meta?.title || s.test_case_id)}</h3>
          </div>
          <span class="badge" style="background:${tone.bg};color:${tone.fg}">${tone.label}</span>
        </header>
        <div class="meta-grid">
          <div><span>Duration</span><strong>${esc(fmtDuration(s.duration_ms))}</strong></div>
          <div><span>Script</span><strong>${esc(s.script_id)}</strong></div>
          <div><span>Evidence</span><strong>${caseShots.length} screenshot(s)</strong></div>
        </div>
        ${meta?.description && !hasStructuredDetails ? `<p class="desc rich-text">${richText(meta.description)}</p>` : ''}
        ${hasStructuredDetails ? `<div class="case-detail-grid">${detailList('Preconditions', meta?.preconditions)}${detailList('Test steps', meta?.steps, true)}${detailList('Expected results', meta?.expected_results)}</div>` : ''}
        ${s.error ? `<div class="error-box"><strong>Failure</strong><pre>${esc(s.error)}</pre></div>` : ''}
        ${shotHtml ? `<div class="shots">${shotHtml}</div>` : '<p class="muted">No screenshot captured for this case.</p>'}
      </article>`
    })
    .join('')

  const caseRows = (cases.length ? cases : record.scripts.map((s) => ({
    id: s.test_case_id,
    title: s.test_case_id,
    story_key: null as string | null,
    description: null as string | null,
  })))
    .map((tc) => {
      const run = record.scripts.find((s) => s.test_case_id === tc.id)
      const tone = statusTone(run?.status || 'queued')
      return `
      <tr>
        <td><code>${esc(tc.id)}</code></td>
        <td class="rich-text">${richText(tc.title)}</td>
        <td>${esc(tc.story_key || '—')}</td>
        <td><span class="badge" style="background:${tone.bg};color:${tone.fg}">${tone.label}</span></td>
        <td>${esc(fmtDuration(run?.duration_ms))}</td>
      </tr>`
    })
    .join('')

  const logLines = (record.logs || [])
    .map((line) => {
      const cls = /fail|error|❌/i.test(line)
        ? 'log-fail'
        : /pass|✓/i.test(line)
          ? 'log-pass'
          : /search|open|click|fill|navigat|assert|picked|pdp/i.test(line)
            ? 'log-step'
            : ''
      return `<li class="${cls}">${esc(line)}</li>`
    })
    .join('')

  const coverShot = shots[shots.length - 1] || (record.latest_frame_base64
    ? {
        base64: record.latest_frame_base64,
        label: 'Final frame',
        captured_at: record.updated_at,
      }
    : null)

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>QA Execution Report · ${esc(record.execution_id)}</title>
  <style>
    :root {
      --ink: #142033;
      --muted: #5c6b80;
      --line: #d7e1f0;
      --paper: #f4f6fb;
      --card: #ffffff;
      --accent: #205dae;
      --accent-deep: #174d94;
      --pass: #0f6b35;
      --fail: #9b1c1c;
      --warn: #92400e;
      --shadow: 0 12px 34px rgba(30, 42, 70, 0.08);
    }
    * { box-sizing: border-box; }
    html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      margin: 0;
      font-family: "DM Sans", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
      color: var(--ink);
      background:
        radial-gradient(1000px 480px at 4% 0%, rgba(246,216,150,0.26), transparent 55%),
        radial-gradient(900px 460px at 100% 0%, rgba(140,118,232,0.18), transparent 52%),
        linear-gradient(180deg, #f5f7fc 0%, var(--paper) 55%, #f8f5f1 100%);
      line-height: 1.5;
    }
    .page {
      max-width: 980px;
      margin: 0 auto;
      padding: 28px 20px 64px;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      gap: 10px;
      justify-content: flex-end;
      flex-wrap: wrap;
      padding: 12px 0 16px;
      background: linear-gradient(180deg, rgba(244,246,251,0.97), rgba(244,246,251,0.78) 70%, transparent);
      backdrop-filter: blur(6px);
    }
    .toolbar button, .toolbar a {
      appearance: none;
      border: 0;
      border-radius: 10px;
      padding: 10px 16px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      text-decoration: none;
      color: #fff;
      background: var(--accent);
    }
    .toolbar .ghost {
      background: #fff;
      color: var(--accent-deep);
      border: 1px solid var(--line);
    }
    .hero {
      position: relative;
      overflow: hidden;
      border-radius: 24px;
      border: 1px solid #d7e1f0;
      background: linear-gradient(135deg, #ffffff 0%, #f6f9ff 55%, #f4f0ff 100%);
      color: var(--ink);
      padding: 34px 32px;
      box-shadow: var(--shadow);
    }
    .hero::after {
      content: "";
      position: absolute;
      inset: auto -40px -80px auto;
      width: 260px;
      height: 260px;
      border-radius: 50%;
      background: rgba(116,89,221,0.08);
    }
    .hero-top {
      display: flex;
      justify-content: space-between;
      gap: 18px;
      flex-wrap: wrap;
      position: relative;
      z-index: 1;
    }
    .kicker {
      letter-spacing: 0.18em;
      text-transform: uppercase;
      font-size: 11px;
      color: #205dae;
      margin: 0 0 8px;
      font-weight: 700;
    }
    .hero h1 {
      margin: 0;
      font-size: clamp(1.6rem, 3vw, 2.2rem);
      line-height: 1.15;
      max-width: 14ch;
      font-weight: 750;
    }
    .hero .sub {
      margin: 12px 0 0;
      max-width: 42ch;
      color: var(--muted);
      font-size: 14px;
    }
    .score {
      min-width: 148px;
      text-align: center;
      background: linear-gradient(145deg, #e9e4ff, #dcd4ff);
      border: 1px solid #cec3ff;
      border-radius: 22px;
      padding: 16px 14px;
    }
    .score .rate {
      color: #5e46cf;
      font-size: 42px;
      font-weight: 800;
      line-height: 1;
    }
    .score .label { color: #655a87; font-size: 12px; margin-top: 6px; }
    .stats {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      margin-top: 22px;
      position: relative;
      z-index: 1;
    }
    .stat {
      border: 1px solid #d7e1f0;
      border-radius: 16px;
      padding: 12px 14px;
    }
    .stat:nth-child(1) { background: linear-gradient(135deg, #f8dfa9, #f3c96f); border-color: #e8bd5d; }
    .stat:nth-child(2) { background: linear-gradient(135deg, #dff7e9, #c7efd8); border-color: #aee2c4; }
    .stat:nth-child(3) { background: linear-gradient(135deg, #ffe9e7, #ffd5d1); border-color: #f6c0bb; }
    .stat:nth-child(4) { background: linear-gradient(135deg, #eee9ff, #ddd5ff); border-color: #cec4ff; }
    .stat span { display: block; color: #526176; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; }
    .stat strong { font-size: 22px; font-weight: 750; }
    .section {
      margin-top: 28px;
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 22px;
      padding: 22px;
      box-shadow: var(--shadow);
    }
    .section h2 {
      margin: 0 0 4px;
      font-size: 1.15rem;
    }
    .section .lead {
      margin: 0 0 16px;
      color: var(--muted);
      font-size: 13px;
    }
    .story-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 12px;
    }
    .story-card {
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 14px;
      background: linear-gradient(180deg, #fbfffe, #f7fafc);
    }
    .story-key {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: var(--accent-deep);
      text-transform: uppercase;
    }
    .story-card h3 { margin: 6px 0 10px; font-size: 15px; }
    .story-card p { margin: 0; color: var(--muted); font-size: 13px; }
    .chip-row { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
    .chip {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 999px;
      background: #e7f5f2;
      color: var(--accent-deep);
    }
    .chip-pri { background: #fff1df; color: #9a3412; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    th, td {
      text-align: left;
      padding: 10px 8px;
      border-bottom: 1px solid var(--line);
      vertical-align: top;
    }
    th {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      background: #f1f5f9;
      padding: 2px 6px;
      border-radius: 6px;
    }
    .badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.04em;
      padding: 4px 8px;
      border-radius: 999px;
    }
    .result-card {
      border: 1px solid var(--line);
      border-radius: 18px;
      padding: 16px;
      margin-bottom: 14px;
      background: #fff;
    }
    .result-card.failed { border-color: #f1b4b4; background: #fffafa; }
    .result-card.passed { border-color: #b7e4c7; }
    .result-card header {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      align-items: flex-start;
    }
    .eyebrow {
      margin: 0;
      font-size: 11px;
      font-weight: 700;
      color: var(--muted);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .result-card h3 { margin: 4px 0 0; font-size: 16px; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      margin: 14px 0 8px;
    }
    .meta-grid span { display: block; font-size: 11px; color: var(--muted); }
    .meta-grid strong { font-size: 13px; }
    .desc { color: var(--muted); font-size: 13px; margin: 8px 0; }
    .rich-text { white-space: normal; overflow-wrap: anywhere; }
    .rich-text strong { color: var(--ink); font-weight: 750; }
    .case-detail-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      margin: 14px 0;
    }
    .case-detail {
      border: 1px solid var(--line);
      border-radius: 12px;
      background: #f9fbfd;
      padding: 12px;
      min-width: 0;
    }
    .case-detail h4 { margin: 0 0 8px; color: var(--ink); font-size: 12px; }
    .case-detail ul, .case-detail ol { margin: 0; padding-left: 18px; }
    .case-detail li { margin: 0 0 6px; color: var(--muted); font-size: 12px; line-height: 1.55; overflow-wrap: anywhere; }
    .case-detail li:last-child { margin-bottom: 0; }
    .error-box {
      margin-top: 10px;
      background: #fff1f1;
      border: 1px solid #f3c1c1;
      border-radius: 12px;
      padding: 10px 12px;
    }
    .error-box pre {
      margin: 6px 0 0;
      white-space: pre-wrap;
      word-break: break-word;
      font-size: 12px;
      color: var(--fail);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .shots {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 10px;
      margin-top: 12px;
    }
    .shot {
      margin: 0;
      border: 1px solid var(--line);
      border-radius: 12px;
      overflow: hidden;
      background: #0b1220;
    }
    .shot img {
      display: block;
      width: 100%;
      height: 150px;
      object-fit: cover;
      object-position: top;
    }
    .shot figcaption {
      background: #fff;
      color: var(--muted);
      font-size: 11px;
      padding: 6px 8px;
    }
    .cover {
      margin-top: 14px;
      border-radius: 16px;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.2);
    }
    .cover img {
      display: block;
      width: 100%;
      max-height: 280px;
      object-fit: cover;
      object-position: top;
    }
    .muted { color: var(--muted); font-size: 13px; }
    .log-list {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 420px;
      overflow: auto;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: #0f172a;
    }
    .log-list li {
      padding: 7px 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px;
      color: #cbd5e1;
      border-bottom: 1px solid rgba(148,163,184,0.15);
      white-space: pre-wrap;
      word-break: break-word;
    }
    .log-pass { color: #86efac !important; }
    .log-fail { color: #fda4af !important; }
    .log-step { color: #7dd3fc !important; }
    .footer {
      margin-top: 18px;
      color: var(--muted);
      font-size: 12px;
      text-align: center;
    }
    @media (max-width: 720px) {
      .stats, .meta-grid { grid-template-columns: 1fr 1fr; }
      .case-detail-grid { grid-template-columns: 1fr; }
      .hero h1 { max-width: none; }
    }
    @media print {
      body { background: #fff; }
      .toolbar { display: none !important; }
      .page { max-width: none; padding: 0; }
      .section, .hero, .result-card { box-shadow: none; break-inside: avoid; }
      .log-list { max-height: none; overflow: visible; }
      .shot img { height: 120px; }
      a { color: inherit; text-decoration: none; }
    }
    @page { margin: 14mm; }
  </style>
</head>
<body>
  <div class="page">
    <header class="hero">
      <div class="hero-top">
        <div>
          <p class="kicker">QA Automation Report</p>
          <h1>Execution evidence pack</h1>
          <p class="sub">
            Traceability from selected user stories through linked test cases to live browser results
            ${ctx?.target_url ? ` on ${esc(ctx.target_url)}` : ' on Amazon.in (guest)'}.
          </p>
        </div>
        <div class="score">
          <div class="rate">${rate}%</div>
          <div class="label">pass rate</div>
        </div>
      </div>
      <div class="stats">
        <div class="stat"><span>Total</span><strong>${summary.total}</strong></div>
        <div class="stat"><span>Passed</span><strong>${summary.passed}</strong></div>
        <div class="stat"><span>Failed</span><strong>${summary.failed}</strong></div>
        <div class="stat"><span>Duration</span><strong>${esc(fmtDuration(durationTotal))}</strong></div>
      </div>
      ${coverShot ? `<div class="cover"><img src="data:image/jpeg;base64,${coverShot.base64}" alt="Cover evidence" /></div>` : ''}
    </header>

    <section class="section">
      <h2>Run details</h2>
      <p class="lead">Identifiers and environment for audit / Jira attachment.</p>
      <table>
        <tbody>
          <tr><th style="width:28%">Execution ID</th><td><code>${esc(record.execution_id)}</code></td></tr>
          <tr><th>Started</th><td>${esc(fmtWhen(record.started_at))}</td></tr>
          <tr><th>Completed</th><td>${esc(fmtWhen(record.updated_at))}</td></tr>
          <tr><th>Status</th><td>${esc(record.status)}</td></tr>
          <tr><th>Browser</th><td>${esc(record.browser)}</td></tr>
          <tr><th>Environment</th><td>${esc(ctx?.environment || record.environment)}</td></tr>
          <tr><th>Platform</th><td>${esc(ctx?.platform || 'web')}</td></tr>
          <tr><th>Language</th><td>${esc(ctx?.language || 'Playwright TypeScript')}</td></tr>
          <tr><th>Generated</th><td>${esc(generatedAt)}</td></tr>
        </tbody>
      </table>
    </section>

    <section class="section">
      <h2>Test cases & outcomes</h2>
      <p class="lead">Linked / selected cases with final status.</p>
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Title</th>
            <th>Story</th>
            <th>Result</th>
            <th>Duration</th>
          </tr>
        </thead>
        <tbody>${caseRows}</tbody>
      </table>
    </section>

    <section class="section">
      <h2>Detailed results & evidence</h2>
      <p class="lead">Per-case verdict, failure details, and screenshots captured during the live run.</p>
      ${resultRows || '<p class="muted">No script results recorded.</p>'}
    </section>

    <section class="section">
      <h2>Execution log</h2>
      <p class="lead">Chronological runner output for debugging and audit.</p>
      <ul class="log-list">${logLines || '<li>No logs captured.</li>'}</ul>
    </section>

    <p class="footer">Generated by QA Automation Explore · ${esc(record.execution_id)} · ${esc(generatedAt)}</p>
  </div>
  <script>
    // Intentionally left blank: PDF download is driven from the outer UI header.
  </script>
</body>
</html>`
}
