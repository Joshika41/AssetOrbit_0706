import { motion } from "motion/react"

export interface LayeredAssemblyDef {
  id: string
  number: string
  title: string
  detail: string
  explodeX: number
  explodeY: number
  pinX: number
  pinY: number
}

export const SEM_ASSEMBLIES: ReadonlyArray<LayeredAssemblyDef> = [
  {
    id: "base",
    number: "01",
    title: "Anti-vibration isolation base",
    detail:
      "Pneumatic damping frame that isolates nanometer-scale electron imaging from building floor vibrations.",
    explodeX: 0,
    explodeY: 50,
    pinX: 332,
    pinY: 368,
  },
  {
    id: "chamber",
    number: "02",
    title: "Vacuum specimen chamber",
    detail:
      "Sealed stainless-steel chamber housing the motorized X/Y/Z specimen stage under high vacuum.",
    explodeX: -48,
    explodeY: 16,
    pinX: 248,
    pinY: 286,
  },
  {
    id: "column",
    number: "03",
    title: "Electron optics column",
    detail:
      "Vertical electromagnetic lens stack that focuses and scans the primary electron beam across the sample surface.",
    explodeX: 0,
    explodeY: -36,
    pinX: 332,
    pinY: 166,
  },
  {
    id: "gun",
    number: "04",
    title: "Electron gun & emitter cap",
    detail:
      "High-voltage source housing the tungsten or field-emission filament generating the primary beam.",
    explodeX: 0,
    explodeY: -78,
    pinX: 332,
    pinY: 96,
  },
  {
    id: "detector",
    number: "05",
    title: "Secondary electron detector",
    detail:
      "Side-mounted Everhart-Thornley detector capturing emitted surface electrons to form high-contrast topography.",
    explodeX: -84,
    explodeY: -12,
    pinX: 212,
    pinY: 222,
  },
  {
    id: "console",
    number: "06",
    title: "Control & vacuum console",
    detail:
      "Operator rack containing turbo-molecular pump controllers, beam steering electronics, and imaging workstation.",
    explodeX: 82,
    explodeY: 10,
    pinX: 486,
    pinY: 256,
  },
]

export const PUMP_ASSEMBLIES: ReadonlyArray<LayeredAssemblyDef> = [
  {
    id: "skid",
    number: "01",
    title: "Structural steel baseplate skid",
    detail:
      "Grouted heavy baseplate maintaining shaft alignment between the drive motor and pump casing.",
    explodeX: 0,
    explodeY: 54,
    pinX: 350,
    pinY: 368,
  },
  {
    id: "motor",
    number: "02",
    title: "Induction drive motor",
    detail:
      "Finned electric motor delivering continuous rotational torque through the shaft coupling.",
    explodeX: -72,
    explodeY: -12,
    pinX: 212,
    pinY: 244,
  },
  {
    id: "coupling",
    number: "03",
    title: "Flexible coupling & guard",
    detail:
      "Protective guard and elastomeric coupling accommodating minor thermal or radial shaft misalignment.",
    explodeX: 0,
    explodeY: -54,
    pinX: 344,
    pinY: 218,
  },
  {
    id: "casing",
    number: "04",
    title: "Volute pump casing",
    detail:
      "Spiral cast housing that converts fluid velocity from the impeller into discharge pressure.",
    explodeX: 74,
    explodeY: -10,
    pinX: 458,
    pinY: 246,
  },
  {
    id: "flange",
    number: "05",
    title: "Discharge nozzle & flange",
    detail:
      "Bolted top discharge connection sealed with a gasket for pressurized piping tie-in.",
    explodeX: 78,
    explodeY: -64,
    pinX: 462,
    pinY: 162,
  },
]

const EASE = [0.22, 1, 0.36, 1] as const

function PinOverlay({
  items,
  offsetFor,
  selected,
  explosion,
  onSelect,
  transition,
}: {
  items: ReadonlyArray<LayeredAssemblyDef>
  offsetFor: (id: string) => { x: number; y: number }
  selected?: string
  explosion: number
  onSelect: (id: string) => void
  transition: {
    duration: number
    ease?: readonly [number, number, number, number]
  }
}) {
  return (
    <>
      {items.map((part) => {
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
    </>
  )
}

/** Interactive layered 2.5D Scanning Electron Microscope illustration. */
export function SemAnatomyDiagram({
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
    const def = SEM_ASSEMBLIES.find((a) => a.id === id)
    return def
      ? {
          x: Math.round(def.explodeX * explosion),
          y: Math.round(def.explodeY * explosion),
        }
      : { x: 0, y: 0 }
  }
  const stroke = (id: string) =>
    selected === id ? "#2DD4BF" : "rgba(148,163,184,0.45)"
  const sw = (id: string) => (selected === id ? 2.5 : 1.1)
  const op = (id: string) => (!selected || selected === id ? 1 : 0.62)

  return (
    <motion.svg
      viewBox="0 0 700 460"
      className="h-full w-full select-none"
      animate={{ scale: zoom }}
      transition={reduced ? { duration: 0 } : { duration: 0.25, ease: EASE }}
      style={{ transformOrigin: "350px 235px" }}
      role="img"
      aria-label="Interactive layered scanning electron microscope anatomy"
    >
      <defs>
        <linearGradient id="semSteel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#CBD5E1" />
          <stop offset="55%" stopColor="#64748B" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id="semDark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#1E293B" />
        </linearGradient>
        <linearGradient id="semIndigo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#3730A3" />
        </linearGradient>
      </defs>

      {/* 01: Base */}
      <motion.g
        animate={{ ...offsetFor("base"), opacity: op("base") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "base"}
        onClick={() => onSelect("base")}
      >
        <polygon
          points="190,320 470,320 448,370 212,370"
          fill="url(#semDark)"
          stroke={stroke("base")}
          strokeWidth={sw("base")}
        />
        <rect x="218" y="366" width="24" height="18" rx="3" fill="#475569" />
        <rect x="418" y="366" width="24" height="18" rx="3" fill="#475569" />
      </motion.g>

      {/* 02: Vacuum chamber */}
      <motion.g
        animate={{ ...offsetFor("chamber"), opacity: op("chamber") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "chamber"}
        onClick={() => onSelect("chamber")}
      >
        <rect
          x="242"
          y="238"
          width="180"
          height="82"
          rx="10"
          fill="url(#semSteel)"
          stroke={stroke("chamber")}
          strokeWidth={sw("chamber")}
        />
        <circle
          cx="332"
          cy="279"
          r="24"
          fill="#0F172A"
          stroke="#2DD4BF"
          strokeWidth="1.5"
        />
        <circle cx="332" cy="279" r="10" fill="rgba(45,212,191,0.35)" />
      </motion.g>

      {/* 03: Electron column */}
      <motion.g
        animate={{ ...offsetFor("column"), opacity: op("column") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "column"}
        onClick={() => onSelect("column")}
      >
        <rect
          x="306"
          y="136"
          width="52"
          height="104"
          rx="6"
          fill="url(#semSteel)"
          stroke={stroke("column")}
          strokeWidth={sw("column")}
        />
        {[158, 184, 210].map((y) => (
          <line
            key={y}
            x1="306"
            y1={y}
            x2="358"
            y2={y}
            stroke="#1E293B"
            strokeWidth="3"
          />
        ))}
      </motion.g>

      {/* 04: Electron gun emitter */}
      <motion.g
        animate={{ ...offsetFor("gun"), opacity: op("gun") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "gun"}
        onClick={() => onSelect("gun")}
      >
        <rect
          x="312"
          y="76"
          width="40"
          height="58"
          rx="12"
          fill="url(#semIndigo)"
          stroke={stroke("gun")}
          strokeWidth={sw("gun")}
        />
        <circle cx="332" cy="96" r="6" fill="#5EEAD4" />
      </motion.g>

      {/* 05: Detector */}
      <motion.g
        animate={{ ...offsetFor("detector"), opacity: op("detector") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "detector"}
        onClick={() => onSelect("detector")}
      >
        <polygon
          points="242,258 190,224 202,204 248,238"
          fill="url(#semIndigo)"
          stroke={stroke("detector")}
          strokeWidth={sw("detector")}
        />
        <circle
          cx="196"
          cy="214"
          r="9"
          fill="#2DD4BF"
          stroke="#0F172A"
          strokeWidth="1.5"
        />
      </motion.g>

      {/* 06: Control console */}
      <motion.g
        animate={{ ...offsetFor("console"), opacity: op("console") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "console"}
        onClick={() => onSelect("console")}
      >
        <rect
          x="444"
          y="188"
          width="96"
          height="132"
          rx="8"
          fill="url(#semDark)"
          stroke={stroke("console")}
          strokeWidth={sw("console")}
        />
        <rect
          x="458"
          y="204"
          width="68"
          height="44"
          rx="4"
          fill="#0F172A"
          stroke="#2DD4BF"
          strokeWidth="1.2"
        />
        <path
          d="M466 234 L480 218 L496 228 L516 212"
          fill="none"
          stroke="#5EEAD4"
          strokeWidth="2"
        />
        <rect x="458" y="264" width="68" height="8" rx="2" fill="#475569" />
        <rect x="458" y="280" width="44" height="8" rx="2" fill="#475569" />
      </motion.g>

      <PinOverlay
        items={SEM_ASSEMBLIES}
        offsetFor={offsetFor}
        selected={selected}
        explosion={explosion}
        onSelect={onSelect}
        transition={transition}
      />
    </motion.svg>
  )
}

/** Interactive layered 2.5D Centrifugal Pump & Motor illustration. */
export function PumpAnatomyDiagram({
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
    const def = PUMP_ASSEMBLIES.find((a) => a.id === id)
    return def
      ? {
          x: Math.round(def.explodeX * explosion),
          y: Math.round(def.explodeY * explosion),
        }
      : { x: 0, y: 0 }
  }
  const stroke = (id: string) =>
    selected === id ? "#2DD4BF" : "rgba(148,163,184,0.45)"
  const sw = (id: string) => (selected === id ? 2.5 : 1.1)
  const op = (id: string) => (!selected || selected === id ? 1 : 0.62)

  return (
    <motion.svg
      viewBox="0 0 700 460"
      className="h-full w-full select-none"
      animate={{ scale: zoom }}
      transition={reduced ? { duration: 0 } : { duration: 0.25, ease: EASE }}
      style={{ transformOrigin: "350px 235px" }}
      role="img"
      aria-label="Interactive layered centrifugal pump and motor anatomy"
    >
      <defs>
        <linearGradient id="pumpSteel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id="pumpAccent" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#3730A3" />
        </linearGradient>
      </defs>

      {/* 01: Baseplate skid */}
      <motion.g
        animate={{ ...offsetFor("skid"), opacity: op("skid") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "skid"}
        onClick={() => onSelect("skid")}
      >
        <polygon
          points="150,316 550,316 530,364 170,364"
          fill="#334155"
          stroke={stroke("skid")}
          strokeWidth={sw("skid")}
        />
      </motion.g>

      {/* 02: Induction drive motor */}
      <motion.g
        animate={{ ...offsetFor("motor"), opacity: op("motor") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "motor"}
        onClick={() => onSelect("motor")}
      >
        <rect
          x="172"
          y="210"
          width="144"
          height="106"
          rx="14"
          fill="url(#pumpAccent)"
          stroke={stroke("motor")}
          strokeWidth={sw("motor")}
        />
        {[228, 246, 264, 282, 300].map((y) => (
          <line
            key={y}
            x1="186"
            y1={y}
            x2="302"
            y2={y}
            stroke="rgba(226,232,240,0.45)"
            strokeWidth="2.5"
          />
        ))}
      </motion.g>

      {/* 03: Coupling guard */}
      <motion.g
        animate={{ ...offsetFor("coupling"), opacity: op("coupling") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "coupling"}
        onClick={() => onSelect("coupling")}
      >
        <rect
          x="316"
          y="242"
          width="58"
          height="42"
          rx="6"
          fill="url(#pumpSteel)"
          stroke={stroke("coupling")}
          strokeWidth={sw("coupling")}
        />
      </motion.g>

      {/* 04: Volute casing */}
      <motion.g
        animate={{ ...offsetFor("casing"), opacity: op("casing") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "casing"}
        onClick={() => onSelect("casing")}
      >
        <circle
          cx="442"
          cy="260"
          r="64"
          fill="url(#pumpSteel)"
          stroke={stroke("casing")}
          strokeWidth={sw("casing")}
        />
        <circle
          cx="442"
          cy="260"
          r="26"
          fill="#0F172A"
          stroke="#2DD4BF"
          strokeWidth="2"
        />
      </motion.g>

      {/* 05: Discharge flange */}
      <motion.g
        animate={{ ...offsetFor("flange"), opacity: op("flange") }}
        transition={transition}
        className="cursor-pointer outline-none"
        tabIndex={0}
        role="button"
        aria-pressed={selected === "flange"}
        onClick={() => onSelect("flange")}
      >
        <rect
          x="424"
          y="148"
          width="36"
          height="58"
          rx="3"
          fill="#64748B"
          stroke={stroke("flange")}
          strokeWidth={sw("flange")}
        />
        <rect
          x="410"
          y="140"
          width="64"
          height="12"
          rx="3"
          fill="#CBD5E1"
          stroke={stroke("flange")}
          strokeWidth={sw("flange")}
        />
      </motion.g>

      <PinOverlay
        items={PUMP_ASSEMBLIES}
        offsetFor={offsetFor}
        selected={selected}
        explosion={explosion}
        onSelect={onSelect}
        transition={transition}
      />
    </motion.svg>
  )
}
