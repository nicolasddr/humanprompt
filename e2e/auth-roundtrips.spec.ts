import { test, expect } from '@playwright/test'
import { countGetUserTotal } from './helpers/auth-log'

test('navegação autenticada não faz round-trip ao Auth (getUser)', async ({ page }) => {
  await page.goto('/dashboard')
  await expect(page, 'sessão precisa estar válida — senão o teste passaria à toa').toHaveURL(
    /\/dashboard$/
  )

  const before = countGetUserTotal()

  const routes = ['/profile', '/projects/new', '/dashboard', '/profile']
  for (const route of routes) {
    await page.goto(route)
    await expect(page).not.toHaveURL(/\/login/)
  }

  const roundTrips = countGetUserTotal() - before
  expect(
    roundTrips,
    `esperado 0 GET /user no Auth com token válido (getClaims), mas ${routes.length} navegações ` +
      `geraram ${roundTrips} — possível regressão para getUser() no proxy.ts.`
  ).toBe(0)
})
