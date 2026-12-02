import { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import { DoubleSide, Vector2, type Object3D, type Plane } from "three"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js"
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js"
import { OutlinePass } from "three/examples/jsm/postprocessing/OutlinePass.js"
import { usePreload } from "../state/preload.ts"

const AO = {
  blendIntensity: 0.65,
  radius: 0.13,
  distanceExponent: 3.43,
  thickness: 18.47,
  distanceFallOff: 0.09,
  scale: 3.71,
  samples: 8,
  screenSpaceRadius: true,
  lumaPhi: 20,
  depthPhi: 0.26,
  normalPhi: 0.01,
  pdRadius: 10,
  radiusExponent: 0.1,
  rings: 1,
  pdSamples: 2,
}

type Props = {
  outline: Object3D[]
  outlineColor: string
  clip: Plane[] | null
  outlineClip: Plane[] | null
}

export default function PostFX({ outline, outlineColor, clip, outlineClip }: Props) {
  const { gl, scene, camera, size } = useThree()

  const composer = useMemo(() => {
    const c = new EffectComposer(gl)
    c.setPixelRatio(gl.getPixelRatio())
    c.setSize(size.width, size.height)
    return c
  }, [gl])

  const ao = useMemo(() => {
    const p = new GTAOPass(scene, camera, size.width / 2, size.height / 2)
    const internal = p as unknown as Record<string, unknown>
    const key = ["overrideVisibility", "_overrideVisibility"].find((k) => typeof internal[k] === "function")
    if (key) {
      const original = (internal[key] as () => void).bind(p)
      internal[key] = () => {
        original()
        scene.traverse((o) => {
          if (o.userData?.noAO) o.visible = false
        })
      }
    }
    return p
  }, [scene, camera])

  const outlinePass = useMemo(() => {
    const o = new OutlinePass(new Vector2(size.width, size.height), scene, camera)
    o.edgeStrength = 4
    o.edgeGlow = 0
    o.edgeThickness = 1
    o.pulsePeriod = 0
    const mask = o.prepareMaskMaterial
    mask.vertexShader = mask.vertexShader
      .replace("void main() {", "#include <clipping_planes_pars_vertex>\nvoid main() {")
      .replace("#include <project_vertex>", "#include <project_vertex>\n#include <clipping_planes_vertex>")
    mask.fragmentShader = mask.fragmentShader.replace(
      "void main() {",
      "#include <clipping_planes_pars_fragment>\nvoid main() {\n#include <clipping_planes_fragment>"
    )
    mask.clipping = true
    mask.needsUpdate = true
    return o
  }, [scene, camera])

  useEffect(() => {
    const render = new RenderPass(scene, camera)
    const output = new OutputPass()
    composer.addPass(render)
    composer.addPass(ao)
    composer.addPass(outlinePass)
    composer.addPass(output)
    return () => {
      composer.removePass(render)
      composer.removePass(ao)
      composer.removePass(outlinePass)
      composer.removePass(output)
      ao.dispose()
      outlinePass.dispose()
      render.dispose()
      output.dispose()
      composer.dispose()
    }
  }, [composer, ao, outlinePass, scene, camera])

  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio())
    composer.setSize(size.width, size.height)
    ao.setSize(size.width / 2, size.height / 2)
    outlinePass.setSize(size.width, size.height)
  }, [composer, ao, outlinePass, gl, size.width, size.height])

  useEffect(() => {
    ao.output = GTAOPass.OUTPUT.Default
    ao.blendIntensity = AO.blendIntensity
    ao.updateGtaoMaterial({
      radius: AO.radius,
      distanceExponent: AO.distanceExponent,
      thickness: AO.thickness,
      distanceFallOff: AO.distanceFallOff,
      scale: AO.scale,
      samples: AO.samples,
      screenSpaceRadius: AO.screenSpaceRadius,
    })
    const denoise = ao as unknown as { pdRings: number; pdRadiusExponent: number; pdSamples: number }
    denoise.pdRings = AO.rings
    denoise.pdRadiusExponent = AO.radiusExponent
    denoise.pdSamples = AO.pdSamples
    ao.updatePdMaterial({
      lumaPhi: AO.lumaPhi,
      depthPhi: AO.depthPhi,
      normalPhi: AO.normalPhi,
      radius: AO.pdRadius,
      rings: AO.rings,
      samples: AO.pdSamples,
      radiusExponent: AO.radiusExponent,
    })
  }, [ao])

  useEffect(() => {
    if (!clip?.length) return
    const normal = ao.normalMaterial
    const planes = normal.clippingPlanes
    const side = normal.side
    normal.clippingPlanes = clip
    normal.side = DoubleSide
    normal.needsUpdate = true
    return () => {
      normal.clippingPlanes = planes
      normal.side = side
      normal.needsUpdate = true
    }
  }, [ao, clip])

  useEffect(() => {
    if (!outlineClip?.length) return
    const mask = outlinePass.prepareMaskMaterial
    const depth = outlinePass.depthMaterial
    mask.clippingPlanes = outlineClip
    if (clip?.length) depth.clippingPlanes = clip
    mask.needsUpdate = true
    depth.needsUpdate = true
    return () => {
      mask.clippingPlanes = null
      depth.clippingPlanes = null
      mask.needsUpdate = true
      depth.needsUpdate = true
    }
  }, [outlinePass, outlineClip, clip])

  useEffect(() => {
    outlinePass.selectedObjects = outline
    outlinePass.enabled = outline.length > 0
    outlinePass.visibleEdgeColor.set(outlineColor)
    outlinePass.hiddenEdgeColor.set(outlineColor)
  }, [outlinePass, outline, outlineColor])

  const warmEffects = usePreload((s) => s.warmEffects)
  const warmFrames = useRef(0)
  const outlineNow = useRef(outline)
  outlineNow.current = outline

  useFrame(() => {
    if (!warmEffects) return
    let part: Object3D | null = null
    scene.traverse((o) => {
      if (!part && (o as { isMesh?: boolean }).isMesh && o.userData?.part) part = o
    })
    if (!part || warmFrames.current >= 3) {
      warmFrames.current = 0
      outlinePass.selectedObjects = outlineNow.current
      outlinePass.enabled = outlineNow.current.length > 0
      usePreload.getState().effectsWarmed()
      return
    }
    warmFrames.current++
    outlinePass.selectedObjects = [part]
    outlinePass.enabled = true
  })

  useFrame(() => composer.render(), 1)

  return null
}
