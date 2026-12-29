import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"

const api = "http://127.0.0.1:8003/api/v1"

test("QR scan, print label and A → B → A workspace switching", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.DISPOSABLE_UAT_AUDIT !== "1",
    "Requires disposable demo API",
  )
  test.setTimeout(60_000)
  const email = `qr-audit-${randomUUID()}@example.com`
  const password = randomUUID()
  expect(
    (
      await request.post(`${api}/users/signup`, { data: { email, password } })
    ).status(),
  ).toBe(200)
  const login = await request.post(`${api}/login/access-token`, {
    form: { username: email, password },
  })
  expect(login.status()).toBe(200)
  const headers = {
    Authorization: `Bearer ${(await login.json()).access_token}`,
  }
  const workplaces = await Promise.all(
    ["QR Plant A", "QR Plant B"].map(async (name, index) => {
      const org = await request.post(`${api}/organizations/`, {
        headers,
        data: { name, slug: `qr-${randomUUID()}` },
      })
      expect(org.status()).toBe(201)
      const root = `${api}/organizations/${(await org.json()).id}`
      const asset = await request.post(`${root}/assets`, {
        headers,
        data: {
          asset_code: `QR-UNIT-${index + 1}`,
          name: `${name} pump`,
          status: "active",
        },
      })
      expect(asset.status()).toBe(201)
      return {
        name,
        id: (await asset.json()).id,
        assetCode: `QR-UNIT-${index + 1}`,
      }
    }),
  )
  const [a, b] = workplaces

  await page.goto("/login")
  await page.locator("input[type=email]").fill(email)
  await page.locator("input[type=password]").fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL("http://localhost:8080/")
  await page.goto("/assets")
  async function select(name: string) {
    await page
      .getByRole("button", { name: /QR Plant [AB]/ })
      .first()
      .click()
    await page.getByRole("menuitem", { name: new RegExp(name) }).click()
  }
  await select(a.name)
  await expect(
    page.getByText(a.assetCode, { exact: true }).first(),
  ).toBeVisible()
  await expect(page.getByText(b.assetCode, { exact: true })).toHaveCount(0)
  const passport = `http://localhost:8080/assets/${a.id}`
  await page.goto(passport)
  const image = page.getByRole("img", {
    name: `QR code for ${a.assetCode} Digital Asset Passport`,
  })
  await expect(image).toBeVisible()
  const source = await image.getAttribute("src")
  expect(source).toMatch(/^data:image\/png;base64,/)
  const buffer = Buffer.from(source?.split(",")[1] ?? "", "base64")

  await page.emulateMedia({ media: "print" })
  await expect(image).toBeVisible()
  await expect(page.getByRole("button", { name: "Print label" })).toBeHidden()
  await expect(page.getByText(a.assetCode, { exact: true })).toBeVisible()
  await expect(page.getByRole("tab", { name: "Readiness" })).toBeHidden()
  const label = await page.pdf({ format: "A4" })
  expect(label.subarray(0, 4).toString()).toBe("%PDF")
  expect(
    [...label.toString("latin1").matchAll(/\/Type\s*\/Page\b/g)].length,
  ).toBe(1)
  await page.emulateMedia({ media: "screen" })
  await page.goto("/assets")
  await select(b.name)
  await expect(
    page.getByText(b.assetCode, { exact: true }).first(),
  ).toBeVisible()
  await expect(page.getByText(a.assetCode, { exact: true })).toHaveCount(0)
  async function scanner() {
    await page.getByRole("button", { name: "Scan asset QR code" }).click()
    return page.getByRole("dialog")
  }
  let dialog = await scanner()
  await dialog.getByRole("tab", { name: "Code", exact: true }).click()
  await dialog.getByLabel("Asset code or passport link").fill(a.assetCode)
  await dialog
    .getByRole("button", { name: "Open Digital Asset Passport" })
    .click()
  await expect(
    dialog.getByText(/not found|no accessible asset/i).first(),
  ).toBeVisible()
  await page.keyboard.press("Escape")

  await select(a.name)
  await expect(
    page.getByText(a.assetCode, { exact: true }).first(),
  ).toBeVisible()
  await expect(page.getByText(b.assetCode, { exact: true })).toHaveCount(0)
  dialog = await scanner()
  await dialog.getByRole("tab", { name: "Upload", exact: true }).click()
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "generated-label.png",
    mimeType: "image/png",
    buffer,
  })
  await expect(page).toHaveURL(passport)
  await page.goto("/assets")
  dialog = await scanner()
  await dialog.getByRole("tab", { name: "Code", exact: true }).click()
  await dialog.getByLabel("Asset code or passport link").fill(a.assetCode)
  await dialog
    .getByRole("button", { name: "Open Digital Asset Passport" })
    .click()
  await expect(page).toHaveURL(passport)
})
