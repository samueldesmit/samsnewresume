import { CanvasTexture, Color, DoubleSide, MeshBasicMaterial, MeshLambertMaterial, ShaderMaterial } from 'three'

// Flat paint colours, by the material names in the model.
const PAINTS = {
  paint: '#16877f', cream: '#fff1d6', red: '#f23d2b', brick: '#cf6248', bricklight: '#ecd2ab', brickdark: '#97596a',
  stone: '#d5cbd8', stonelight: '#fbf3e8', pane: '#6fa3e6', blue: '#3a6fd6', paving: '#cdbfca', wet: '#5a639c',
  iron: '#3b3f66', steel: '#b4c2dc', rubber: '#34335a', leather: '#a9583a', ochre: '#f6b63c', terra: '#e8744c',
  leaf: '#4bb25c', sage: '#8fd0a5', wood: '#cf874c', woodlight: '#efb56c', wooddark: '#84503f', plaster: '#ffe9c6',
  wall: '#46b3a3', tile: '#3d4a86', tilelight: '#fff0d4', marble: '#fff3e0', card: '#ecbd82', enamel: '#fbfdff',
  brass: '#f7bd35', sign: '#ffffff',
}

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float clouds(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.2; }
`

// The painted sky, by direction. Mirrored sideways, so it has no seam.
const SKY = /* glsl */ `
  uniform sampler2D tSky;
  vec3 skyAt(vec3 d) {
    float side = atan(d.x, -d.z) / 1.62 + 0.49 + uTime * 0.0006;
    float up = asin(clamp(d.y, -1.0, 1.0)) / 1.02 + 0.2;
    return textureLod(tSky, vec2(side, clamp(up, 0.01, 0.99)), 0.0).rgb;
  }
`

// What the brush adds to a surface: a few bricks, a few strokes of grain.
const BRUSH = {
  brick: /* glsl */ `
    vec2 b = p.xy / vec2(0.44, 0.13);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    float h = hash(floor(b));
    vec2 f = abs(fract(b) - 0.5);
    float joint = max(smoothstep(0.465, 0.485, f.x), smoothstep(0.42, 0.46, f.y));
    float drawn = smoothstep(0.42, 0.56, clouds(p.xy * 0.75 + 3.0));
    paint = mix(paint, paint * vec3(1.16, 1.1, 1.02), step(0.8, h) * drawn);
    paint = mix(paint, paint * vec3(0.84, 0.78, 0.92), step(h, 0.22) * drawn);
    paint = mix(paint, paint * vec3(0.8, 0.72, 0.86), joint * (0.3 + 0.7 * drawn));
  `,
  wood: /* glsl */ `
    float run = p.x + p.z;
    float g = noise(vec2(run * 30.0 + noise(p.xy * 2.6) * 3.4, p.y * 1.6));
    paint = mix(paint, paint * vec3(0.84, 0.76, 0.78), smoothstep(0.6, 0.66, g));
    paint = mix(paint, paint * vec3(1.08, 1.06, 0.98), smoothstep(0.3, 0.24, g));
  `,
  paving: /* glsl */ `
    vec2 b = p.xz / 0.6;
    b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 f = abs(fract(b) - 0.5);
    float joint = max(smoothstep(0.475, 0.488, f.x), smoothstep(0.475, 0.488, f.y));
    paint *= 0.92 + 0.14 * step(0.5, hash(floor(b)));
    paint = mix(paint, paint * vec3(0.7, 0.66, 0.84), joint);
    shine = smoothstep(0.56, 0.6, clouds(p.xz * 1.1)) * 0.6;
  `,
  wet: /* glsl */ `
    float pool = clouds(p.xz * vec2(0.4, 0.75) + 4.0);
    paint *= 0.94 + 0.1 * step(0.5, noise(p.xz * vec2(3.0, 9.0)));
    shine = mix(0.46, 0.96, smoothstep(0.42, 0.47, pool));
    float rim = smoothstep(0.012, 0.0, abs(pool - 0.445));
  `,
}
const BRUSH_OF = { brick: 'brick', bricklight: 'brick', brickdark: 'brick', wood: 'wood', woodlight: 'wood', wooddark: 'wood', paving: 'paving', wet: 'wet' }

// Rings where drops land: a thin white line and a small tilt of the mirror.
const WATER = /* glsl */ `
  uniform sampler2D tMirror;
  uniform vec2 uSize;
  vec3 rings(vec2 p) {
    vec3 sum = vec3(0.0);
    for (int k = 0; k < 2; k++) {
      vec2 q = p * (1.7 + float(k) * 1.1) + float(k) * 17.0;
      vec2 cell = floor(q);
      float r = hash(cell);
      float t = fract(uTime * (0.5 + 0.3 * r) + r * 9.0);
      vec2 o = fract(q) - 0.5 - (vec2(hash(cell + 3.0), hash(cell + 8.0)) - 0.5) * 0.4;
      float d = length(o);
      float line = smoothstep(0.028, 0.012, abs(d - t * 0.34)) * (1.0 - t) * step(0.35, r);
      sum += vec3(normalize(o + 1e-4) * line, line);
    }
    return sum;
  }
`
const MIRROR = /* glsl */ `
  float away = clamp(vViewPosition.z / 12.0, 0.25, 1.0);
  vec3 ring = rings(p.xz) * step(0.05, shine);
  float wave = sin(p.z * 9.0 + sin(p.x * 1.6 + uTime * 0.8) * 1.6 + uTime * 1.2) * 0.5 + (noise(p.xz * vec2(2.0, 11.0) + uTime * 0.4) - 0.5) * 1.6;
  vec2 m = gl_FragCoord.xy / uSize;
  m = vec2(m.x, 1.0 - m.y) + vec2(wave * 0.004, wave * 0.003) + ring.xy * 0.02 / away;
  vec3 seen = texture2D(tMirror, m).rgb;
  c = mix(c, seen * vec3(0.86, 0.88, 1.0), shine);
  c += ring.z * 0.4 * smoothstep(0.1, 0.6, shine);
`

let count = 0

// One cel painted material: a lit tone, a shadow tone, and the lamps in steps.
// The alpha channel carries a code for depth, direction and material; the last
// pass draws ink where that code jumps.
export function createToon(name, shared, bake, own = {}, map = null) {
  const brush = BRUSH_OF[name]
  const water = brush === 'wet' || brush === 'paving'
  const metal = name === 'brass' || name === 'steel'
  const pane = name === 'pane'
  const material = new MeshLambertMaterial({ color: PAINTS[name] ?? '#ffffff', side: DoubleSide, map, lightMap: bake?.map ?? null, aoMap: bake?.shade ?? null })
  const uniforms = { uId: { value: (++count * 0.381966) % 1 }, uGain: { value: bake?.gain ?? 0 }, uSelf: { value: 0 }, uGlow: { value: new Color(1.0, 0.9, 0.64) }, uIndoor: { value: bake?.indoor ? 1 : 0 }, ...own }
  material.userData.uniforms = uniforms
  material.customProgramCacheKey = () => `cel-${brush}-${metal}-${pane}`
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, shared)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'varying vec3 vWorld;\n#include <common>')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\nuniform vec3 uGlow;\nuniform float uId, uGain, uSelf, uIndoor, uLamps, uTime;\n${NOISE}${SKY}${water ? WATER : ''}`)
      .replace('#include <lights_fragment_begin>', 'vec3 kept = diffuseColor.rgb;\nmaterial.diffuseColor = vec3(1.0);\n#include <lights_fragment_begin>')
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 p = vWorld;
        vec3 N = inverseTransformDirection(normal, viewMatrix);
        vec3 V = normalize(cameraPosition - p);
        vec3 paint = kept;
        float shine = 0.0;
        ${brush ? BRUSH[brush] : ''}
        // Watercolour: large soft patches, never flat plastic.
        paint *= 0.93 + 0.14 * clouds((p.xy + p.z * 0.7) * 1.3);

        float sun = smoothstep(0.16, 0.24, reflectedLight.directDiffuse.g * PI);
        vec3 shade = paint * mix(vec3(0.50, 0.50, 0.86), vec3(0.62, 0.58, 0.88), 0.5 + 0.5 * N.y);
        vec3 bright = paint * vec3(1.12, 1.0, 0.86);
        #ifdef USE_LIGHTMAP
          float lamp = texture2D(lightMap, vLightMapUv).g * uGain * uLamps;
          float steps = smoothstep(0.10, 0.17, lamp) * 0.34 + smoothstep(0.34, 0.42, lamp) * 0.33 + smoothstep(0.85, 0.95, lamp) * 0.33;
          vec3 room = paint * mix(vec3(0.46, 0.39, 0.64), vec3(1.16, 1.02, 0.76), steps);
          room *= mix(vec3(0.72, 0.62, 0.82), vec3(1.0), smoothstep(0.25, 0.6, texture2D(aoMap, vAoMapUv).r));
          shade = mix(shade + paint * steps * vec3(0.55, 0.36, 0.12), room, uIndoor);
        #else
          shade = mix(shade, paint * mix(vec3(0.62, 0.5, 0.72), vec3(1.06, 0.97, 0.84), smoothstep(0.2, 0.26, dot(N, vec3(0.3, 0.74, 0.6)))), uIndoor);
        #endif
        vec3 c = mix(shade, bright, sun);
        ${metal ? /* glsl */ `
          vec3 R = reflect(-V, N);
          float s = R.y + 0.25 * R.x;
          c = paint * mix(vec3(0.42, 0.28, 0.42), vec3(0.86, 0.72, 0.62), smoothstep(-0.35, -0.3, s));
          c = mix(c, paint * vec3(1.12, 1.04, 0.9), smoothstep(0.2, 0.25, s));
          c = mix(c, vec3(1.25, 1.18, 1.0), smoothstep(0.93, 0.945, dot(R, normalize(vec3(0.45, 0.8, 0.5)))));
        ` : ''}
        ${pane ? /* glsl */ `
          vec3 R = reflect(-V, N);
          c = skyAt(normalize(R + vec3(0.0, 0.22, 0.0))) * mix(vec3(0.62, 0.68, 0.92), vec3(0.95), sun);
          float glint = fract((p.x + p.y * 0.55) * 0.9);
          c = mix(c, vec3(1.0), 0.28 * step(0.36, glint) * step(glint, 0.5) + 0.2 * step(0.55, glint) * step(glint, 0.585));
        ` : ''}
        ${water ? MIRROR : ''}
        // A warm rim against the light.
        float rim2 = pow(1.0 - max(dot(N, V), 0.0), 4.0) * smoothstep(0.2, 0.7, N.y * 0.5 + N.x * 0.7);
        c += paint * rim2 * 0.35 * (1.0 - uIndoor);
        c = mix(c, mix(vec3(1.0, 0.80, 0.42), uGlow, max(uIndoor, smoothstep(0.5, 0.9, N.z))) * 0.97, uSelf);
        float code = 1.4 / vViewPosition.z + dot(N, vec3(0.31, 0.17, 0.23)) + uId * 0.6;
        gl_FragColor = vec4(c, code);
      `)
  }
  return material
}

export const createGlow = (color) => new MeshBasicMaterial({ color, side: DoubleSide, fog: false })

export const createSky = (shared) =>
  new ShaderMaterial({
    side: DoubleSide,
    depthWrite: false,
    uniforms: shared,
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime;\nvarying vec3 vP;\n${SKY}\nvoid main() { gl_FragColor = vec4(skyAt(normalize(vP)), 0.0); }`,
  })

// Shop windows: two slanted strokes of light over what is inside.
export const createGlass = () =>
  new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        float s = fract((vP.x + vP.y * 0.6 - cameraPosition.x * 0.12) * 0.42);
        float stroke = step(0.3, s) * step(s, 0.42) + 0.7 * step(0.46, s) * step(s, 0.49);
        gl_FragColor = vec4(vec3(0.93, 0.97, 1.0), 0.04 + stroke * 0.17);
      }
    `,
  })

// The name of a shop, set as large as the photo allows.
function setName(name) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 768
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const words = name.split(' ')
  let size = 210
  let lines
  do {
    size -= 6
    c.font = `900 expanded ${size}px Anybody, sans-serif`
    lines = words.reduce((all, word) => {
      const longer = `${all.at(-1)} ${word}`.trim()
      return c.measureText(longer).width < 900 ? [...all.slice(0, -1), longer] : [...all, word]
    }, [''])
  } while (size > 50 && (lines.length * size > 620 || lines.some((l) => c.measureText(l).width > 900)))
  lines.filter(Boolean).forEach((l, i, all) => c.fillText(l, 512, 384 + (i - (all.length - 1) / 2) * size))
  const texture = new CanvasTexture(canvas)
  texture.anisotropy = 8
  return texture
}

// A photo hanging from the ceiling. It bends a little with the walking speed,
// and shows the name of the shop when you point at it.
export function createPhoto(texture, name) {
  const material = new MeshBasicMaterial({ map: texture, side: DoubleSide, fog: false })
  const bend = { value: 0 }
  const hover = { value: 0 }
  const label = { value: setName(name) }
  Object.assign(material.userData, { bend, hover, label })
  material.customProgramCacheKey = () => 'shop-photo'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uBend: bend, uHover: hover, tName: label })
    shader.vertexShader = `uniform float uBend;\nvarying vec2 vCard;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvCard = uv;\ntransformed.z += sin(uv.y * 3.14159) * uBend + cos((uv.x - 0.5) * 3.14159) * uBend * 0.5;',
    )
    shader.fragmentShader = `uniform float uHover;\nuniform sampler2D tName;\nvarying vec2 vCard;\n${shader.fragmentShader}`.replace('#include <map_fragment>', /* glsl */ `
      #include <map_fragment>
      // An ink wash with a scalloped edge rises over the photo.
      float edge = uHover * 1.1 - 0.05 * (1.0 - abs(sin(vCard.x * 3.14159 * 9.0)));
      float wash = smoothstep(edge + 0.004, edge - 0.004, vCard.y) * step(0.001, uHover);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.2, 0.16, 0.42) + vec3(0.012, 0.012, 0.07), wash);
      float word = texture2D(tName, vCard - vec2(0.0, (uHover - 1.0) * 0.12)).a * wash;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.87, 0.77), word);
    `)
  }
  return material
}
