import { expect, test } from "@playwright/test"
import { checkActions } from "./actions"

const DEMO_EMAIL = process.env.SMOKE_EMAIL ?? "marcus.chen@assetorbit.demo"
const DEMO_PASSWORD = process.env.SMOKE_PASSWORD ?? "DemoUser123!"
const SHOT_DIR = process.env.SMOKE_SCREENSHOT_DIR ?? "qa-screenshots"

test.describe("AssetOrbit Non-Destructive Smoke Suite", () => {
  test("protected route redirects to /login and authenticates cleanly", async ({
    page,
  }) => {
    if (process.env.ACTION_DEMO === "1") test.setTimeout(150000)
    const consoleErrors: string[] = []
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text())
    })

    // 1. Protected route redirect
    await page.goto("/")
    await expect(page).toHaveURL(/\/login/)
    await page.screenshot({ path: `${SHOT_DIR}/smoke-login-dark.png` })

    // 2. Theme toggle on login
    await page.getByTestId("light-mode").click()
    await expect(page.locator("html")).toHaveClass(/light/)
    await page.getByTestId("dark-mode").click()
    await expect(page.locator("html")).toHaveClass(/dark/)

    // 3. Sign in with demo account
    await page.getByTestId("email-input").fill(DEMO_EMAIL)
    await page.getByTestId("password-input").fill(DEMO_PASSWORD)
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page).toHaveURL("http://localhost:8080/", { timeout: 15000 })

    // 4. Overview & Sidebar toggle persistence
    await expect(
      page.getByRole("heading", { name: "Operational overview" }),
    ).toBeVisible({ timeout: 15000 })
    await page.screenshot({ path: `${SHOT_DIR}/smoke-overview-dark.png` })

    await page
      .getByRole("button", { name: "Toggle navigation sidebar" })
      .click()
    await page.waitForTimeout(200)
    await page.reload()
    await expect(
      page.getByRole("heading", { name: "Operational overview" }),
    ).toBeVisible({ timeout: 15000 })

    // 5. Asset Registry & Digital Asset Passport
    await page.getByRole("link", { name: "Assets", exact: true }).click()
    await expect(
      page.getByRole("heading", { name: "Asset Registry" }),
    ).toBeVisible()
    await page.waitForTimeout(1000)
    await page.screenshot({ path: `${SHOT_DIR}/smoke-assets-dark.png` })

    // Click first asset -> Digital Asset Passport
    await page.getByText(/AST-/).first().click()
    await expect(page).toHaveURL(/\/assets\/[0-9a-f-]+/)
    await expect(
      page.getByRole("heading", { name: "Digital Asset Passport" }),
    ).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/smoke-passport-dark.png` })
    await page.getByRole("button", { name: "OrbitGraph" }).click()
    const graph = page.getByRole("dialog", { name: "OrbitGraph" })
    await expect(graph.getByLabel("Explore equipment")).toHaveValue(
      new URL(page.url()).pathname.split("/").pop()!,
    )
    await graph.getByRole("button", { name: /^Upstream/ }).click()
    await expect(graph.getByText("Supports this asset")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(graph).toBeHidden()

    // 6. Maintenance, Transfers, Compliance pages
    await page.goto("/maintenance")
    await expect(
      page.getByRole("heading", { name: "Maintenance & Inspections" }),
    ).toBeVisible()

    await page.goto("/transfers")
    await expect(
      page.getByRole("heading", { name: "Asset Transfers" }),
    ).toBeVisible()

    await page.goto("/compliance")
    await expect(
      page.getByRole("heading", { name: "Compliance & Document Vault" }),
    ).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/smoke-compliance-dark.png` })

    await page.goto("/readiness")
    await expect(
      page.getByRole("heading", {
        name: "Readiness Intelligence",
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Intelligent Action Centre" }),
    ).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/smoke-readiness-dark.png` })
    await page.getByRole("button", { name: "OrbitGraph" }).first().click()
    await graph.getByRole("button", { name: "List", exact: true }).click()
    await expect(graph.getByText("Potential downstream exposure")).toBeVisible()
    await graph.getByRole("button", { name: "OrbitSim" }).click()
    const sim = page.getByRole("dialog", { name: "OrbitSim" })
    await expect(
      sim.getByText("Simulation mode — no actual records are changed."),
    ).toBeVisible()
    await expect(sim.getByText("0 selected")).toBeVisible()
    if (await sim.getByText("Synthetic demo", { exact: true }).isVisible()) {
      const equipment = sim.getByRole("combobox")
      const code = await equipment.inputValue()
      const work = sim.getByRole("checkbox", { name: /SIM-001/ })
      const maintenance = sim.getByRole("checkbox", { name: /relay test/ })
      await expect(sim.getByText("Not ready", { exact: true })).toHaveCount(2)
      await work.check()
      await expect(sim.getByText("One blocker would remain.")).toBeVisible()
      await maintenance.check()
      await expect(sim.getByText("Ready", { exact: true })).toBeVisible()
      await work.uncheck()
      await expect(sim.getByText("One blocker would remain.")).toBeVisible()
      await sim.getByRole("button", { name: "Reset simulation" }).click()
      await expect(sim.getByText("Not ready", { exact: true })).toHaveCount(2)
      await work.check()
      await equipment.selectOption({ index: 0 })
      await expect(sim.getByText("0 selected")).toBeVisible()
      await equipment.selectOption(code)
      await expect(work).not.toBeChecked()
    }
    await page.keyboard.press("Escape")

    if (process.env.ACTION_DEMO === "1") await checkActions(page, SHOT_DIR)
    await page.goto("/costs")
    await expect(
      page.getByRole("heading", { name: "Lifecycle Cost Intelligence" }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Run Comparison" }).click()
    await expect(page.getByText(/Outcome:/)).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/smoke-costs-dark.png` })

    await page.goto("/reports")
    await expect(
      page.getByRole("heading", { name: "Reports & Exports" }),
    ).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/smoke-reports-dark.png` })

    await page.goto("/audit")
    await expect(
      page.getByRole("heading", { name: "Audit Centre" }),
    ).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/smoke-audit-dark.png` })

    // 7. Mobile viewport check
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/assets")
    await expect(
      page.getByRole("heading", { name: "Asset Registry" }),
    ).toBeVisible()

    expect(consoleErrors).toEqual([])
  })
})
