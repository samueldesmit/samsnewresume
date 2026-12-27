import { Color, MeshLambertMaterial, MeshPhongMaterial, ShaderMaterial, DoubleSide } from 'three'

// Every material in the scene writes two images: its light, and its world
// normal plus distance. The print pass needs the second one for the outlines
// and for the direction of the engraving.
const INFO = 'layout(location = 1) out highp vec4 gInfo;\n'

const PATTERNS = {
  // Bricks and cobbles, each stone a little lighter or darker than the next.
  brick: /* glsl */ `
    vec2 b = vec2(vWorld.x, vWorld.y) / vec2(0.46, 0.15);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    float h = fract(sin(dot(floor(b), vec2(12.9898, 78.233))) * 43758.5453);
    vec2 f = abs(fract(b) - 0.5);
    float joint = max(smoothstep(0.455, 0.475, f.x), smoothstep(0.38, 0.44, f.y));
    diffuseColor.rgb *= mix(0.72 + 0.75 * h * h, 0.45, joint * step(0.35, h));
  `,
  wet: /* glsl */ `
    vec2 b = vec2(vWorld.x, vWorld.z) / vec2(0.52, 0.27);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    float h = fract(sin(dot(floor(b), vec2(12.9898, 78.233))) * 43758.5453);
    vec2 f = abs(fract(b) - 0.5);
    float joint = max(smoothstep(0.43, 0.48, f.x), smoothstep(0.38, 0.46, f.y)) * smoothstep(17.0, 7.0, vWorld.z);
    diffuseColor.rgb *= mix(0.7 + 0.6 * h, 0.3, joint);
  `,
}

// The street mirrors the shop; the picture is stretched and broken by the rain.
const REFLECTION = /* glsl */ `
  vec2 s = gl_FragCoord.xy / uSize;
  float wave = sin(vWorld.z * 9.0 + uTime * 1.4 + sin(vWorld.x * 2.3) * 1.5) * 0.5 + sin(vWorld.z * 23.0 - uTime * 2.1 + vWorld.x * 5.0) * 0.3;
  vec2 m = vec2(s.x + wave * 0.0045 + (h - 0.5) * 0.012, 1.0 - s.y + (h - 0.5) * 0.02);
  vec3 mirror = texture2D(tMirror, m).rgb;
  float puddle = smoothstep(-0.5, 0.9, sin(vWorld.x * 0.55 + 1.3) + sin(vWorld.z * 0.8 + vWorld.x * 0.3));
  outgoingLight = outgoingLight * 0.5 + mirror * (0.6 + 0.5 * puddle) * (1.0 - joint * 0.7);
`

export function createTone({ value = 0.5, pattern, shine, uniforms, ...rest }) {
  const Material = shine ? MeshPhongMaterial : MeshLambertMaterial
  const material = new Material({ color: new Color(value, value, value), side: DoubleSide, ...(shine && { specular: 0xffffff, shininess: shine }), ...rest })
  material.customProgramCacheKey = () => `ink-${pattern || ''}`
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    if (pattern) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', 'varying vec3 vWorld;\n#include <common>')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `${INFO}${pattern ? 'varying vec3 vWorld;\n' : ''}${pattern === 'wet' ? 'uniform sampler2D tMirror; uniform vec2 uSize; uniform float uTime;\n' : ''}#include <common>`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${PATTERNS[pattern] || ''}`)
      .replace('#include <opaque_fragment>', `${pattern === 'wet' ? REFLECTION : ''}\n#include <opaque_fragment>\ngInfo = vec4(normalize((vec4(normal, 0.0) * viewMatrix).xyz), vViewPosition.z);`)
  }
  return material
}

const VERTEX = /* glsl */ `
  uniform float uBend;
  varying vec2 vUv;
  varying vec3 vN;
  varying float vDepth;
  void main() {
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    vec3 p = position;
    p.z += sin(uv.y * 3.14159) * uBend + cos((uv.x - 0.5) * 3.14159) * uBend * 0.5;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

// One flat tone: the lamps, the moon and, with a fragment of its own, the sky.
export const createFlat = (color, body = 'vec3 c = uColor;') =>
  new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uColor: { value: color }, uBend: { value: 0 } },
    vertexShader: VERTEX,
    fragmentShader: `${INFO}uniform vec3 uColor; varying vec2 vUv; varying vec3 vN; varying float vDepth;
      void main() { ${body} gl_FragColor = vec4(c, 1.0); gInfo = vec4(vN, vDepth); }`,
  })

// A photo hanging from the ceiling. It bends a little with the walking speed
// and keeps its own colours (alpha 0).
export const createCardMaterial = (texture, ratio) =>
  new ShaderMaterial({
    side: DoubleSide,
    uniforms: { tMap: { value: texture }, uRatio: { value: ratio }, uBend: { value: 0 } },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `${INFO}
      uniform sampler2D tMap;
      uniform float uRatio;
      varying vec2 vUv;
      varying vec3 vN;
      varying float vDepth;
      void main() {
        vec2 s = vec2(min(1.0, 1.3333 / uRatio), min(1.0, uRatio / 1.3333));
        gl_FragColor = vec4(texture2D(tMap, (vUv - 0.5) * s + 0.5).rgb, 0.0);
        gInfo = vec4(vN, vDepth);
      }
    `,
  })

// Prints the scene in three inks: tone becomes the thickness of engraved lines,
// lamp light turns the paper yellow, outlines are inked, and in the black parts
// they are cut out again, like a woodcut.
export const createPrintMaterial = () =>
  new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: null },
      tInfo: { value: null },
      uTexel: { value: [1, 1] },
      uSize: { value: [1, 1] },
      uDpr: { value: 1 },
      uLine: { value: 5 },
      uFocal: { value: 1 },
      uTime: { value: 0 },
      uRain: { value: 0 },
      uInk: { value: new Color().setStyle('#3f0713', '') },
      uPaper: { value: new Color().setStyle('#b9d1f6', '') },
      uLamp: { value: new Color().setStyle('#ffc935', '') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tScene, tInfo;
      uniform vec2 uTexel, uSize;
      uniform float uLine, uDpr, uFocal, uTime, uRain;
      uniform vec3 uInk, uPaper, uLamp;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

      // A set of parallel lines; amount 0 is empty, 1 is solid.
      float lines(vec2 p, float angle, float spacing, float amount) {
        vec2 dir = vec2(cos(angle), sin(angle));
        float d = abs(fract(dot(p, dir) / spacing) - 0.5) * 2.0;
        float aa = 1.5 / spacing;
        return smoothstep(-aa, aa, amount * (1.0 + 2.0 * aa) - aa - d);
      }

      // Inverse distance is linear over a flat surface, so a pair of opposite
      // samples only differs from the middle in a corner or at an edge.
      float hollow(float i, vec2 o) {
        float a = 1.0 / texture2D(tInfo, vUv + o).w;
        float b = 1.0 / texture2D(tInfo, vUv - o).w;
        a = (a - i) / (i * i);
        b = (b - i) / (i * i);
        // Things far in front do not shade what is behind them.
        return max(0.0, a + b) * step(abs(a), 0.32) * step(abs(b), 0.32);
      }

      float rain(vec2 p, float scale, float speed, float seed) {
        p.x += p.y * 0.13;
        vec2 cell = vec2(floor(p.x / (13.0 * scale)), 0.0);
        float r = hash(cell + seed);
        float y = p.y / (190.0 * scale) + uTime * speed * (0.85 + 0.3 * r) + r * 17.0;
        float on = step(0.72, hash(vec2(cell.x, floor(y)) + seed));
        float x = abs(fract(p.x / (13.0 * scale)) - 0.5) * 13.0 * scale;
        float len = fract(y);
        return on * smoothstep(0.9 * scale, 0.25 * scale, x) * step(len, 0.26);
      }

      void main() {
        vec4 c = texture2D(tScene, vUv);
        vec4 g = texture2D(tInfo, vUv);
        float t = pow(clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0), 0.4545);
        float inv = 1.0 / max(g.w, 0.01);

        // Shade in corners and under things.
        float radius = uFocal * inv * 0.16;
        float ao = 0.0;
        for (int k = 0; k < 4; k++) {
          float a = 0.39 + float(k) * 0.7854;
          vec2 o = vec2(cos(a), sin(a)) * vec2(uSize.y / uSize.x, 1.0) * clamp(radius, 0.004, 0.09);
          ao += hollow(inv, o) + hollow(inv, o * 0.4) * 1.6;
        }
        t *= 1.0 - clamp(ao * 0.6, 0.0, 0.38);

        // Outlines from depth and normals.
        vec2 e = uTexel * max(1.0, uDpr * 0.8);
        vec4 r = texture2D(tInfo, vUv + vec2(e.x, 0.0)), l = texture2D(tInfo, vUv - vec2(e.x, 0.0));
        vec4 u = texture2D(tInfo, vUv + vec2(0.0, e.y)), d = texture2D(tInfo, vUv - vec2(0.0, e.y));
        float bend = abs(1.0 / r.w + 1.0 / l.w - 2.0 * inv) + abs(1.0 / u.w + 1.0 / d.w - 2.0 * inv);
        float crease = (1.0 - dot(r.xyz, l.xyz)) + (1.0 - dot(u.xyz, d.xyz));
        float far = smoothstep(34.0, 14.0, g.w);
        float edge = max(smoothstep(0.012, 0.035, bend / inv), smoothstep(0.35, 0.8, crease)) * far;

        // The engraving follows the surface: level on floors, steep on side walls.
        vec3 n = abs(g.xyz);
        float angle = n.y > max(n.x, n.z) ? 1.5708 : (n.x > n.z ? 0.42 : 1.2);
        float dark = 1.0 - t;
        vec2 p = gl_FragCoord.xy;
        float ink = lines(p, angle, uLine, smoothstep(0.1, 0.84, dark));
        ink = max(ink, lines(p, angle - 1.15, uLine, smoothstep(0.5, 0.98, dark)));

        float black = smoothstep(0.72, 0.86, dark);
        ink = mix(max(ink, edge), ink * (1.0 - edge * 0.85), black);

        float warm = smoothstep(0.12, 0.6, (c.r - c.b) / max(c.r, 0.02));
        vec3 paper = mix(uPaper, uLamp, warm);
        vec3 printed = mix(paper, uInk, ink);

        vec2 q = p / uDpr;
        float drops = max(rain(q, 1.0, 2.6, 3.1), rain(q * 1.0 + 40.0, 1.7, 2.1, 9.7));
        printed = mix(printed, uPaper, drops * uRain * 0.85);

        gl_FragColor = vec4(mix(c.rgb, printed, smoothstep(0.0, 1.0, c.a)), 1.0);
      }
    `,
  })
