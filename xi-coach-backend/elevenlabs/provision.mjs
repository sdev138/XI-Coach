import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

if (!process.env.ELEVENLABS_API_KEY) {
  throw new Error('Set ELEVENLABS_API_KEY in the repository .env first.')
}
if (process.env.ELEVENLABS_AGENT_ID) {
  console.log('ELEVENLABS_AGENT_ID is already set. The configured agent was kept.')
  process.exit(0)
}

const config = fileURLToPath(new URL('./emma.json', import.meta.url))
const project = mkdtempSync(join(tmpdir(), 'psyche-agent-'))

function runCli(...args) {
  const result = spawnSync('npx', ['--yes', '@elevenlabs/cli@1.16.1', 'agents', ...args], {
    cwd: project,
    encoding: 'utf8',
    timeout: 60_000,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
}

try {
  runCli('init')
  runCli('add', '--from-file', config)
  const { agents } = JSON.parse(readFileSync(join(project, 'agents.json'), 'utf8'))
  const id = agents?.[0]?.id
  if (typeof id !== 'string' || !/^agent_[a-zA-Z0-9]+$/.test(id)) {
    throw new Error('ElevenLabs CLI did not save an agent ID.')
  }

  const envFile = new URL('../../.env', import.meta.url)
  appendFileSync(envFile, `\nELEVENLABS_AGENT_ID=${id}\n`, { mode: 0o600 })
  console.log('Created the private Emma agent and wrote ELEVENLABS_AGENT_ID to the local .env.')
} finally {
  rmSync(project, { recursive: true, force: true })
}
