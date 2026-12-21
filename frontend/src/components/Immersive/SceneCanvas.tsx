import { useEffect, useRef, useState } from "react"
import type { Scene, Vec } from "./geometry"

export type View = {
  yaw: number
  pitch: number
  zoom: number
  explosion: number
}
type Props = {
  scene: Scene
  view: View
  selected?: string
  onViewChange?: (view: View) => void
  onSelect?: (id: string) => void
  reduced?: boolean
  onUnavailable?: () => void
  className?: string
}
const vertex = `
attribute vec3 aPosition,aNormal,aColor;
uniform vec3 uRight,uUp,uForward,uEye,uOffset;
uniform float uAspect;
varying vec3 vNormal,vColor,vPosition;
void main(){
  vec3 p=aPosition+uOffset, r=p-uEye;
  float depth=dot(r,uForward), fit=min(1.,uAspect/1.15);
  gl_Position=vec4(dot(r,uRight)*2.65*fit/uAspect,dot(r,uUp)*2.65*fit,1.003*depth-.2,depth);
  vPosition=p; vNormal=aNormal; vColor=aColor;
}`
const fragment = `
precision mediump float;
varying vec3 vNormal,vColor,vPosition;
uniform vec3 uEye,uPickColor;
uniform float uSelected,uPick;
void main(){
  if(uPick>.5){gl_FragColor=vec4(uPickColor,1.);return;}
  vec3 n=normalize(vNormal),light=normalize(vec3(-.6,1.,1.1));
  vec3 v=normalize(uEye-vPosition);
  float diff=max(dot(n,light),0.);
  float fill=max(dot(n,normalize(vec3(.8,.15,-1.))),0.);
  float shine=pow(max(dot(n,normalize(light+v)),0.),34.);
  float rim=pow(1.-max(dot(n,v),0.),3.);
  vec3 c=vColor*(.43+.67*diff+.23*fill)+vec3(.48,.65,.85)*shine*.32+vec3(.18,.34,.58)*rim*.22;
  c=mix(c,c*.50+vec3(.13,.55,.70),uSelected*.64);
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`
function programFor(gl: WebGLRenderingContext) {
  const compile = (kind: number, source: string) => {
    const shader = gl.createShader(kind)
    if (!shader) throw Error("Shader unavailable")
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader)
      throw Error("Shader compilation failed")
    }
    return shader
  }
  const vs = compile(gl.VERTEX_SHADER, vertex),
    fs = compile(gl.FRAGMENT_SHADER, fragment)
  const p = gl.createProgram()
  if (!p) throw Error("Program unavailable")
  gl.attachShader(p, vs)
  gl.attachShader(p, fs)
  gl.linkProgram(p)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    gl.deleteProgram(p)
    throw Error("3D program unavailable")
  }
  return p
}
type Renderer = {
  draw: (pick?: boolean) => void
  pick: (x: number, y: number) => string | undefined
  wake: () => void
  dispose: () => void
}
function renderer(
  canvas: HTMLCanvasElement,
  scene: Scene,
  get: () => Props,
): Renderer {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  })
  if (!gl) throw Error("WebGL unavailable")
  const program = programFor(gl)
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL API, not a React hook.
  gl.useProgram(program)
  const u = (name: string) => gl.getUniformLocation(program, name)
  const uniforms = {
    eye: u("uEye"),
    forward: u("uForward"),
    right: u("uRight"),
    up: u("uUp"),
    offset: u("uOffset"),
    aspect: u("uAspect"),
    selected: u("uSelected"),
    pick: u("uPick"),
    pickColor: u("uPickColor"),
  }
  const attrs = ["aPosition", "aNormal", "aColor"].map((n) =>
    gl.getAttribLocation(program, n),
  )
  const parts = scene.parts.map((part) => {
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, part.vertices, gl.STATIC_DRAW)
    return { ...part, buffer }
  })
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  let current = { ...get().view },
    frame = 0,
    disposed = false
  const draw = (pick = false) => {
    if (disposed || gl.isContextLost()) return
    const rect = canvas.getBoundingClientRect(),
      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    const w = Math.max(1, Math.round(rect.width * dpr)),
      h = Math.max(1, Math.round(rect.height * dpr))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const { yaw, pitch, zoom, explosion } = current
    const framing =
      scene.title === "AssetOrbit" ? 1 : 1 + 0.23 * (1 - explosion)
    const distance = scene.distance / (zoom * framing)
    const eye: Vec = [
      Math.sin(yaw) * Math.cos(pitch) * distance,
      Math.sin(pitch) * distance,
      Math.cos(yaw) * Math.cos(pitch) * distance,
    ]
    const forward: Vec = eye.map((v) => -v / distance) as Vec
    const right: Vec = [Math.cos(yaw), 0, -Math.sin(yaw)]
    const up: Vec = [
      -Math.sin(yaw) * Math.sin(pitch),
      Math.cos(pitch),
      -Math.cos(yaw) * Math.sin(pitch),
    ]
    gl.uniform3fv(uniforms.eye, eye)
    gl.uniform3fv(uniforms.forward, forward)
    gl.uniform3fv(uniforms.right, right)
    gl.uniform3fv(uniforms.up, up)
    gl.uniform1f(uniforms.aspect, w / h)
    gl.uniform1f(uniforms.pick, pick ? 1 : 0)
    for (const [i, part] of parts.entries()) {
      gl.bindBuffer(gl.ARRAY_BUFFER, part.buffer)
      for (const [j, a] of attrs.entries()) {
        gl.enableVertexAttribArray(a)
        gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 36, j * 12)
      }
      gl.uniform3fv(
        uniforms.offset,
        part.offset.map((v) => v * explosion),
      )
      gl.uniform1f(uniforms.selected, get().selected === part.id ? 1 : 0)
      gl.uniform3f(uniforms.pickColor, (i + 1) / 255, 0, 0)
      gl.drawArrays(gl.TRIANGLES, 0, part.vertices.length / 9)
    }
  }
  const tick = () => {
    frame = 0
    if (disposed || document.hidden) return
    const target = get().view,
      reduced = get().reduced
    let moving = false
    for (const key of ["yaw", "pitch", "zoom", "explosion"] as const) {
      const delta = target[key] - current[key]
      if (reduced || Math.abs(delta) < 0.003) current[key] = target[key]
      else {
        current[key] += delta * 0.2
        moving = true
      }
    }
    draw()
    if (moving) frame = requestAnimationFrame(tick)
  }
  const wake = () => {
    if (!frame && !disposed && !document.hidden)
      frame = requestAnimationFrame(tick)
  }
  const observer = new ResizeObserver(wake)
  observer.observe(canvas)
  document.addEventListener("visibilitychange", wake)
  wake()
  return {
    draw,
    wake,
    pick(x, y) {
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      draw(true)
      const pixel = new Uint8Array(4)
      gl.readPixels(
        Math.min(
          canvas.width - 1,
          Math.max(
            0,
            Math.floor(((x - rect.left) / rect.width) * canvas.width),
          ),
        ),
        Math.min(
          canvas.height - 1,
          Math.max(
            0,
            Math.floor(((rect.bottom - y) / rect.height) * canvas.height),
          ),
        ),
        1,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixel,
      )
      draw()
      return parts[pixel[0] - 1]?.id
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener("visibilitychange", wake)
      for (const part of parts) gl.deleteBuffer(part.buffer)
      gl.deleteProgram(program)
    },
  }
}

export function SceneCanvas(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null),
    live = useRef(props),
    engine = useRef<Renderer | null>(null)
  const gesture = useRef<{
    x: number
    y: number
    view: View
    moved: boolean
  } | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    live.current = props
    engine.current?.wake()
  }, [props])
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const fail = () => {
      setFailed(true)
      live.current.onUnavailable?.()
    }
    const lost = (e: Event) => {
      e.preventDefault()
      fail()
    }
    canvas.addEventListener("webglcontextlost", lost)
    try {
      engine.current = renderer(canvas, props.scene, () => live.current)
    } catch {
      fail()
    }
    return () => {
      engine.current?.dispose()
      engine.current = null
      canvas.removeEventListener("webglcontextlost", lost)
    }
  }, [props.scene])
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={
        props.onViewChange
          ? "Interactive 3D equipment model; alternate controls below"
          : "Animated AssetOrbit emblem"
      }
      className={props.className}
      style={{
        visibility: failed ? "hidden" : "visible",
        touchAction: props.onViewChange ? "none" : undefined,
        cursor: props.onViewChange ? "grab" : undefined,
      }}
      onPointerDown={(e) => {
        if (!props.onViewChange || failed) return
        e.currentTarget.setPointerCapture(e.pointerId)
        gesture.current = {
          x: e.clientX,
          y: e.clientY,
          view: live.current.view,
          moved: false,
        }
      }}
      onPointerMove={(e) => {
        const g = gesture.current
        if (!g) return
        const dx = e.clientX - g.x,
          dy = e.clientY - g.y
        if (Math.abs(dx) + Math.abs(dy) > 5) g.moved = true
        if (g.moved)
          live.current.onViewChange?.({
            ...g.view,
            yaw: g.view.yaw - dx * 0.008,
            pitch: Math.max(-0.18, Math.min(1.2, g.view.pitch + dy * 0.006)),
          })
      }}
      onPointerUp={(e) => {
        if (gesture.current && !gesture.current.moved) {
          const id = engine.current?.pick(e.clientX, e.clientY)
          if (id) live.current.onSelect?.(id)
        }
        gesture.current = null
      }}
      onPointerCancel={() => {
        gesture.current = null
      }}
      onLostPointerCapture={() => {
        gesture.current = null
      }}
    />
  )
}
