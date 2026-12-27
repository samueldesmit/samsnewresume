import { Color, DoubleSide, MeshBasicMaterial, ShaderMaterial } from 'three'

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float clouds(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.2; }
`

// Surfaces, worked out from the position in the world. Each sets the colour
// (diffuseColor), how rough it is (wear) and a height for the relief (relief).
const SURFACES = {
  brick: /* glsl */ `
    vec2 b = vWorld.xy / vec2(0.44, 0.13);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    float h = hash(floor(b));
    vec2 f = abs(fract(b) - 0.5);
    float joint = max(smoothstep(0.46, 0.485, f.x), smoothstep(0.4, 0.45, f.y));
    float grit = noise(vWorld.xy * 38.0);
    diffuseColor.rgb *= 0.62 + 0.6 * h + 0.22 * grit;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.21, 0.19), joint * 0.7);
    diffuseColor.rgb *= 0.7 + 0.5 * clouds(vWorld.xy * 0.7);
    relief = (1.0 - joint) * 0.012 + grit * 0.003;
    wear = 0.78 + joint * 0.15 - 0.3 * clouds(vWorld.xy * 1.3);
  `,
  wood: /* glsl */ `
    vec3 q = vWorld;
    float along = abs(vNormal.y) > 0.5 ? q.x : q.y;
    float grain = noise(vec2((q.x + q.z) * 34.0 + noise(q.xy * 3.0) * 3.0, q.y * 2.2 + along * 0.4));
    float fine = noise(vec2((q.x + q.z) * 140.0, q.y * 7.0));
    diffuseColor.rgb *= 0.72 + 0.4 * grain + 0.18 * fine;
    wear = 0.42 + 0.25 * grain;
    relief = fine * 0.0006;
  `,
  paint: /* glsl */ `
    float drip = noise(vec2(vWorld.x * 9.0, vWorld.y * 1.2));
    diffuseColor.rgb *= 0.9 + 0.18 * drip;
    wear = 0.2 + 0.22 * drip;
    relief = noise(vWorld.xy * 26.0) * 0.0008;
  `,
  plaster: /* glsl */ `
    diffuseColor.rgb *= 0.9 + 0.16 * clouds(vWorld.xy * 1.4 + vWorld.z);
    relief = clouds((vWorld.xy + vWorld.z) * 9.0) * 0.004;
    wear = 0.9;
  `,
  tile: /* glsl */ `
    float smear = clouds(vWorld.xz * 2.2);
    diffuseColor.rgb *= 0.86 + 0.2 * clouds(vWorld.xz * 5.0);
    wear = 0.12 + 0.3 * smear;
  `,
  paving: /* glsl */ `
    vec2 b = vWorld.xz / vec2(0.6, 0.6);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    float h = hash(floor(b));
    vec2 f = abs(fract(b) - 0.5);
    float joint = max(smoothstep(0.475, 0.49, f.x), smoothstep(0.475, 0.49, f.y));
    float wetness = smoothstep(0.35, 0.65, clouds(vWorld.xz * 1.1));
    diffuseColor.rgb *= (0.7 + 0.35 * h + 0.15 * noise(vWorld.xz * 40.0)) * mix(1.0, 0.5, wetness) * (1.0 - joint * 0.6);
    wear = mix(0.62, 0.16, wetness);
    relief = (1.0 - joint) * 0.006 + noise(vWorld.xz * 60.0) * 0.001 * (1.0 - wetness);
    shine = wetness * 0.55 * (1.0 - joint);
  `,
  wet: /* glsl */ `
    float puddle = smoothstep(0.42, 0.62, clouds(vWorld.xz * vec2(0.45, 0.8) + 4.0));
    float grit = noise(vWorld.xz * 70.0) * 0.6 + noise(vWorld.xz * 24.0) * 0.4;
    diffuseColor.rgb *= mix(0.6 + 0.8 * grit, 0.35, puddle);
    wear = mix(0.5, 0.08, puddle);
    relief = grit * 0.004 * (1.0 - puddle);
    shine = mix(0.42, 0.95, puddle);
  `,
}
SURFACES.far = SURFACES.brick

// Rings where drops land, as a small tilt of the water.
const RINGS = /* glsl */ `
  vec2 rings(vec2 p) {
    vec2 tilt = vec2(0.0);
    for (int k = 0; k < 2; k++) {
      vec2 q = p * (2.4 + float(k) * 1.3) + float(k) * 17.0;
      vec2 cell = floor(q);
      float r = hash(cell);
      float t = fract(uTime * (0.55 + 0.3 * r) + r * 9.0);
      vec2 o = fract(q) - 0.5 - (vec2(hash(cell + 3.0), hash(cell + 8.0)) - 0.5) * 0.5;
      float d = length(o);
      float wave = sin((d - t * 0.42) * 62.0) * smoothstep(0.07, 0.0, abs(d - t * 0.42)) * (1.0 - t);
      tilt += normalize(o + 1e-4) * wave;
    }
    return tilt;
  }
`

const REFLECT = /* glsl */ `
  vec2 s = gl_FragCoord.xy / uSize;
  float away = clamp(vViewPosition.z / 16.0, 0.2, 1.0);
  vec2 sway = rings(vWorld.xz) * 0.02 / away * step(0.02, shine) + (noise(vWorld.xz * vec2(9.0, 3.0) + uTime * 0.5) - 0.5) * 0.012 * vec2(1.0, 2.0);
  vec2 m = vec2(s.x, 1.0 - s.y) + sway;
  // Rough asphalt smears the lights out towards you.
  vec3 mirror = vec3(0.0);
  float blur = mix(0.05, 0.006, smoothstep(0.4, 0.95, shine));
  float jitter = hash(gl_FragCoord.xy + fract(uTime)) - 0.5;
  for (int k = 0; k < 6; k++) {
    float o = (float(k) - 2.5 + jitter) / 3.0;
    mirror += min(texture2D(tMirror, m + vec2(o * blur * 0.16, o * blur)).rgb, vec3(6.0));
  }
  mirror /= 6.0;
  float look = 0.25 + 0.75 * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.0);
  outgoingLight += mirror * shine * look * 1.25;
`

export const SURFACE_OF = {
  brick: 'brick', bricklight: 'brick', brickdark: 'brick', wood: 'wood', woodlight: 'wood', wooddark: 'wood',
  paint: 'paint', blue: 'paint', red: 'paint', plaster: 'plaster', wall: 'plaster', tile: 'tile', tilelight: 'tile', paving: 'paving', wet: 'wet',
}

// Adds a surface, and for the street the mirror image, to a standard material.
export function dress(material, surface, water) {
  if (!surface) return material
  const mirrors = surface === 'wet' || surface === 'paving'
  material.customProgramCacheKey = () => `shop-${surface}`
  material.onBeforeCompile = (shader) => {
    if (mirrors) Object.assign(shader.uniforms, water)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'varying vec3 vWorld;\n#include <common>')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${NOISE}${mirrors ? `uniform sampler2D tMirror; uniform vec2 uSize; uniform float uTime;\n${RINGS}` : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat wear = roughness, relief = 0.0, shine = 0.0;\n${SURFACES[surface]}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(wear, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
        float det = dot(dx, r1);
        float fade = smoothstep(26.0, 4.0, vViewPosition.z);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2) * fade);
      `)
      .replace('#include <opaque_fragment>', `${mirrors ? REFLECT : ''}\n#include <opaque_fragment>`)
  }
  return material
}

export const createGlow = (color) => new MeshBasicMaterial({ color, side: DoubleSide, fog: false })

// Low clouds over a town at night, a little lighter near the roofs.
export const createSky = () =>
  new ShaderMaterial({
    side: DoubleSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uTop: { value: new Color('#16293a') }, uLow: { value: new Color('#6d8ea8') } },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTop, uLow;
      varying vec3 vP;
      ${NOISE}
      void main() {
        vec3 d = normalize(vP);
        vec2 p = d.xz / (abs(d.y) + 0.25);
        float c = clouds(p * 1.7 + uTime * 0.012) * 0.65 + clouds(p * 4.0 - uTime * 0.008) * 0.35;
        vec3 sky = mix(uLow, uTop, smoothstep(-0.02, 0.62, d.y));
        gl_FragColor = vec4(sky * (0.45 + 1.0 * c), 1.0);
      }
    `,
  })

// A photo hanging from the ceiling. It bends a little with the walking speed.
export function createPhoto(texture) {
  const material = new MeshBasicMaterial({ map: texture, color: 0xe6e2dc, side: DoubleSide, fog: false })
  const bend = { value: 0 }
  material.userData.bend = bend
  material.customProgramCacheKey = () => 'shop-photo'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBend = bend
    shader.vertexShader = `uniform float uBend;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.z += sin(uv.y * 3.14159) * uBend + cos((uv.x - 0.5) * 3.14159) * uBend * 0.5;',
    )
  }
  return material
}
