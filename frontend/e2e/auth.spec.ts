import { test, expect } from '@playwright/test'

test.describe('Authentication', () => {
  test('should show login page', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/MinIO/)
    await expect(page.getByLabel('用户名')).toBeVisible()
    await expect(page.getByLabel('密码')).toBeVisible()
  })

  test('should login with valid credentials', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('用户名').fill('admin')
    await page.getByLabel('密码').fill('changeme123')
    await page.getByRole('button', { name: '登录' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.getByText('欢迎')).toBeVisible()
  })
})
