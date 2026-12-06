import { expect, test } from '@playwright/test'

test('loads a randomized Emma briefing without revealing private concerns', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Draw a practice case' }).click()
  await expect(page.getByText(/You’re meeting Emma, 24/)).toBeVisible()
  const firstCase = await page.getByRole('heading', { level: 2 }).textContent()
  await expect(page.getByText(/self-worth tied to achievement/i)).toHaveCount(0)
  await page.getByRole('button', { name: 'Draw another case' }).click()
  await expect(page.getByRole('heading', { level: 2 })).not.toHaveText(firstCase!)
})

test('runs a real text session and saves the transcript-backed debrief', async ({ page }) => {
  test.skip(process.env.PSYCHE_LIVE_E2E !== '1', 'Requires the configured ElevenLabs and OpenRouter keys.')

  await page.goto('/')
  await page.getByRole('button', { name: 'Draw a practice case' }).click()
  await page.getByRole('button', { name: 'Start text practice' }).click()
  await expect(page.getByText(/Here’s your case briefing/)).toBeVisible({ timeout: 30_000 })
  const restingColor = await page.locator('.orb').evaluate((orb) => getComputedStyle(orb).backgroundColor)

  const response = 'It sounds exhausting to feel like you’re always on the clock. What happens when you try to stop?'
  await page.getByRole('textbox', { name: 'Your response' }).fill(response)
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByLabel('Connection score')).toHaveText(/^(0|1)\.\d{2}$/, { timeout: 35_000 })
  await expect(page.locator('.orb')).not.toHaveCSS('background-color', restingColor)
  await page.getByRole('button', { name: 'Reveal more' }).click()
  await expect(page.getByRole('button', { name: 'Show an example' })).toBeVisible()
  await page.getByRole('button', { name: 'Show an example' }).click()
  await expect(page.getByText('Example response')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Transcript' }).getByText('Emma', { exact: true })).toHaveCount(2)

  await page.route('**/api/analyze', (route) => route.fulfill({
    status: 502,
    json: { detail: 'Coaching is temporarily unavailable.' },
  }), { times: 1 })
  await page.getByRole('textbox', { name: 'Your response' }).fill('What would make one evening feel more like your own?')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Coaching is temporarily unavailable.')).toBeVisible()
  await expect(page.getByLabel('Connection score')).toHaveText('—', { timeout: 3000 })
  await expect(page.getByText('Example response')).toHaveCount(0)
  await expect(page.locator('.orb')).toHaveCSS('background-color', restingColor)

  await page.getByRole('button', { name: 'End and debrief' }).click()
  await expect(page.getByRole('heading', { name: 'Session debrief' })).toBeVisible()
  await expect(page.getByLabel('Overall communication score')).toHaveText(/\d+%/, { timeout: 35_000 })
  await expect(page.getByRole('list', { name: 'Transcript' }).getByText(response)).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Review last session' }).click()
  await expect(page.getByRole('list', { name: 'Transcript' }).getByText(response)).toBeVisible()
})

test('a delayed debrief cannot replace a newer session saved in another tab', async ({ page, context }) => {
  const key = 'psyche:last-session:v1'
  const earlier = {
    scenario_id: 'after-hours',
    title: 'Work follows me home',
    duration: 12,
    evaluation: null,
    turns: [{ id: 1, role: 'therapist', text: 'What’s hardest when your workday is over?' }],
  }
  const later = {
    ...earlier,
    scenario_id: 'sunday-night',
    title: 'Sundays don’t feel like days off',
    turns: [{ id: 1, role: 'therapist', text: 'How does Sunday usually start for you?' }],
  }
  const grade = {
    overall_score: 0.7,
    skills: { curiosity: 0.7 },
    strength: null,
    opportunity: null,
    practice: null,
  }
  let releaseDebrief!: () => void
  const waiting = new Promise<void>((resolve) => { releaseDebrief = resolve })
  await page.route('**/api/evaluate', async (route) => {
    await waiting
    await route.fulfill({ json: grade })
  })
  await page.goto('/')
  await page.evaluate(([key, record]) => localStorage.setItem(key, JSON.stringify(record)), [key, earlier] as const)
  await page.reload()
  const evaluationRequested = page.waitForRequest('**/api/evaluate')
  await page.getByRole('button', { name: 'Review last session' }).click()
  await evaluationRequested

  const otherTab = await context.newPage()
  await otherTab.route('**/api/evaluate', (route) => route.fulfill({ json: grade }))
  await otherTab.goto('/')
  await otherTab.evaluate(([key, record]) => localStorage.setItem(key, JSON.stringify(record)), [key, later] as const)
  releaseDebrief()
  await expect(page.getByLabel('Overall communication score')).toHaveText('70%')
  await otherTab.reload()
  await otherTab.getByRole('button', { name: 'Review last session' }).click()
  await expect(otherTab.getByText(later.turns[0].text, { exact: true })).toBeVisible({ timeout: 3000 })
})

test('connects a real voice room and operates the microphone controls', async ({ page }) => {
  test.skip(process.env.PSYCHE_LIVE_E2E !== '1', 'Requires a provisioned ElevenLabs agent.')

  await page.goto('/')
  await page.getByRole('button', { name: 'Draw a practice case' }).click()
  await page.getByRole('button', { name: 'Start voice practice' }).click()
  await expect(page.getByText(/Here’s your case briefing/)).toBeVisible({ timeout: 35_000 })

  if (process.env.PSYCHE_MIC_FIXTURE) {
    await expect(page.getByRole('list', { name: 'Transcript' }).getByText('You', { exact: true }).first())
      .toBeVisible({ timeout: 40_000 })
    await expect(page.getByLabel('Connection score')).toHaveText(/^(0|1)\.\d{2}$/)
  }
  await page.getByRole('button', { name: 'Mute microphone' }).click()
  await expect(page.getByRole('button', { name: 'Unmute microphone' })).toBeVisible()
  await page.getByRole('button', { name: 'End and debrief' }).click()
  await expect(page.getByRole('heading', { name: 'Session debrief' })).toBeVisible()
})
