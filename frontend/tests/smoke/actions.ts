import { expect, type Page } from "@playwright/test"

export async function checkActions(page: Page, dir: string) {
  const queue = page.getByRole("region", { name: "Intelligent Action Centre" })
  const focus = page.getByRole("region", { name: "Focus today" })
  const row = queue.getByRole("listitem").filter({ hasText: "SIM-001" })
  const search = queue.getByLabel("Search action queue")
  const requests: string[] = []
  page.on("request", (r) => {
    if (/\/(simulate|orbit-brief)$/.test(r.url())) requests.push(r.url())
  })
  async function shot(name: string) {
    await page.evaluate(() => document.fonts.ready.then(() => true))
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: `${dir}/${name}.png`,
      animations: "disabled",
    })
  }
  async function checkSource(kind: string, text: string) {
    await expect(page).toHaveURL(new RegExp(`#${kind}-`))
    const target = page.locator(new URL(page.url()).hash)
    await expect(target).toContainText(text)
    await expect(target).toBeInViewport()
    await expect(target).toHaveAttribute("data-evidence", "selected")
  }
  async function top() {
    await page.goto("/readiness")
    await expect(focus.getByRole("listitem")).toHaveCount(3)
    await expect(row).toBeVisible()
  }
  await page.setViewportSize({ width: 1440, height: 940 })
  await top()
  await shot("focus-dark")
  await focus.getByRole("link", { name: /Full queue/ }).click()
  await queue.getByRole("button", { name: /Show all/ }).click()
  await queue.screenshot({
    path: `${dir}/full-queue.png`,
    animations: "disabled",
  })
  await row.getByRole("button", { name: "Why this priority?" }).press("Enter")
  await expect(row.getByText(/2 direct .*2 indirect .*4 unique/)).toBeVisible()
  await queue.evaluate((el) => el.scrollIntoView({ block: "start" }))
  await shot("explanation")
  expect(requests).toHaveLength(0)
  await row.getByRole("button", { name: "Explore dependencies" }).click()
  await expect(page.getByRole("dialog")).toContainText("AST-ELC-001")
  await page.keyboard.press("Escape")
  await row.getByRole("button", { name: "Simulate impact" }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("checkbox", { name: /SIM-001/ })).toBeChecked()
  await expect(dialog.getByText("One blocker would remain.")).toBeVisible()
  await shot("context-simulation")
  await dialog.getByRole("checkbox", { name: /relay test/ }).check()
  await expect(dialog.getByText("Ready", { exact: true })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(row.getByText(/2 direct/)).toBeVisible()
  await row.getByRole("link", { name: "View evidence" }).click()
  await checkSource("work_order", "SIM-001")
  await page.setViewportSize({ width: 1280, height: 900 })
  await top()
  await page.getByTestId("light-mode").first().click()
  await expect(page.locator("html")).toHaveClass(/light/)
  await shot("focus-light")
  await search.fill("Synthetic E")
  await expect(queue.getByRole("listitem")).toHaveCount(2)
  await queue
    .getByRole("button", { name: "Why this priority?" })
    .first()
    .click()
  await expect(
    queue.getByRole("button", { name: "Simulate impact" }),
  ).toHaveCount(0)
  await queue.getByRole("link", { name: "View evidence" }).click()
  await checkSource("compliance_requirement", "Synthetic E")
  await top()
  await queue.getByLabel("All priorities").selectOption("low")
  await expect(queue.getByText(/Synthetic C/)).toBeVisible()
  await queue.getByLabel("Overdue").check()
  await expect(queue.getByText("No actions match these filters.")).toBeVisible()
  await queue.getByRole("button", { name: /Reset filters/ }).click()
  await search.fill("Synthetic B")
  await queue.getByRole("button", { name: "Why this priority?" }).click()
  await expect(queue.getByText(/Independence is unconfirmed/)).toBeVisible()
  await queue.getByRole("link", { name: "View evidence" }).click()
  await checkSource("preventive_schedule", "Synthetic B")
  await top()
  await page.getByTestId("dark-mode").first().click()
  await page.setViewportSize({ width: 390, height: 844 })
  await shot("mobile-focus")
  await row.getByRole("button", { name: "Why this priority?" }).click()
  await row.evaluate((el) => el.scrollIntoView({ block: "start" }))
  await shot("mobile-evidence")
  expect(requests.filter((url) => url.endsWith("orbit-brief"))).toEqual([])
  await page.setViewportSize({ width: 1280, height: 900 })
  let release = () => {}
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/organizations/*/actions", async (route) => {
    await wait
    await route.fulfill({
      json: {
        items: [],
        blocker_count: 0,
        warning_count: 0,
        policy_version: "readiness-policy-v2",
        evaluated_at: new Date().toISOString(),
      },
    })
  })
  await page.goto("/readiness")
  await expect(focus.getByText(/Loading recommendations/)).toBeVisible()
  release()
  await expect(focus.getByText(/No blockers or warnings/)).toBeVisible()
  await expect(queue.getByText(/No recorded findings/)).toBeVisible()
  await page.unroute("**/organizations/*/actions")
}
