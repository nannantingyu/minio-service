import { test, expect } from '@playwright/test'

test.describe('File Operations', () => {
  test.beforeEach(async ({ page }) => {
    // Login
    await page.goto('/')
    await page.getByLabel('用户名').fill('admin')
    await page.getByLabel('密码').fill('changeme123')
    await page.getByRole('button', { name: '登录' }).click()
  })

  test('should show empty state', async ({ page }) => {
    await expect(page.getByText('此文件夹为空')).toBeVisible()
  })

  test('should upload a file', async ({ page }) => {
    // Click upload button
    await page.getByRole('button', { name: '上传' }).click()
    await expect(page.getByText('上传文件')).toBeVisible()
  })
})
