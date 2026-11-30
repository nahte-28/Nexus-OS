import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { openApp, appTitles, isMobile, startWithEverything, trackErrors } from './helpers'

// KlasHub opens Remo's site in its own window; that is not part of NEXUS.
const SKIP = ['KlasHub']

for (const theme of ['focus', 'pulse'] as const) {
  test(`every app opens without errors and passes the accessibility check (${theme})`, async ({ page }) => {
    // This walks through every app (40+) with an axe scan each; on desktop it takes about two
    // minutes on CI, right at the default limit, so a slower runner failed it. Give it room.
    test.setTimeout(240_000)
    const errors = trackErrors(page)
    await startWithEverything(page)
    // Focus is light, Pulse dark: both need enough contrast. The theme stays until a profile changes it.
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme)
    const report: string[] = []
    const check = async (where: string) => {
      // Widgets in their sandbox are your own code; axe checks NEXUS itself.
      // axe brings its own playwright-core types; the page is the same at runtime.
      const r = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(['wcag2a', 'wcag2aa']).exclude('iframe').analyze()
      for (const v of r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')) report.push(`${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`)
    }
    await check('Dashboard')
    const titles = (await appTitles(page)).filter((t) => !SKIP.includes(t))
    expect(titles.length).toBeGreaterThan(20)
    for (const title of titles) {
      await openApp(page, title)
      const view = isMobile(page) ? page.locator('main') : page.getByRole('dialog', { name: title })
      await expect(view).toBeVisible()
      await page.waitForTimeout(300)
      await expect(view.getByText(`${title} liep vast.`)).toHaveCount(0)
      await check(title)
      if (isMobile(page)) await page.getByRole('button', { name: 'Terug', exact: true }).click()
      else await view.getByRole('button', { name: 'Sluiten' }).click()
    }
    // The Launcher (Ctrl+K): its tabs, results and a command form.
    await page.keyboard.press('Control+k')
    const launcher = page.getByRole('dialog', { name: 'Launcher' })
    await expect(launcher).toBeVisible()
    await check('Launcher')
    await launcher.getByRole('combobox', { name: 'Zoek overal' }).fill('herinnering')
    await check('Launcher zoeken')
    await launcher.getByRole('option', { name: /Herinnering zetten/ }).click()
    await expect(launcher.getByRole('form', { name: 'Herinnering zetten' })).toBeVisible()
    await check('Launcher opdracht')
    await launcher.getByRole('button', { name: 'Sluiten' }).click()
    // Vault: the tabs Bestanden gets with the module on.
    await openApp(page, 'Bestanden')
    const files = isMobile(page) ? page.locator('main') : page.getByRole('dialog', { name: 'Bestanden' })
    for (const tab of ['Verzamelingen', 'Prullenbak', 'Deellinks']) {
      await files.getByRole('tab', { name: tab }).click()
      await check(`Bestanden ${tab}`)
    }
    if (isMobile(page)) await page.getByRole('button', { name: 'Terug', exact: true }).click()
    else await files.getByRole('button', { name: 'Sluiten' }).click()
    // Marketplace: a kind tab and the permission dialog of a widget.
    await openApp(page, 'Marketplace')
    const market = isMobile(page) ? page.locator('main') : page.getByRole('dialog', { name: 'Marketplace' })
    await market.getByRole('tab', { name: 'Widgets' }).click()
    await market.getByRole('button', { name: 'Installeren' }).first().click()
    await expect(market.getByRole('button', { name: 'Toestaan en installeren' })).toBeVisible()
    await check('Marketplace toestemming')
    await market.getByRole('button', { name: 'Annuleren' }).click()
    if (isMobile(page)) await page.getByRole('button', { name: 'Terug', exact: true }).click()
    else await market.getByRole('button', { name: 'Sluiten' }).click()
    // Offline-centrum: every tab.
    await openApp(page, 'Offline-centrum')
    const offline = isMobile(page) ? page.locator('main') : page.getByRole('dialog', { name: 'Offline-centrum' })
    for (const tab of ['Wachtrij', 'Samengevoegd', 'Geschiedenis', 'Per app']) {
      await offline.getByRole('tab', { name: tab }).click()
      await check(`Offline-centrum ${tab}`)
    }
    if (isMobile(page)) await page.getByRole('button', { name: 'Terug', exact: true }).click()
    else await offline.getByRole('button', { name: 'Sluiten' }).click()
    // Integratie: Platform Health in the Developer Hub (Financiën is not in this profile; its Kalender has a unit test).
    for (const [app, tab] of [['Developer Hub', 'Platform Health']] as const) {
      await openApp(page, app)
      const view = isMobile(page) ? page.locator('main') : page.getByRole('dialog', { name: app })
      await view.getByRole('tab', { name: tab }).click()
      await check(`${app} ${tab}`)
      if (isMobile(page)) await page.getByRole('button', { name: 'Terug', exact: true }).click()
      else await view.getByRole('button', { name: 'Sluiten' }).click()
    }
    // Sentinel: every tab, not only the first.
    await openApp(page, 'Sentinel')
    const sentinel = isMobile(page) ? page.locator('main') : page.getByRole('dialog', { name: 'Sentinel' })
    for (const tab of ['Apparaten', 'Sessies', 'Toestemmingen', 'Activiteit']) {
      await sentinel.getByRole('tab', { name: tab }).click()
      await check(`Sentinel ${tab}`)
    }
    expect(errors).toEqual([])
    expect(report).toEqual([])
  })
}
