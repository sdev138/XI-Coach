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

  await page.getByRole('button', { name: 'End and debrief' }).click()
  await expect(page.getByRole('heading', { name: 'Session debrief' })).toBeVisible()
  await expect(page.getByLabel('Overall communication score')).toHaveText(/\d+%/, { timeout: 35_000 })
  await expect(page.getByRole('list', { name: 'Transcript' }).getByText(response)).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Review last session' }).click()
  await expect(page.getByRole('list', { name: 'Transcript' }).getByText(response)).toBeVisible()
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
