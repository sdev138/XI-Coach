import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 75_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://127.0.0.1:4177',
    trace: 'retain-on-failure',
    permissions: ['microphone'],
    launchOptions: {
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        ...(process.env.PSYCHE_MIC_FIXTURE
          ? [`--use-file-for-fake-audio-capture=${process.env.PSYCHE_MIC_FIXTURE}%noloop`] : []),
      ],
    },
  },
  webServer: {
    command: 'uv run --project ../xi-coach-backend uvicorn --app-dir ../xi-coach-backend psyche.api:app --host 127.0.0.1 --port 4177',
    url: 'http://127.0.0.1:4177/health',
    timeout: 30_000,
  },
})
