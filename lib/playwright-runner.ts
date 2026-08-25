import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import {
  appendLog,
  setScriptStatus,
  updateExecution,
} from '@/lib/execution-store'

export type RunnableScript = {
  id: string
  testCaseId: string
  fileName?: string
  code: string
  language?: string
}

let playwrightStandardsValidated = false

function workspaceRoot() {
  return process.cwd()
}

function execDir(executionId: string) {
  return path.join(workspaceRoot(), '.qa-executions', executionId)
}

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true })
}

function ensurePlaywrightStandards() {
  if (playwrightStandardsValidated) return

  const root = workspaceRoot()
  const configPath = path.join(root, 'playwright.config.ts')
  const packageJsonPath = path.join(root, 'package.json')
  const standardConfig = `import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testMatch: ['**/*.spec.ts'],
  testIgnore: ['**/node_modules/**', '**/.next/**'],
  testDir: '.',
  workers: 1,
  outputDir: 'test-results',
  use: {
    headless: true,
    actionTimeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: undefined,
})
`

  let configNeedsWrite = false
  if (!fs.existsSync(configPath)) {
    configNeedsWrite = true
  } else {
    const current = fs.readFileSync(configPath, 'utf8')
    if (!current.includes("headless: true") || !current.includes("@playwright/test") || !current.includes("**/*.spec.ts")) {
      configNeedsWrite = true
    }
  }
  if (configNeedsWrite) {
    fs.writeFileSync(configPath, standardConfig, 'utf8')
  }

  let packageNeedsWrite = false
  let packageData: {
    name?: string
    private?: boolean
    version?: string
    devDependencies: Record<string, string>
  } = { name: 'frontend', private: true, version: '0.1.0', devDependencies: {} }
  if (fs.existsSync(packageJsonPath)) {
    try {
      packageData = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')) as typeof packageData
    } catch {
      packageNeedsWrite = true
    }
  } else {
    packageNeedsWrite = true
  }

  if (!packageData.devDependencies || typeof packageData.devDependencies !== 'object') {
    packageData.devDependencies = {}
    packageNeedsWrite = true
  }
  if (!packageData.devDependencies['@playwright/test']) {
    packageData.devDependencies['@playwright/test'] = '^1.61.1'
    packageNeedsWrite = true
  }
  if (!packageData.devDependencies.playwright) {
    packageData.devDependencies.playwright = '^1.61.1'
    packageNeedsWrite = true
  }
  if (packageNeedsWrite) {
    fs.writeFileSync(packageJsonPath, `${JSON.stringify(packageData, null, 2)}\n`, 'utf8')
  }

  playwrightStandardsValidated = true
}

function frameStreamerBootstrap(executionId: string, appOrigin: string) {
  const endpoint = `${appOrigin.replace(/\/$/, '')}/api/executions/${executionId}/frame`
  return `import { test as __qa360LiveTest } from '@playwright/test'

__qa360LiveTest.beforeEach(async ({ page }) => {
  let __qa360Sending = false
  let __qa360Stopped = false
  const __qa360Endpoint = ${JSON.stringify(endpoint)}
  const __qa360SendFrame = async () => {
    if (__qa360Sending || __qa360Stopped || page.isClosed()) return
    __qa360Sending = true
    try {
      const buffer = await page.screenshot({ type: 'jpeg', quality: 62, fullPage: false, timeout: 1500 })
      await fetch(__qa360Endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: buffer.toString('base64') }),
      })
    } catch {
      // Live preview is best-effort and must not fail the test.
    } finally {
      __qa360Sending = false
    }
  }
  const __qa360Timer = setInterval(() => { void __qa360SendFrame() }, 700)
  page.once('close', () => {
    __qa360Stopped = true
    clearInterval(__qa360Timer)
  })
  await __qa360SendFrame()
})

__qa360LiveTest.afterEach(async ({ page }) => {
  if (!page.isClosed()) {
    try {
      const buffer = await page.screenshot({ type: 'jpeg', quality: 72, fullPage: false, timeout: 2000 })
      await fetch(${JSON.stringify(endpoint)}, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: buffer.toString('base64') }),
      })
    } catch {
      // Ignore final preview capture errors.
    }
  }
})

`
}

function writeSpecFiles(executionId: string, scripts: RunnableScript[], appOrigin: string) {
  const dir = execDir(executionId)
  ensureDir(dir)
  const written: Array<{ testCaseId: string; file: string; relative: string; python: boolean }> = []
  const bootstrap = frameStreamerBootstrap(executionId, appOrigin)

  for (const script of scripts) {
    const safeId = script.testCaseId.replace(/[^a-zA-Z0-9_-]/g, '_')
    const python = isPythonScript(script)
    const requestedName = path.basename(script.fileName || '')
    const fileName = requestedName || (python ? `test_${safeId}.py` : `${safeId}.spec.ts`)
    const file = path.join(dir, fileName)
    const source = forceHeadedSource(script.code)
    fs.writeFileSync(file, python ? source : `${bootstrap}\n${source}`, 'utf8')
    const relative = path.relative(workspaceRoot(), file).split(path.sep).join('/')
    written.push({ testCaseId: script.testCaseId, file, relative, python })
  }

  return { dir, written }
}

function runSubmittedSpec(cwd: string, fileName: string, headed: boolean, onLine: (line: string) => void): Promise<{ code: number; output: string[] }> {
  const cli = path.join(workspaceRoot(), 'node_modules', '@playwright', 'test', 'cli.js')
  const output: string[] = []
  return new Promise((resolve, reject) => {
    const args = [cli, 'test', fileName, '--config', path.join(workspaceRoot(), 'playwright.config.ts'), '--reporter=line', '--workers=1']
    if (headed) args.push('--headed')
    const child = spawn(process.execPath, args, {
      cwd,
      env: { ...process.env, CI: '1' },
      windowsHide: true,
    })
    const consume = (chunk: Buffer) => String(chunk).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).forEach((line) => { output.push(line); onLine(line) })
    child.stdout.on('data', consume)
    child.stderr.on('data', consume)
    child.once('error', reject)
    child.once('close', (code) => resolve({ code: code ?? 1, output }))
  })
}

function runSubmittedPython(cwd: string, fileName: string, onLine: (line: string) => void): Promise<{ code: number; output: string[] }> {
  const output: string[] = []
  return new Promise((resolve, reject) => {
    const child = spawn('python', ['-m', 'pytest', '-q', '-s', fileName], {
      cwd,
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
      windowsHide: true,
    })
    const consume = (chunk: Buffer) => String(chunk).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).forEach((line) => { output.push(line); onLine(line) })
    child.stdout.on('data', consume)
    child.stderr.on('data', consume)
    child.once('error', reject)
    child.once('close', (code) => resolve({ code: code ?? 1, output }))
  })
}

function isPythonScript(script: RunnableScript) {
  return script.fileName?.toLowerCase().endsWith('.py')
    || script.language?.toLowerCase().includes('python')
    || /\bfrom\s+playwright\.sync_api\s+import\b|\bimport\s+pytest\b/.test(script.code)
}

function forceHeadedSource(code: string) {
  return code
    .replace(/headless\s*=\s*True/g, 'headless=False')
    .replace(/headless\s*=\s*true/g, 'headless=false')
    .replace(/headless\s*:\s*true/g, 'headless: false')
}

/**
 * Runs Amazon.in guest flows in a real Chrome window and streams JPEG frames
 * into the execution store for the Live Chrome panel.
 */
export async function runPlaywrightExecution(
  executionId: string,
  scripts: RunnableScript[],
  _appOrigin: string,
  options: { headed?: boolean } = {},
) {
  const appOrigin = _appOrigin
  const headed = Boolean(options.headed)
  ensurePlaywrightStandards()

  updateExecution(executionId, { status: 'running' })
  appendLog(executionId, `Initializing ${headed ? 'headed' : 'headless'} Playwright execution for ${scripts.length} script(s)…`)
  appendLog(executionId, 'Executing the latest submitted Playwright source files.')

  const { dir, written } = writeSpecFiles(executionId, scripts, appOrigin)
  appendLog(executionId, `Wrote ${written.length} Amazon spec file(s) to ${dir}`)

  let passed = 0
  let failed = 0

  // Execute the exact source submitted by the UI. Do not substitute a flow by test-case ID.
  for (const item of written) {
    const testCaseId = item.testCaseId
    setScriptStatus(executionId, testCaseId, 'running')
    appendLog(executionId, `Running latest generated source for ${testCaseId}: ${item.relative}`)
    const started = Date.now()
    try {
      const result = item.python
        ? await runSubmittedPython(dir, path.basename(item.file), (line) => appendLog(executionId, line))
        : await runSubmittedSpec(dir, path.basename(item.file), headed, (line) => appendLog(executionId, line))
      const duration = Date.now() - started
      if (result.code === 0) {
        passed += 1
        setScriptStatus(executionId, testCaseId, 'passed', null, duration)
        appendLog(executionId, `pass → ${testCaseId} passed ✓ (${duration}ms)`)
      } else {
        failed += 1
        const error = result.output.slice(-8).join('\n') || `Playwright exited with code ${result.code}`
        setScriptStatus(executionId, testCaseId, 'failed', error, duration)
        appendLog(executionId, `fail → ${testCaseId} failed ❌`)
      }
    } catch (error) {
      failed += 1
      const message = error instanceof Error ? error.message : String(error)
      setScriptStatus(executionId, testCaseId, 'failed', message, Date.now() - started)
      appendLog(executionId, `fail → ${testCaseId}: ${message}`)
    }
  }

  updateExecution(executionId, {
    status: 'completed',
    artifact_root: dir,
    summary: { total: written.length, passed, failed, skipped: 0 },
  })
  appendLog(executionId, `Execution complete — ${passed} passed, ${failed} failed.`)
}
