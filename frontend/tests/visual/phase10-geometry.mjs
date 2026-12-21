// Pure geometry check. Run from frontend with bun tests/visual/phase10-geometry.mjs.
import assert from "node:assert/strict"
import { anatomyFor, brandScene } from "../../src/components/Immersive/geometry.ts"
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0)
const scenes=[anatomyFor("5-Axis CNC Machining Center"),anatomyFor("Scanning Electron Microscope"),anatomyFor("Centrifugal Pump"),brandScene()]
assert.equal(anatomyFor("CAD Workstation"),null)
for(const s of scenes){
  assert(s)
  assert.equal(new Set(s.parts.map(p=>p.id)).size,s.parts.length)
  let triangles=0
  for(const p of s.parts){
    assert(p.vertices.length>0 && p.vertices.length%27===0)
    assert(p.vertices.every(Number.isFinite))
    triangles+=p.vertices.length/27
  }
  assert(triangles<10000)
  for(const explosion of [0,1])for(const aspect of [.85,1.4,2]){
    const brand=s.title==="AssetOrbit"
    const yaw=brand&&explosion?-.38:s.yaw, pitch=s.pitch
    const d=s.distance/(brand?(explosion?.86:1):1+.23*(1-explosion))
    const eye=[Math.sin(yaw)*Math.cos(pitch)*d,Math.sin(pitch)*d,Math.cos(yaw)*Math.cos(pitch)*d]
    const f=eye.map(v=>-v/d), r=[Math.cos(yaw),0,-Math.sin(yaw)]
    const u=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)]
    const fit=Math.min(1,aspect/1.15)
    for(const p of s.parts)for(let i=0;i<p.vertices.length;i+=9){
      const rel=[0,1,2].map(j=>p.vertices[i+j]+p.offset[j]*explosion-eye[j])
      const depth=dot(rel,f)
      assert(depth>0)
      assert(Math.abs(dot(rel,r)*2.65*fit/aspect/depth)<1.03, s.title+" horizontal default framing")
      assert(Math.abs(dot(rel,u)*2.65*fit/depth)<1.03,s.title+" vertical default framing")
    }
  }
  console.log(s.title+": "+s.parts.length+" assemblies, "+triangles+" triangles; geometry and default framing passed")
}
