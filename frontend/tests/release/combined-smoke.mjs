import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { setTimeout } from "node:timers/promises"
import { chromium, expect } from "@playwright/test"

const origin = new URL(process.env.RELEASE_TEST_ORIGIN ?? "")
assert.equal(origin.hostname, "127.0.0.1")
assert.equal(origin.protocol, "http:")
assert(origin.port && !["8081", "8004"].includes(origin.port))
assert.equal(origin.href, `${origin.origin}/`)
const base = origin.origin
const publicOrigin = "https://assetorbit-release.example"
const bootstrap = process.env.FIRST_SUPERUSER
const password = process.env.FIRST_SUPERUSER_PASSWORD
assert(bootstrap && password)
const prefix = `${base}/api/v1`

let health
for (let attempt = 0; attempt < 120; attempt++) {
  health = await fetch(`${prefix}/utils/health-check/`).catch(() => undefined)
  if (health?.ok) break
  await setTimeout(500)
}
assert.equal(health?.status, 200)
assert.equal(await health.json(), true)
const specification = await fetch(`${prefix}/openapi.json`)
assert.equal((await specification.json()).info.title, "AssetOrbit tests")

for (const path of ["/", "/login", "/assets", "/readiness"]) {
  const response = await fetch(base + path, {
    headers: { Accept: "text/html" },
  })
  assert.equal(response.status, 200)
  assert.match(response.headers.get("content-type"), /text\/html/)
  assert.match(await response.text(), /id="root"/)
}
const missing = await fetch(`${prefix}/unknown-release-route`, {
  headers: { Accept: "application/json" },
})
assert.equal(missing.status, 404)
assert.match(missing.headers.get("content-type"), /application\/json/)
assert.equal((await fetch(`${prefix}/users/me`)).status, 401)

async function post(path, body, token) {
  return fetch(prefix + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
}
assert.equal(
  (
    await post("/users/signup", {
      email: "closed@example.com",
      password: "sample-password",
    })
  ).status,
  403,
)
assert.equal(
  (await post("/password-recovery/closed@example.com", {})).status,
  503,
)
assert.equal(
  (
    await post("/private/users/", {
      email: "closed@example.com",
      password: "sample-password",
      full_name: "Test",
    })
  ).status,
  404,
)
for (const [requestOrigin, allowed] of [
  [publicOrigin, true],
  ["https://other.example", false],
]) {
  const preflight = await fetch(`${prefix}/users/me`, {
    method: "OPTIONS",
    headers: {
      Origin: requestOrigin,
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "authorization",
    },
  })
  assert.equal(
    preflight.headers.get("access-control-allow-origin"),
    allowed ? requestOrigin : null,
  )
}
const login = await fetch(`${prefix}/login/access-token`, {
  method: "POST",
  body: new URLSearchParams({ username: bootstrap, password }),
})
assert.equal(login.status, 200)
const { access_token: token } = await login.json()
const createOrg = await post(
  "/organizations/",
  { name: "Release checks", slug: "release-checks" },
  token,
)
assert.equal(createOrg.status, 201)
const { id: org } = await createOrg.json()
const createAsset = await post(
  `/organizations/${org}/assets`,
  {
    name: "Release check pump",
    asset_code: "RC-PUMP",
    status: "active",
  },
  token,
)
assert.equal(createAsset.status, 201)
const { id: asset } = await createAsset.json()
const photo = new FormData()
photo.append(
  "file",
  new Blob([Buffer.from("89504e470d0a1a0a", "hex")], { type: "image/png" }),
  "fixture.png",
)
const upload = await fetch(
  `${prefix}/organizations/${org}/assets/${asset}/photo`,
  {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: photo,
  },
)
assert.equal(upload.status, 503)
assert.match((await upload.json()).detail, /private supabase storage/i)
const brief = await post(
  `/organizations/${org}/assets/${asset}/orbit-brief`,
  {},
  token,
)
assert.equal(brief.status, 200)
assert.equal((await brief.json()).mode, "rule_based")

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const apiOrigins = new Set()
  page.on("request", (request) => {
    const url = new URL(request.url())
    if (url.pathname.startsWith("/api/")) apiOrigins.add(url.origin)
  })
  await page.goto(`${base}/assets/${asset}`)
  await expect(page).toHaveURL(/\/login\?redirect=/)
  await page.locator("input[type=email]").fill(bootstrap)
  await page.locator("input[type=password]").fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL(`${base}/assets/${asset}`)
  const image = page.getByRole("img", { name: /QR code for RC-PUMP/ })
  await expect(image).toBeVisible()
  await page.addScriptTag({
    path: createRequire(import.meta.url).resolve("jsqr"),
  })
  const value = await image.evaluate((img) => {
    const canvas = document.createElement("canvas")
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const ctx = canvas.getContext("2d")
    ctx.drawImage(img, 0, 0)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    return window.jsQR(pixels.data, pixels.width, pixels.height)?.data
  })
  assert.equal(value, `${publicOrigin}/assets/${asset}`)
  await page.reload()
  await expect(image).toBeVisible()
  assert.deepEqual([...apiOrigins], [base])
} finally {
  await browser.close()
}

console.log(
  "Combined production checks passed: DB health, API isolation, CORS, closed registration, private storage fail-closed, Passport deep link and decoded HTTPS QR.",
)
