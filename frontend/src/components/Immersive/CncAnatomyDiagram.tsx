import { motion } from "motion/react"

export interface CncAssemblyDef {
  id: string
  number: string
  title: string
  detail: string
  explodeX: number
  explodeY: number
  pinX: number
  pinY: number
}

export const CNC_ASSEMBLIES: ReadonlyArray<CncAssemblyDef> = [
  {
    id: "base",
    number: "01",
    title: "Cast-iron machine bed & base",
    detail:
      "Ribbed heavy cast-iron foundation that absorbs cutting vibration and anchors leveling feet, coolant tank, and linear guideways.",
    explodeX: 0,
    explodeY: 54,
    pinX: 356,
    pinY: 368,
  },
  {
    id: "column",
    number: "02",
    title: "Z-axis column & servo headstock",
    detail:
      "Rigid vertical column carrying the ball-screw rails and servo drive that control vertical cutting depth and rigidity.",
    explodeX: 66,
    explodeY: -34,
    pinX: 432,
    pinY: 162,
  },
  {
    id: "table",
    number: "03",
    title: "Linear guideways & X/Y worktable",
    detail:
      "Precision ground T-slot table riding on dual linear rails for coordinated two-axis workpiece positioning.",
    explodeX: -48,
    explodeY: 20,
    pinX: 256,
    pinY: 288,
  },
  {
    id: "atc",
    number: "04",
    title: "Automatic tool changer (ATC)",
    detail:
      "Side-mounted rotary tool magazine that indexes tool holders into position for rapid automated changeovers.",
    explodeX: -82,
    explodeY: -36,
    pinX: 204,
    pinY: 174,
  },
  {
    id: "spindle",
    number: "05",
    title: "High-speed spindle cartridge",
    detail:
      "Belt- or direct-drive spindle housing holding the tool taper and precision bearings for material removal.",
    explodeX: 8,
    explodeY: -76,
    pinX: 352,
    pinY: 132,
  },
  {
    id: "enclosure",
    number: "06",
    title: "Enclosure & safety viewing door",
    detail:
      "Full splash guard with polycarbonate viewing window protecting operators from chips, coolant mist, and rotating tooling.",
    explodeX: 78,
    explodeY: 42,
    pinX: 472,
    pinY: 300,
  },
]

const EASE = [0.22, 1, 0.36, 1] as const

/**
 * Interactive layered 2.5D isometric CNC Machining Center.
 * Works reliably with zero WebGL requirement across desktop and mobile.
 * Educational illustration — not OEM CAD or to scale.
 */
export function CncAnatomyDiagram({
  explosion,
  zoom,
  selected,
  onSelect,
  reduced,
}: {
  explosion: number
  zoom: number
  selected?: string
  onSelect: (id: string) => void
  reduced: boolean
}) {
  const transition = reduced ? { duration: 0 } : { duration: 0.42, ease: EASE }

  const offsetFor = (id: string) => {
    const def = CNC_ASSEMBLIES.find((a) => a.id === id)
    if (!def) return { x: 0, y: 0 }
    return {
      x: Math.round(def.explodeX * explosion),
      y: Math.round(def.explodeY * explosion),
    }
  }

  const strokeFor = (id: string, fallback = "rgba(185,199,209,0.42)") =>
    selected === id ? "#59BDB5" : fallback
  const strokeWidthFor = (id: string) => (selected === id ? 2.5 : 1.1)
  const opacityFor = (id: string) => (!selected || selected === id ? 1 : 0.62)

  const baseOff = offsetFor("base")
  const colOff = offsetFor("column")
  const tblOff = offsetFor("table")
  const atcOff = offsetFor("atc")
  const spOff = offsetFor("spindle")
  const encOff = offsetFor("enclosure")

  return (
    <motion.svg
      viewBox="0 0 700 460"
      className="h-full w-full select-none"
      animate={{ scale: zoom }}
      transition={reduced ? { duration: 0 } : { duration: 0.25, ease: EASE }}
      style={{ transformOrigin: "350px 235px" }}
      role="img"
      aria-label="Interactive layered isometric CNC machining center anatomy"
    >
      <defs>
        <linearGradient id="cncMetalTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#B9C7D1" />
          <stop offset="32%" stopColor="#788C99" />
          <stop offset="68%" stopColor="#29494F" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id="cncMetalLeft" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#29494F" />
          <stop offset="52%" stopColor="#172638" />
          <stop offset="100%" stopColor="#0B1424" />
        </linearGradient>
        <linearGradient id="cncMetalRight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#788C99" />
          <stop offset="38%" stopColor="#258C86" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#172638" />
        </linearGradient>
        <linearGradient id="cncSteel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E6EEF2" />
          <stop offset="28%" stopColor="#B9C7D1" />
          <stop offset="56%" stopColor="#788C99" />
          <stop offset="82%" stopColor="#E6EEF2" />
          <stop offset="100%" stopColor="#536A78" />
        </linearGradient>
        <linearGradient id="cncAccent" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#59BDB5" />
          <stop offset="36%" stopColor="#258C86" />
          <stop offset="76%" stopColor="#124B50" />
          <stop offset="100%" stopColor="#172638" />
        </linearGradient>
        <linearGradient id="cncGlass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="rgba(89,189,181,0.38)" />
          <stop offset="50%" stopColor="rgba(230,238,242,0.12)" />
          <stop offset="100%" stopColor="rgba(18,75,80,0.22)" />
        </linearGradient>
        <radialGradient id="cncFloorShadow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(2,6,23,0.72)" />
          <stop offset="100%" stopColor="rgba(2,6,23,0)" />
        </radialGradient>
      </defs>

      {/* Contact floor shadow */}
      <ellipse
        cx="350"
        cy="392"
        rx={196 + explosion * 28}
        ry={38 + explosion * 8}
        fill="url(#cncFloorShadow)"
      />

      {/* 01: Cast-iron machine bed & base */}
      <motion.g
        animate={{ x: baseOff.x, y: baseOff.y, opacity: opacityFor("base") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "base"}
        aria-label="01 Cast-iron machine bed and base"
        onClick={() => onSelect("base")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            onSelect("base")
          }
        }}
      >
        {/* Top face */}
        <polygon
          points="350,260 490,320 350,382 210,320"
          fill="url(#cncMetalTop)"
          stroke={strokeFor("base")}
          strokeWidth={strokeWidthFor("base")}
        />
        {/* Left face */}
        <polygon
          points="210,320 350,382 350,418 210,356"
          fill="url(#cncMetalLeft)"
          stroke={strokeFor("base")}
          strokeWidth={strokeWidthFor("base")}
        />
        {/* Right face */}
        <polygon
          points="350,382 490,320 490,356 350,418"
          fill="url(#cncMetalRight)"
          stroke={strokeFor("base")}
          strokeWidth={strokeWidthFor("base")}
        />
        {/* Cooling rib accents */}
        <line
          x1="248"
          y1="344"
          x2="248"
          y2="370"
          stroke="rgba(148,163,184,0.35)"
          strokeWidth="2"
        />
        <line
          x1="294"
          y1="364"
          x2="294"
          y2="390"
          stroke="rgba(148,163,184,0.35)"
          strokeWidth="2"
        />
        <line
          x1="406"
          y1="364"
          x2="406"
          y2="390"
          stroke="rgba(148,163,184,0.35)"
          strokeWidth="2"
        />
      </motion.g>

      {/* 02: Z-axis column & servo headstock */}
      <motion.g
        animate={{ x: colOff.x, y: colOff.y, opacity: opacityFor("column") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "column"}
        aria-label="02 Z-axis column and servo headstock"
        onClick={() => onSelect("column")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            onSelect("column")
          }
        }}
      >
        <polygon
          points="395,94 456,120 398,148 338,120"
          fill="url(#cncMetalTop)"
          stroke={strokeFor("column")}
          strokeWidth={strokeWidthFor("column")}
        />
        <polygon
          points="338,120 398,148 398,302 338,274"
          fill="url(#cncMetalLeft)"
          stroke={strokeFor("column")}
          strokeWidth={strokeWidthFor("column")}
        />
        <polygon
          points="398,148 456,120 456,274 398,302"
          fill="url(#cncMetalRight)"
          stroke={strokeFor("column")}
          strokeWidth={strokeWidthFor("column")}
        />
        {/* Vertical Z-axis ball-screw rails */}
        <line
          x1="356"
          y1="142"
          x2="356"
          y2="262"
          stroke="#CBD5E1"
          strokeWidth="3"
        />
        <line
          x1="380"
          y1="154"
          x2="380"
          y2="274"
          stroke="#CBD5E1"
          strokeWidth="3"
        />
        {/* Top servo motor cap */}
        <rect
          x="384"
          y="74"
          width="28"
          height="28"
          rx="4"
          fill="url(#cncAccent)"
          stroke="#C7D2FE"
          strokeWidth="1"
        />
      </motion.g>

      {/* 03: Linear guideways & X/Y worktable */}
      <motion.g
        animate={{ x: tblOff.x, y: tblOff.y, opacity: opacityFor("table") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "table"}
        aria-label="03 Linear guideways and XY worktable"
        onClick={() => onSelect("table")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            onSelect("table")
          }
        }}
      >
        <polygon
          points="318,242 406,280 310,322 222,284"
          fill="url(#cncSteel)"
          stroke={strokeFor("table")}
          strokeWidth={strokeWidthFor("table")}
        />
        <polygon
          points="222,284 310,322 310,338 222,300"
          fill="#334155"
          stroke={strokeFor("table")}
          strokeWidth={strokeWidthFor("table")}
        />
        <polygon
          points="310,322 406,280 406,296 310,338"
          fill="#475569"
          stroke={strokeFor("table")}
          strokeWidth={strokeWidthFor("table")}
        />
        {/* T-slots */}
        <line
          x1="246"
          y1="274"
          x2="334"
          y2="312"
          stroke="#1E293B"
          strokeWidth="2.4"
        />
        <line
          x1="270"
          y1="264"
          x2="358"
          y2="302"
          stroke="#1E293B"
          strokeWidth="2.4"
        />
        <line
          x1="294"
          y1="254"
          x2="382"
          y2="292"
          stroke="#1E293B"
          strokeWidth="2.4"
        />
      </motion.g>

      {/* 04: Automatic tool changer (ATC) carousel */}
      <motion.g
        animate={{ x: atcOff.x, y: atcOff.y, opacity: opacityFor("atc") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "atc"}
        aria-label="04 Automatic tool changer carousel"
        onClick={() => onSelect("atc")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            onSelect("atc")
          }
        }}
      >
        <ellipse
          cx="256"
          cy="192"
          rx="42"
          ry="48"
          fill="url(#cncMetalLeft)"
          stroke={strokeFor("atc")}
          strokeWidth={strokeWidthFor("atc")}
        />
        <ellipse
          cx="250"
          cy="192"
          rx="28"
          ry="33"
          fill="#1E293B"
          stroke="#64748B"
          strokeWidth="1.2"
        />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
          const rad = (deg * Math.PI) / 180
          const tx = 250 + Math.cos(rad) * 24
          const ty = 192 + Math.sin(rad) * 28
          return (
            <circle
              key={deg}
              cx={tx}
              cy={ty}
              r="4.5"
              fill={deg === 0 ? "#2DD4BF" : "#CBD5E1"}
              stroke="#0F172A"
              strokeWidth="1"
            />
          )
        })}
        <circle cx="250" cy="192" r="8" fill="url(#cncAccent)" />
      </motion.g>

      {/* 05: High-speed spindle cartridge */}
      <motion.g
        animate={{ x: spOff.x, y: spOff.y, opacity: opacityFor("spindle") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "spindle"}
        aria-label="05 High-speed spindle cartridge"
        onClick={() => onSelect("spindle")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            onSelect("spindle")
          }
        }}
      >
        <rect
          x="324"
          y="138"
          width="46"
          height="58"
          rx="6"
          fill="url(#cncAccent)"
          stroke={strokeFor("spindle", "rgba(199,210,254,0.6)")}
          strokeWidth={strokeWidthFor("spindle")}
        />
        <rect
          x="332"
          y="196"
          width="30"
          height="24"
          rx="3"
          fill="url(#cncSteel)"
          stroke={strokeFor("spindle")}
          strokeWidth={strokeWidthFor("spindle")}
        />
        {/* Cutting tool cone */}
        <polygon
          points="339,220 355,220 349,246 345,246"
          fill="#2DD4BF"
          stroke="#0F172A"
          strokeWidth="1"
        />
      </motion.g>

      {/* 06: Enclosure & safety viewing door */}
      <motion.g
        animate={{ x: encOff.x, y: encOff.y, opacity: opacityFor("enclosure") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "enclosure"}
        aria-label="06 Sheet-metal enclosure and safety viewing door"
        onClick={() => onSelect("enclosure")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            onSelect("enclosure")
          }
        }}
      >
        <polygon
          points="366,248 486,196 486,322 366,374"
          fill="url(#cncGlass)"
          stroke={strokeFor("enclosure", "rgba(94,234,212,0.55)")}
          strokeWidth={strokeWidthFor("enclosure")}
        />
        {/* Door handle */}
        <line
          x1="382"
          y1="286"
          x2="382"
          y2="328"
          stroke="#F8FAFC"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </motion.g>

      {/* Callout number pins when exploded or selected */}
      {CNC_ASSEMBLIES.map((part) => {
        const off = offsetFor(part.id)
        const isSel = selected === part.id
        if (explosion < 0.2 && !isSel) return null
        return (
          <motion.g
            key={`pin-${part.id}`}
            animate={{ x: off.x, y: off.y }}
            transition={transition}
            className="cursor-pointer"
            onClick={() => onSelect(part.id)}
          >
            <circle
              cx={part.pinX}
              cy={part.pinY}
              r="11"
              fill={isSel ? "#2DD4BF" : "#0F172A"}
              stroke={isSel ? "#ECFEFF" : "#818CF8"}
              strokeWidth="1.5"
            />
            <text
              x={part.pinX}
              y={part.pinY + 3.5}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="700"
              fontFamily="IBM Plex Mono, monospace"
              fill={isSel ? "#08101E" : "#E2E8F0"}
            >
              {part.number}
            </text>
          </motion.g>
        )
      })}
    </motion.svg>
  )
}
