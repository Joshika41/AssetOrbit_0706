// Original procedural meshes. All coordinates are illustrative, not OEM CAD.
export type Vec = [number, number, number]
export type Part = {
  id: string
  title: string
  detail: string
  offset: Vec
  vertices: Float32Array
}
export type Scene = {
  title: string
  parts: Part[]
  distance: number
  yaw: number
  pitch: number
}
type Mesh = number[]
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a) || 1
  return a.map((x) => x / l) as Vec
}
const color = (hex: string): Vec =>
  [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Vec
function triangle(
  m: Mesh,
  a: Vec,
  b: Vec,
  c: Vec,
  hue: string,
  normals?: [Vec, Vec, Vec],
) {
  const n = unit(cross(sub(b, a), sub(c, a))),
    rgb = color(hue)
  for (const [i, p] of [a, b, c].entries())
    m.push(...p, ...(normals?.[i] ?? n), ...rgb)
}
function quad(m: Mesh, a: Vec, b: Vec, c: Vec, d: Vec, hue: string) {
  triangle(m, a, b, c, hue)
  triangle(m, a, c, d, hue)
}
function box(m: Mesh, p: Vec, size: Vec, hue: string) {
  const [x, y, z] = size.map((n) => n / 2),
    v: Vec[] = [
      [-x, -y, -z],
      [x, -y, -z],
      [x, y, -z],
      [-x, y, -z],
      [-x, -y, z],
      [x, -y, z],
      [x, y, z],
      [-x, y, z],
    ].map((a) => add(a as Vec, p))
  for (const f of [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 4, 7, 3],
    [1, 2, 6, 5],
    [0, 1, 5, 4],
    [3, 7, 6, 2],
  ])
    quad(m, v[f[0]], v[f[1]], v[f[2]], v[f[3]], hue)
}
function cylinder(
  m: Mesh,
  p: Vec,
  r: number,
  h: number,
  hue: string,
  axis: "x" | "y" | "z" = "y",
  segments = 28,
) {
  const transform = (v: Vec): Vec =>
    axis === "x" ? [v[1], -v[0], v[2]] : axis === "z" ? [v[0], -v[2], v[1]] : v
  const point = (a: number, y: number) =>
    add(p, transform([r * Math.cos(a), y, r * Math.sin(a)]))
  for (let i = 0; i < segments; i++) {
    const a = (i * 2 * Math.PI) / segments,
      b = ((i + 1) * 2 * Math.PI) / segments
    const v = point(a, -h / 2),
      w = point(b, -h / 2),
      q = point(b, h / 2),
      s = point(a, h / 2)
    const n = transform([Math.cos(a), 0, Math.sin(a)]),
      nn = transform([Math.cos(b), 0, Math.sin(b)])
    triangle(m, v, s, q, hue, [n, n, nn])
    triangle(m, v, q, w, hue, [n, nn, nn])
    triangle(m, add(p, transform([0, h / 2, 0])), q, s, hue)
    triangle(m, add(p, transform([0, -h / 2, 0])), v, w, hue)
  }
}
function sphere(m: Mesh, p: Vec, r: number, hue: string) {
  const normal = (a: number, b: number): Vec => [
    Math.sin(b) * Math.cos(a),
    Math.cos(b),
    Math.sin(b) * Math.sin(a),
  ]
  const pos = (n: Vec) => add(p, n.map((v) => v * r) as Vec)
  for (let i = 0; i < 32; i++)
    for (let j = 0; j < 16; j++) {
      const a = (i * Math.PI) / 16,
        b = ((i + 1) * Math.PI) / 16,
        c = (j * Math.PI) / 16,
        d = ((j + 1) * Math.PI) / 16
      const n = normal(a, c),
        nn = normal(b, c),
        k = normal(b, d),
        l = normal(a, d)
      triangle(m, pos(n), pos(nn), pos(k), hue, [n, nn, k])
      triangle(m, pos(n), pos(k), pos(l), hue, [n, k, l])
    }
}
function torusArc(
  m: Mesh,
  R: number,
  r: number,
  start: number,
  end: number,
  hue: string,
  tilt: number,
) {
  const rot = ([x, y, z]: Vec): Vec => [
    x,
    y * Math.cos(tilt) - z * Math.sin(tilt),
    y * Math.sin(tilt) + z * Math.cos(tilt),
  ]
  const v = (a: number, b: number): Vec =>
    rot([
      (R + r * Math.cos(b)) * Math.cos(a),
      r * Math.sin(b),
      (R + r * Math.cos(b)) * Math.sin(a),
    ])
  const n = (a: number, b: number): Vec =>
    rot([Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)])
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 12; j++) {
      const a = start + ((end - start) * i) / 24,
        b = start + ((end - start) * (i + 1)) / 24,
        c = (j * Math.PI) / 6,
        d = ((j + 1) * Math.PI) / 6
      triangle(m, v(a, c), v(b, c), v(b, d), hue, [n(a, c), n(b, c), n(b, d)])
      triangle(m, v(a, c), v(b, d), v(a, d), hue, [n(a, c), n(b, d), n(a, d)])
    }
  for (const a of [start, end])
    for (let j = 0; j < 12; j++)
      triangle(
        m,
        rot([R * Math.cos(a), 0, R * Math.sin(a)]),
        v(a, (j * Math.PI) / 6),
        v(a, ((j + 1) * Math.PI) / 6),
        hue,
      )
}
const make = (
  id: string,
  title: string,
  detail: string,
  offset: Vec,
  build: (m: Mesh) => void,
): Part => {
  const m: Mesh = []
  build(m)
  return { id, title, detail, offset, vertices: new Float32Array(m) }
}
const steel = "a8bdce",
  silver = "d7e4ed",
  slate = "40536a",
  navy = "283747",
  black = "132130",
  teal = "42c8bc",
  blue = "5576a7"
function bolts(m: Mesh, xs: number[], zs: number[], y: number) {
  for (const x of xs)
    for (const z of zs) cylinder(m, [x, y, z], 0.08, 0.09, silver, "y", 8)
}

function cnc(): Scene {
  return {
    title: "CNC machining center",
    distance: 15.5,
    yaw: 0.58,
    pitch: 0.3,
    parts: [
      make(
        "base",
        "Machine bed",
        "Rigid base and support structure for the machining assemblies.",
        [0, -0.9, 0],
        (m) => {
          box(m, [0, -1.65, 0], [4.6, 0.48, 3.45], slate)
          box(m, [0, -1.3, 0], [4.35, 0.24, 3.18], steel)
          for (const x of [-1.75, 1.75])
            for (const z of [-1.25, 1.25])
              box(m, [x, -1.99, z], [0.55, 0.23, 0.55], black)
          box(m, [0, -1.57, 1.75], [2.8, 0.22, 0.07], navy)
          for (let i = 0; i < 8; i++)
            box(m, [-1.2 + i * 0.33, -1.57, 1.8], [0.18, 0.035, 0.03], steel)
          bolts(m, [-1.9, 1.9], [-1.35, 1.35], -1.14)
        },
      ),
      make(
        "frame",
        "Enclosure & frame",
        "Representative enclosure, rear support and side panels.",
        [-1.8, 0.3, -0.8],
        (m) => {
          box(m, [0, 0.4, -1.48], [4.35, 3.15, 0.24], slate)
          box(m, [-2.04, 0.4, -0.12], [0.26, 3.15, 2.75], silver)
          box(m, [2.04, 0.4, -0.88], [0.24, 3.15, 1.05], steel)
          box(m, [0, 2.03, -0.02], [4.37, 0.27, 3.04], silver)
          box(m, [-1.83, 1.49, 1.4], [0.32, 0.95, 0.17], blue)
          for (let i = 0; i < 7; i++)
            box(m, [-1.86, -0.85 + i * 0.14, 1.39], [0.24, 0.055, 0.1], navy)
          box(m, [0, 1.88, 1.48], [4.1, 0.23, 0.12], navy)
          box(m, [-1.97, 1.17, 1.49], [0.12, 0.42, 0.1], teal)
        },
      ),
      make(
        "table",
        "Worktable & fixture",
        "Representative positioning table, T-slots and workholding surface.",
        [0, 0.15, 2.1],
        (m) => {
          box(m, [0, -0.96, 0.22], [2.65, 0.27, 2.23], navy)
          box(m, [0, -0.72, 0.22], [2.77, 0.18, 2.25], steel)
          for (let i = 0; i < 7; i++)
            box(m, [-1.16 + i * 0.38, -0.61, 0.22], [0.09, 0.035, 2.12], black)
          cylinder(m, [0, -0.47, 0.24], 0.86, 0.22, slate)
          cylinder(m, [0, -0.32, 0.24], 0.67, 0.09, steel)
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3
            cylinder(
              m,
              [0.51 * Math.cos(a), -0.258, 0.24 + 0.51 * Math.sin(a)],
              0.065,
              0.035,
              black,
              "y",
              12,
            )
          }
          box(m, [0, -0.12, 0.24], [0.66, 0.32, 0.64], silver)
        },
      ),
      make(
        "spindle",
        "Spindle & tool head",
        "Rotating tool assembly shown schematically; no manufacturer's internal dimensions are represented.",
        [0, 2.05, 0],
        (m) => {
          box(m, [0, 1.48, -0.59], [0.94, 0.71, 0.86], blue)
          box(m, [0, 1.03, -0.36], [1.02, 0.36, 1.03], navy)
          cylinder(m, [0, 0.68, -0.12], 0.38, 0.73, steel)
          cylinder(m, [0, 0.29, -0.12], 0.3, 0.16, slate)
          cylinder(m, [0, 0.13, -0.12], 0.17, 0.18, silver)
          cylinder(m, [0, -0.035, -0.12], 0.065, 0.16, teal)
          for (let i = 0; i < 8; i++)
            box(m, [-0.4 + i * 0.11, 1.67, -0.13], [0.04, 0.25, 0.06], silver)
        },
      ),
      make(
        "controls",
        "Control console",
        "Operator display and machine controls. This model is not connected to machine telemetry.",
        [2.1, 0.65, 0.5],
        (m) => {
          box(m, [2.37, 0.72, 1.0], [0.19, 1.0, 0.16], slate)
          box(m, [2.38, 1.24, 1.17], [0.92, 1.02, 0.3], navy)
          box(m, [2.38, 1.44, 1.34], [0.76, 0.47, 0.025], black)
          for (let i = 0; i < 5; i++)
            box(
              m,
              [2.12 + i * 0.105, 1.36 + i * 0.04, 1.36],
              [0.08, 0.025, 0.016],
              teal,
            )
          for (let i = 0; i < 5; i++)
            for (let j = 0; j < 3; j++)
              box(
                m,
                [2.11 + i * 0.132, 1.08 - j * 0.105, 1.34],
                [0.082, 0.063, 0.042],
                steel,
              )
          cylinder(m, [2.68, 0.85, 1.36], 0.075, 0.07, "dc625e", "z")
        },
      ),
      make(
        "coolant",
        "Coolant module",
        "Illustrative coolant reservoir and delivery assembly; actual plumbing varies by model.",
        [1.5, -0.4, -1.6],
        (m) => {
          box(m, [1.44, -1.01, -0.7], [0.79, 0.4, 0.88], navy)
          box(m, [1.44, -0.79, -0.7], [0.81, 0.075, 0.89], steel)
          cylinder(m, [1.45, -0.55, -0.7], 0.21, 0.43, teal)
          cylinder(m, [1.45, -0.29, -0.7], 0.24, 0.12, steel)
          for (let i = 0; i < 5; i++)
            cylinder(m, [1.45, -0.72 + i * 0.066, -0.7], 0.235, 0.028, slate)
        },
      ),
    ],
  }
}
function microscope(): Scene {
  return {
    title: "Electron microscope",
    distance: 14.5,
    yaw: 0.65,
    pitch: 0.24,
    parts: [
      make(
        "base",
        "Support & electronics",
        "Representative structural support and equipment cabinet.",
        [0, -1, 0],
        (m) => {
          box(m, [0, -1.72, 0], [3.5, 0.32, 2.5], navy)
          box(m, [0, -1.13, 0], [3.25, 0.86, 2.28], steel)
          box(m, [0, -0.73, 0], [3.4, 0.12, 2.4], silver)
          for (let i = 0; i < 10; i++)
            box(m, [-1.16 + i * 0.24, -1.21, 1.15], [0.13, 0.34, 0.035], slate)
          for (const x of [-1.2, 1.2])
            for (const z of [-0.8, 0.8])
              cylinder(m, [x, -1.99, z], 0.21, 0.19, black)
        },
      ),
      make(
        "chamber",
        "Sample chamber",
        "Vacuum chamber and illustrative sample-access assembly.",
        [0, 0, 1.9],
        (m) => {
          box(m, [-0.28, -0.15, 0], [1.9, 1.05, 1.65], silver)
          cylinder(m, [-0.28, -0.15, 0.88], 0.51, 0.19, slate, "z")
          cylinder(m, [-0.28, -0.15, 1.02], 0.26, 0.1, steel, "z")
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4
            cylinder(
              m,
              [-0.28 + 0.4 * Math.cos(a), -0.15 + 0.4 * Math.sin(a), 1.02],
              0.05,
              0.08,
              silver,
              "z",
              8,
            )
          }
          cylinder(m, [0.79, -0.12, 0], 0.3, 0.45, steel, "x")
        },
      ),
      make(
        "column",
        "Electron optical column",
        "Representative column and lens assembly; not an exact electron-optics diagram.",
        [0, 2.0, 0],
        (m) => {
          cylinder(m, [-0.28, 0.63, 0], 0.61, 0.62, steel)
          cylinder(m, [-0.28, 1.14, 0], 0.48, 0.48, silver)
          cylinder(m, [-0.28, 1.63, 0], 0.36, 0.62, steel)
          cylinder(m, [-0.28, 2.02, 0], 0.43, 0.2, navy)
          cylinder(m, [-0.28, 2.29, 0], 0.26, 0.36, silver)
          for (let i = 0; i < 3; i++)
            cylinder(m, [-0.28, 1.01 + i * 0.17, 0], 0.51, 0.05, slate)
        },
      ),
      make(
        "detector",
        "Detector housing",
        "Illustrative detector interface; detector configuration depends on manufacturer and model.",
        [-1.9, 0.4, 0],
        (m) => {
          cylinder(m, [-1.33, 0.17, 0.1], 0.26, 0.58, slate, "x")
          box(m, [-1.61, 0.18, 0.1], [0.48, 0.57, 0.68], blue)
          box(m, [-1.88, 0.18, 0.1], [0.07, 0.33, 0.35], teal)
        },
      ),
      make(
        "control",
        "Control & display",
        "Representative operator interface. Recorded asset condition is shown separately.",
        [1.8, 0.4, 0.5],
        (m) => {
          box(m, [1.35, 0.14, -0.2], [0.73, 1.3, 0.9], slate)
          box(m, [1.35, 0.97, 0], [1.03, 0.77, 0.2], navy)
          box(m, [1.35, 0.97, 0.115], [0.88, 0.61, 0.025], black)
          for (let i = 0; i < 6; i++) {
            const v = [0.16, 0.31, 0.18, 0.38, 0.27, 0.46][i]
            box(
              m,
              [1.03 + i * 0.122, 0.75 + v / 2, 0.135],
              [0.07, v, 0.015],
              teal,
            )
          }
          box(m, [1.35, 0.48, 0.33], [0.9, 0.08, 0.52], steel)
        },
      ),
    ],
  }
}
function pump(): Scene {
  return {
    title: "Centrifugal pump & motor",
    distance: 13,
    yaw: 0.72,
    pitch: 0.31,
    parts: [
      make(
        "base",
        "Base & mounting",
        "Representative base plate and equipment mount.",
        [0, -0.9, 0],
        (m) => {
          box(m, [0, -1.34, 0], [4.6, 0.32, 2.3], slate)
          for (const x of [-1.8, 1.8])
            for (const z of [-0.85, 0.85])
              cylinder(m, [x, -1.1, z], 0.1, 0.1, silver, "y", 8)
        },
      ),
      make(
        "motor",
        "Electric motor",
        "Illustrative drive motor with cooling fins.",
        [-1.9, 0.1, 0],
        (m) => {
          cylinder(m, [-1.15, -0.2, 0], 0.83, 1.82, blue, "x")
          for (let i = 0; i < 11; i++)
            cylinder(m, [-1.87 + i * 0.15, -0.2, 0], 0.87, 0.065, slate, "x")
          cylinder(m, [-2.1, -0.2, 0], 0.76, 0.24, steel, "x")
          box(m, [-1.05, 0.69, 0], [0.78, 0.27, 0.57], navy)
          for (const x of [-1.75, -0.55])
            box(m, [x, -1.05, 0], [0.35, 0.2, 1.45], blue)
        },
      ),
      make(
        "shaft",
        "Coupling & shaft",
        "Representative shaft coupling transferring rotational motion.",
        [0, 0.9, 1.3],
        (m) => {
          cylinder(m, [0.04, -0.2, 0], 0.18, 1.05, silver, "x")
          cylinder(m, [0.03, -0.2, 0], 0.32, 0.46, teal, "x")
          for (let i = 0; i < 4; i++)
            cylinder(m, [-0.15 + i * 0.12, -0.2, 0], 0.35, 0.035, slate, "x")
        },
      ),
      make(
        "housing",
        "Pump housing",
        "Illustrative casing with inlet and discharge flanges.",
        [1.85, 0.1, 0],
        (m) => {
          cylinder(m, [1.18, -0.2, 0], 0.91, 0.8, blue, "x")
          cylinder(m, [1.64, -0.2, 0], 0.7, 0.16, steel, "x")
          cylinder(m, [1.98, -0.2, 0], 0.4, 0.61, blue, "x")
          cylinder(m, [2.25, -0.2, 0], 0.56, 0.17, steel, "x")
          cylinder(m, [1.18, 0.89, 0], 0.35, 0.85, blue)
          cylinder(m, [1.18, 1.3, 0], 0.49, 0.13, steel)
          box(m, [1.16, -1.04, 0], [0.6, 0.22, 1.33], slate)
        },
      ),
      make(
        "impeller",
        "Impeller",
        "Schematic rotating vanes, exposed here for educational visualization.",
        [0, 0.85, 1.8],
        (m) => {
          cylinder(m, [1.12, -0.2, 0], 0.6, 0.12, steel, "x")
          cylinder(m, [1.04, -0.2, 0], 0.18, 0.23, teal, "x")
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4
            cylinder(
              m,
              [1.03, -0.2 + 0.42 * Math.cos(a), 0.42 * Math.sin(a)],
              0.13,
              0.15,
              teal,
              "x",
              8,
            )
          }
        },
      ),
    ],
  }
}
export function anatomyFor(name: string): Scene | null {
  if (/\bcnc\b|machining cent(er|re)|milling machine/i.test(name)) return cnc()
  if (/electron microscope|\bsem\b/i.test(name)) return microscope()
  if (/pump/i.test(name)) return pump()
  return null
}
export function brandScene(): Scene {
  const parts: Part[] = [
    make("core", "Core", "", [0, 0, 0], (m) =>
      sphere(m, [0, 0, 0], 0.79, "a7c4e8"),
    ),
  ]
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3,
      b = a + Math.PI / 3 - 0.025
    parts.push(
      make(
        "arc" + i,
        "Orbital ring",
        "",
        [Math.cos(a + 0.5) * 1.45, Math.sin(a) * 0.5, Math.sin(a + 0.5) * 1.45],
        (m) =>
          torusArc(m, 1.61, 0.105, a, b, i % 2 ? "7e9afb" : "42d5cb", 0.38),
      ),
    )
  }
  parts.push(
    make("satellite", "Satellite", "", [1.15, 1.12, 0], (m) =>
      sphere(m, [1.23, 0.38, -0.87], 0.16, "dce9ff"),
    ),
  )
  return { title: "AssetOrbit", parts, distance: 7.3, yaw: 0.17, pitch: 0.68 }
}
