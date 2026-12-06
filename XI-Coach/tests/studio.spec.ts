import { expect, test, type Page } from '@playwright/test'

const dismissive = 'You are just being lazy. Stop complaining and get back to work.'
const reflective = 'It sounds exhausting to feel like you can’t switch off. What is it like when you try to rest?'

async function openEmma(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: /^Emma/ }).click()
  await page.getByRole('button', { name: 'Start session with Emma' }).click()
  await expect(page.getByRole('heading', { name: 'Emma', exact: true })).toBeVisible()
}

async function send(page: Page, text: string) {
  await page.getByPlaceholder('Respond to Emma…').fill(text)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
}

async function orbBrightness(page: Page) {
  return page.locator('.orb').evaluate((orb) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d')!
    context.fillStyle = getComputedStyle(orb).getPropertyValue('--orb')
    context.fillRect(0, 0, 1, 1)
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue
  })
}

test('keeps the main patient selection and hides Emma’s underlying concern', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Choose a patient' })).toBeVisible()
  for (const name of ['Emma', 'Alex', 'Daniel']) {
    await expect(page.getByRole('button', { name: new RegExp(`^${name}`) })).toBeVisible()
  }
  await expect(page.getByText(/self-worth tied to achievement/i)).toHaveCount(0)
})

test('darkens and brightens the glob from therapist turns without waiting for a patient reply', async ({ page }) => {
  await page.route('**/api/scenario', (route) => route.fulfill({
    json: { id: 'after-hours', briefing: 'Emma has been sleeping poorly.', voice_available: false },
  }))

  let releaseReply!: () => void
  const patientReplyPending = new Promise<void>((resolve) => { releaseReply = resolve })
  await page.route('**/api/patient/reply', async (route) => {
    await patientReplyPending
    await route.fulfill({ json: { text: 'I’m tired, but it’s hard to stop working.' } })
  })
  await page.route('**/api/analyze', (route) => {
    const request = route.request().postDataJSON()
    const latest = request.transcript.findLast(({ role }: { role: string }) => role === 'therapist')
    const open = latest.text === reflective
    return route.fulfill({
      json: {
        patient_state: { openness: open ? 1 : 0, rapport: 0.3, mood: open ? 'engaged' : 'guarded', notes: '' },
        patient_instruction: 'Stay in character.',
        learning_opportunity: null,
        hint: open ? null : {
          level1_nudge: 'Slow down and reflect.',
          level2_reasoning: 'Acknowledge the situation before offering advice.',
          level3_example: 'It sounds like you feel stuck.',
        },
        evidence: [],
      },
    })
  })

  await openEmma(page)
  try {
    await send(page, dismissive)
    await expect(page.getByText('Guarded', { exact: true }).first()).toBeVisible({ timeout: 5000 })
    await expect.poll(() => orbBrightness(page)).toBeLessThan(100)
    await expect(page.getByText('I’m tired, but it’s hard to stop working.')).toHaveCount(0)
  } finally {
    releaseReply()
  }
  await expect(page.getByText('I’m tired, but it’s hard to stop working.').first()).toBeVisible()
  await send(page, reflective)
  await expect(page.getByText('Engaged', { exact: true }).first()).toBeVisible()
  await expect.poll(() => orbBrightness(page)).toBeGreaterThan(175)
  await expect(page.getByText('Slow down and reflect.')).toHaveCount(0)
})

test('runs a real Emma text session with a transcript-backed result', async ({ page }) => {
  test.skip(process.env.PSYCHE_LIVE_E2E !== '1', 'Requires the configured ElevenLabs and OpenRouter keys.')

  await openEmma(page)
  await page.getByRole('button', { name: 'Switch to text' }).click()
  await expect(page.getByText(/Here’s your case briefing/).last()).toBeVisible({ timeout: 30_000 })

  const guardedScore = page.waitForResponse((response) => response.url().endsWith('/api/analyze') && response.ok())
  await send(page, dismissive)
  expect((await (await guardedScore).json()).patient_state.openness).toBeLessThan(0.34)
  await expect.poll(() => orbBrightness(page)).toBeLessThan(100)

  const score = page.waitForResponse((response) => response.url().endsWith('/api/analyze') && response.ok())
  await send(page, reflective)
  expect((await (await score).json()).patient_state.openness).toBeGreaterThan(0.5)
  await expect.poll(() => orbBrightness(page)).toBeGreaterThan(140)

  await page.getByRole('button', { name: 'End session' }).click()
  await expect(page.getByRole('heading', { name: 'Skill breakdown' })).toBeVisible({ timeout: 30_000 })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Skill breakdown' })).toBeVisible()
  await page.getByText('Session transcript', { exact: true }).click()
  await expect(page.getByText(reflective, { exact: false }).first()).toBeVisible()
})

test('connects Emma by WebRTC and scores a spoken turn', async ({ page }) => {
  test.skip(process.env.PSYCHE_LIVE_E2E !== '1', 'Requires the configured ElevenLabs and OpenRouter keys.')

  await openEmma(page)
  await expect(page.getByText('Voice connected', { exact: true })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(/Here’s your case briefing/)).toBeVisible()
  if (process.env.PSYCHE_MIC_FIXTURE) {
    const signal = await page.waitForResponse((response) => response.url().endsWith('/api/analyze') && response.ok(), { timeout: 45_000 })
    const { patient_state: mood } = await signal.json()
    expect(mood.openness).toBeGreaterThanOrEqual(0)
    expect(mood.openness).toBeLessThanOrEqual(1)
  }
  await page.getByRole('button', { name: 'Mute', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Unmute' })).toBeVisible()
  await page.getByRole('button', { name: 'End session' }).click()
  await expect(page).toHaveURL(/\/results\//)
})
