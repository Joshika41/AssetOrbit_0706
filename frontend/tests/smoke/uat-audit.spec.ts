import { randomUUID } from "node:crypto"
import { type APIRequestContext, expect, test } from "@playwright/test"

const api = "http://127.0.0.1:8003/api/v1"
test.skip(
  process.env.DISPOSABLE_UAT_AUDIT !== "1",
  "Requires the isolated demo runner on port 8003",
)

test("site and department removal must request confirmation", async ({
  page,
  request,
}) => {
  const owner = await account(request)
  const org = await request.post(`${api}/organizations/`, {
    headers: owner.headers,
    data: { name: "Confirmation audit", slug: `audit-${randomUUID()}` },
  })
  expect(org.status()).toBe(201)
  const { id } = await org.json()
  const root = `${api}/organizations/${id}`
  for (const collection of ["sites", "departments"]) {
    const created = await request.post(`${root}/${collection}`, {
      headers: owner.headers,
      data: { name: "Delete audit fixture", code: "DEL-AUDIT" },
    })
    expect(created.status()).toBe(201)
  }
  await page.goto("/login")
  await page.locator("input[type=email]").fill(owner.email)
  await page.locator("input[type=password]").fill(owner.password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL("http://localhost:8080/")
  await page.goto("/organizations")
  await page.getByRole("tab", { name: "Categories", exact: true }).click()
  await page.getByRole("button", { name: "Add category", exact: true }).click()
  const category = page.getByRole("dialog", { name: "Add asset category" })
  await category.getByLabel("Category name").fill("Audit category")
  await category.getByLabel("Category code").fill("AUDIT")
  await category.getByRole("button", { name: "Create category" }).click()
  await expect(page.getByText("Audit category", { exact: true })).toBeVisible()
  await page.goto("/assets")
  await page
    .getByRole("button", { name: "Register Asset", exact: true })
    .click()
  const form = page.getByRole("dialog", { name: "Register Asset" })
  await form.getByLabel("Asset code").fill("STILL-HERE")
  await form.getByLabel("Asset name").fill("Unsubmitted asset")
  await form.getByRole("button", { name: "Add category" }).click()
  await category.getByLabel("Category name").fill("From asset")
  await category.getByLabel("Category code").fill("audit")
  await category.getByRole("button", { name: "Create category" }).click()
  await expect(category.getByRole("alert")).toContainText("already exists")
  await category.getByLabel("Category code").fill("AUDIT-ASSET")
  await category.getByRole("button", { name: "Create category" }).click()
  await expect(form.getByLabel("Asset code")).toHaveValue("STILL-HERE")
  await expect(form.getByLabel("Asset name")).toHaveValue("Unsubmitted asset")
  await expect(
    form.getByRole("combobox").filter({ hasText: "From asset" }),
  ).toBeVisible()
  await page.goto("/organizations")
  for (const [tab, entity] of [
    ["Sites", "site"],
    ["Departments", "department"],
  ]) {
    await page.getByRole("tab", { name: tab, exact: true }).click()
    const button = page.getByRole("button", {
      name: `Delete ${entity} Delete audit fixture`,
    })
    await button.focus()
    await button.press("Enter")
    const dialog = page.getByRole("alertdialog")
    await expect(dialog).toContainText("Delete audit fixture")
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(button).toBeFocused()
    await button.press("Enter")
    const deleted = page.waitForResponse(
      (response) => response.request().method() === "DELETE",
    )
    await dialog.getByRole("button", { name: "Delete", exact: true }).click()
    expect((await deleted).status()).toBe(200)
    await expect(button).toHaveCount(0)
  }
})

async function account(request: APIRequestContext) {
  const email = `audit-${randomUUID()}@example.com`
  const password = randomUUID()
  const signup = await request.post(`${api}/users/signup`, {
    data: { email, password },
  })
  expect(signup.status()).toBe(200)
  const login = await request.post(`${api}/login/access-token`, {
    form: { username: email, password },
  })
  expect(login.status()).toBe(200)
  const { access_token } = await login.json()
  return {
    email,
    password,
    headers: { Authorization: `Bearer ${access_token}` },
  }
}

test("final acceptance opens the relevant workspace for each organization role", async ({
  browser,
  request,
}) => {
  test.setTimeout(90_000)
  const owner = await account(request)
  const org = await request.post(`${api}/organizations/`, {
    headers: owner.headers,
    data: { name: "Final acceptance plant", slug: `audit-${randomUUID()}` },
  })
  expect(org.status()).toBe(201)
  const { id } = await org.json()
  const root = `${api}/organizations/${id}`
  const create = async (path: string, data: Record<string, string>) => {
    const response = await request.post(root + path, {
      headers: owner.headers,
      data,
    })
    expect(response.status()).toBe(201)
    return response.json()
  }
  const department = await create("/departments", { name: "Lab", code: "LAB" })
  await create("/assets", {
    name: "Visible pump",
    asset_code: "P-01",
    department_id: department.id,
  })
  await create("/assets", { name: "Unassigned valve", asset_code: "V-02" })
  for (const role of [
    "admin",
    "asset_manager",
    "department_manager",
    "technician",
    "auditor",
  ]) {
    const user = role === "admin" ? owner : await account(request)
    if (role !== "admin") {
      await create("/members", {
        email: user.email,
        role,
        ...(role === "department_manager"
          ? { department_id: department.id }
          : {}),
      })
    }
    const page = await browser.newPage({
      baseURL: "http://localhost:8080",
      viewport:
        role === "technician"
          ? { width: 390, height: 844 }
          : { width: 1280, height: 900 },
    })
    try {
      await page.goto("/login")
      await page.locator("input[type=email]").fill(user.email)
      await page.locator("input[type=password]").fill(user.password)
      await page.getByRole("button", { name: "Sign in", exact: true }).click()
      await expect(page).toHaveURL("http://localhost:8080/")
      if (role === "admin") {
        await page.goto("/organizations")
        await expect(
          page.getByRole("tab", { name: "Members & Roles" }),
        ).toBeVisible()
      } else if (role === "technician") {
        await page.goto("/maintenance")
        await expect(page.getByText("No work orders yet")).toBeVisible()
      } else if (role === "auditor") {
        await page.goto("/reports")
        await expect(
          page.getByRole("heading", { name: "Reports & Exports" }),
        ).toBeVisible()
      } else {
        await page.goto("/assets")
        await expect(
          page.getByText("Visible pump", { exact: true }).first(),
        ).toBeVisible()
        const register = page.getByRole("button", {
          name: "Register Asset",
          exact: true,
        })
        if (role === "asset_manager") {
          await expect(register).toBeVisible()
          await expect(
            page.getByText("Unassigned valve", { exact: true }).first(),
          ).toBeVisible()
        } else {
          await expect(register).toHaveCount(0)
          await expect(
            page.getByText("Unassigned valve", { exact: true }),
          ).toHaveCount(0)
        }
      }
    } finally {
      await page.close()
    }
  }
})

test("new tenant Asset Manager permissions and Passport OrbitBrief session", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000)
  const owner = await account(request)
  const manager = await account(request)
  const created = await request.post(`${api}/organizations/`, {
    headers: owner.headers,
    data: { name: "Audit institute", slug: `audit-${randomUUID()}` },
  })
  expect(created.status()).toBe(201)
  const { id } = await created.json()
  const root = `${api}/organizations/${id}`
  const add = (email: string, headers: Record<string, string>) =>
    request.post(`${root}/members`, {
      headers,
      data: { email, role: "asset_manager" },
    })
  const membership = await add(manager.email, owner.headers)
  expect(membership.status()).toBe(201)
  const member = await membership.json()
  for (const method of ["PATCH", "DELETE"]) {
    const denied = await request.fetch(`${root}/members/${member.id}`, {
      method,
      headers: manager.headers,
      ...(method === "PATCH" ? { data: { role: "admin" } } : {}),
    })
    expect(denied.status()).toBe(403)
  }
  expect((await add(owner.email, manager.headers)).status()).toBe(403)
  for (const collection of ["sites", "departments"]) {
    const added = await request.post(`${root}/${collection}`, {
      headers: manager.headers,
      data: { name: "Audit setup", code: "AUDIT" },
    })
    expect(added.status()).toBe(201)
  }
  const category = await request.get(`${root}/asset-categories`, {
    headers: manager.headers,
  })
  expect((await category.json()).count).toBe(0)
  const addedCategory = await request.post(`${root}/asset-categories`, {
    headers: manager.headers,
    data: { name: "Servers", code: "SERVERS" },
  })
  expect(addedCategory.status()).toBe(201)
  const asset = await request.post(`${root}/assets`, {
    headers: manager.headers,
    data: {
      name: "Audit Server",
      asset_code: "AUDIT-SRV-001",
      purchase_cost: 8500,
    },
  })
  expect(asset.status()).toBe(201)
  const { id: assetId } = await asset.json()
  const passport = `${root}/assets/${assetId}`
  const localBrief = await request.post(`${passport}/orbit-brief`, {
    headers: manager.headers,
  })
  expect(localBrief.status()).toBe(200)
  expect((await localBrief.json()).mode).toBe("rule_based")
  for (const endpoint of ["events", "readiness", "costs"]) {
    const result = await request.get(`${passport}/${endpoint}`, {
      headers: manager.headers,
    })
    expect(result.status(), endpoint).toBe(200)
  }
  await page.goto("/login")
  await page.locator("input[type=email]").fill(manager.email)
  await page.locator("input[type=password]").fill(manager.password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL("http://localhost:8080/")
  await page.goto(`/assets/${assetId}`)
  await expect(
    page.getByRole("img", { name: /QR code for AUDIT-SRV-001/ }),
  ).toBeVisible()
  await page.getByRole("tab", { name: "Anatomy", exact: true }).click()
  await expect(
    page.getByText(/No generic layered illustration is assigned/),
  ).toBeVisible()
  await page.getByRole("tab", { name: "Readiness", exact: true }).click()
  await expect(page.getByText(/Insufficient Evidence/i).first()).toBeVisible()
  const response = page.waitForResponse(
    (r) => r.url() === `${passport}/orbit-brief`,
  )
  await page.getByRole("button", { name: "Ask OrbitBrief" }).click()
  const brief = await response
  expect(brief.status()).toBe(200)
  expect(
    (await brief.request().headerValue("authorization"))?.startsWith("Bearer "),
  ).toBe(true)
  expect(
    (
      await request.get(`${api}/users/me`, { headers: manager.headers })
    ).status(),
  ).toBe(200)
  await expect(
    page.getByText("Rule-based advisory", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText(/external AI is unavailable for this organization/i),
  ).toBeVisible()
  await page.goto(`/assets/${assetId}`)
  await page.getByRole("tab", { name: "Readiness", exact: true }).click()
  await page.route("**/orbit-brief", (route) => {
    // Keep the provider response independent of the application session.
    return route.fulfill({
      status: 403,
      json: { detail: "Advisory access refused" },
    })
  })
  await page.getByRole("button", { name: /Ask OrbitBrief|Regenerate/ }).click()
  await expect(page.getByText("Advisory access refused")).toBeVisible()
  await expect(page).toHaveURL(`http://localhost:8080/assets/${assetId}`)
  await page.evaluate(() =>
    localStorage.setItem("access_token", "invalid-audit-token"),
  )
  await page.reload()
  await expect(page).toHaveURL("http://localhost:8080/login")
})

test("operational records, private documents and retirement round trip", async ({
  request,
}) => {
  test.setTimeout(60_000)
  const owner = await account(request)
  const outsider = await account(request)
  const created = await request.post(`${api}/organizations/`, {
    headers: owner.headers,
    data: { name: "Audit operations", slug: `audit-${randomUUID()}` },
  })
  expect(created.status()).toBe(201)
  const { id } = await created.json()
  const root = `${api}/organizations/${id}`
  async function call(
    method: string,
    path: string,
    status: number,
    data?: unknown,
  ) {
    const response = await request.fetch(root + path, {
      method,
      headers: owner.headers,
      data,
    })
    expect(response.status(), `${method} ${path}`).toBe(status)
    return response
  }
  const site = await (
    await call("POST", "/sites", 201, { name: "Protected site", code: "SITE" })
  ).json()
  const department = await (
    await call("POST", "/departments", 201, {
      name: "Protected department",
      code: "DEPT",
      site_id: site.id,
    })
  ).json()
  const asset = await (
    await call("POST", "/assets", 201, {
      name: "Audit Pump",
      asset_code: "AUDIT-PUMP",
      site_id: site.id,
      department_id: department.id,
      status: "active",
      purchase_cost: 8500,
    })
  ).json()
  const path = `/assets/${asset.id}`
  await call("DELETE", `/sites/${site.id}`, 409)
  await call("DELETE", `/departments/${department.id}`, 409)
  const members = await (await call("GET", "/members", 200)).json()
  const admin = members.data.find(
    (member: { email: string }) => member.email === owner.email,
  )
  expect(admin.role).toBe("admin")
  await call("DELETE", `/members/${admin.id}`, 400)
  await call("PATCH", `/members/${admin.id}`, 400, { role: "auditor" })
  const scoped = await (
    await call("POST", "/members", 201, {
      email: outsider.email,
      role: "department_manager",
      department_id: department.id,
    })
  ).json()
  const outsideAsset = await (
    await call("POST", "/assets", 201, {
      name: "Other equipment",
      asset_code: "OTHER",
    })
  ).json()
  const brief = (assetId: string) =>
    request.post(`${root}/assets/${assetId}/orbit-brief`, {
      headers: outsider.headers,
    })
  expect((await brief(asset.id)).status()).toBe(200)
  expect((await brief(outsideAsset.id)).status()).toBe(403)
  await call("DELETE", `/members/${scoped.id}`, 200)
  expect((await brief(asset.id)).status()).toBe(404)
  expect(
    (
      await request.get(`${root}/asset-categories`, {
        headers: outsider.headers,
      })
    ).status(),
  ).toBe(404)
  await call("PATCH", path, 200, { name: "Audit Pump Updated" })
  const req = await (
    await call("POST", "/compliance/requirements", 201, {
      title: "Audit certificate",
      asset_id: asset.id,
    })
  ).json()
  const bytes = Buffer.from("%PDF-1.4\n% Disposable audit\n%%EOF\n")
  const uploaded = await request.post(`${root}${path}/documents`, {
    headers: owner.headers,
    multipart: {
      file: { name: "audit.pdf", mimeType: "application/pdf", buffer: bytes },
      title: "Audit certificate",
      requirement_id: req.id,
    },
  })
  expect(uploaded.status()).toBe(201)
  const document = await uploaded.json()
  const download = `/documents/${document.id}/download`
  expect(await (await call("GET", download, 200)).body()).toEqual(bytes)
  expect(
    (
      await request.get(root + download, { headers: outsider.headers })
    ).status(),
  ).toBe(404)
  const schedule = await (
    await call("POST", "/preventive-schedules", 201, {
      asset_id: asset.id,
      title: "Audit service",
      next_due_date: new Date().toISOString(),
    })
  ).json()
  await call("POST", `/preventive-schedules/${schedule.id}/complete`, 200, {
    notes: "Audit completion",
  })
  const inspection = await (
    await call("POST", "/inspections", 201, {
      asset_id: asset.id,
      title: "Audit inspection",
    })
  ).json()
  await call("POST", `/inspections/${inspection.id}/complete`, 200, {
    outcome: "pass",
  })
  const order = await (
    await call("POST", "/work-orders", 201, {
      asset_id: asset.id,
      title: "Audit work",
      description: "Inspect pump",
      priority: "high",
    })
  ).json()
  await call("PATCH", `/work-orders/${order.id}`, 200, {
    status: "in_progress",
  })
  await call("PATCH", `/work-orders/${order.id}`, 200, {
    status: "resolved",
    resolution_notes: "Audit resolution",
  })
  await call("PATCH", `/work-orders/${order.id}`, 200, { status: "verified" })
  await call("POST", `${path}/archive`, 200)
  expect((await (await call("GET", path, 200)).json()).status).toBe("retired")
  await call("GET", `${path}/events`, 200)
})
