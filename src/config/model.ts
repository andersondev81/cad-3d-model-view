export type Vec3 = [number, number, number]

export type CameraShot = { position: Vec3; target: Vec3 }

export type PartShot = CameraShot | { phi: number; theta: number; margin?: number }

export type PartConfig = {
  name: string
  file: string
  materials: string[]
}

export type MaterialMaps = {
  color: string
  metalness: string
  roughness: string
  normal: string
  emissive?: string
  alpha?: boolean
}

export const MODEL = {
  id: "mclaren-mp4-5",
  title: "McLaren MP4/5",
}

export const PARTS: PartConfig[] = [
  { name: "Body", file: "car_body.glb", materials: ["body", "wheels", "bottom_details", "glass_details"] },
  { name: "Bodywork", file: "McLaren_mp4_5.glb", materials: ["bottom_details", "wheels"] },
  { name: "Front wheels", file: "front_wheels.glb", materials: ["wheels"] },
  { name: "Back wheels", file: "back_wheels.glb", materials: ["wheels"] },
  { name: "Front suspension", file: "front_suspension.glb", materials: ["wheels"] },
  { name: "Back suspension", file: "back_suspension.glb", materials: ["wheels", "bottom_details"] },
  { name: "Interior", file: "interior_details.glb", materials: ["interior", "glass_details"] },
  { name: "Steering wheel", file: "steering_wheel.glb", materials: ["interior"] },
  { name: "Gear switch", file: "gear_switch.glb", materials: ["interior"] },
]

export const MATERIAL_MAPS: Record<string, MaterialMaps> = {
  body: {
    color: "body_mat_BaseColor.webp",
    metalness: "body_mat_Metallic-body_mat_Roughness@channels=B.webp",
    roughness: "body_mat_Metallic-body_mat_Roughness@channels=G.webp",
    normal: "body_mat_Normal.webp",
  },
  bottom_details: {
    color: "bottom_details_mat_BaseColor.webp",
    metalness: "bottom_details_mat_Metallic-bottom_details_mat_Roughness@cha.webp",
    roughness: "bottom_details_mat_Metallic-bottom_details_mat_Roughness@cha.webp",
    normal: "bottom_details_mat_Normal.webp",
  },
  glass_details: {
    color: "glass_details_mat_BaseColor-glass_details_mat_Alpha.webp",
    metalness: "glass_details_mat_Metallic-glass_details_mat_Roughness@chann.webp",
    roughness: "glass_details_mat_Metallic-glass_details_mat_Roughness@chann.webp",
    normal: "glass_details_mat_Normal.webp",
    emissive: "glass_details_mat_Emissive.webp",
    alpha: true,
  },
  interior: {
    color: "interior_mat_BaseColor.webp",
    metalness: "interior_mat_Metallic-interior_mat_Roughness@channels=B.webp",
    roughness: "interior_mat_Metallic-interior_mat_Roughness@channels=G.webp",
    normal: "interior_mat_Normal.webp",
  },
  wheels: {
    color: "wheels_mat_BaseColor.webp",
    metalness: "wheels_mat_Metallic-wheels_mat_Roughness@channels=B.webp",
    roughness: "wheels_mat_Metallic-wheels_mat_Roughness@channels=G.webp",
    normal: "wheels_mat_Normal.webp",
  },
}

export const PART_CAMERAS: Record<string, PartShot> = {
  Body: { position: [1.571, 1.488, 1.528], target: [0.181, -0.063, 0.317] },
  Bodywork: { position: [0.043, 2.391, -0.026], target: [0.018, -0.012, -0.026] },
  "Front wheels": { position: [1.237, 0.107, 0.943], target: [0.233, -0.181, 0.669] },
  "Back wheels": { position: [1.303, 0.039, -1.326], target: [0.122, -0.145, -0.805] },
  "Front suspension": { position: [0.347, 0.727, 1.408], target: [0.023, -0.189, 0.643] },
  "Back suspension": { position: [0.198, 0.702, -0.299], target: [0.001, -0.099, -0.941] },
  Interior: { position: [0.434, 0.787, -0.11], target: [-0.005, -0.071, 0.237] },
  "Steering wheel": { position: [-0.001, 0.239, -0.006], target: [0.002, 0.047, 0.257] },
  "Gear switch": { position: [0.017, 0.241, 0.069], target: [-0.101, -0.008, 0.241] },
}

export const HOME_SHOT: CameraShot = { position: [3.6, 2.6, 3.6], target: [0, 0, 0] }

export const SCENE_SIZE = 2.6
