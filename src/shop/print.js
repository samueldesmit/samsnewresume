import { ShaderMaterial, Color } from 'three'

// Prints the scene in three inks. Tone becomes the thickness of engraved lines,
// lamp light turns the paper yellow, and pixels with alpha 0 (the photos) are
// left in their own colours.
export const createPrintMaterial = () =>
  new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: null },
      uTexel: { value: [1, 1] },
      uLine: { value: 5 },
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
      uniform sampler2D tScene;
      uniform vec2 uTexel;
      uniform float uLine;
      uniform vec3 uInk, uPaper, uLamp;
      varying vec2 vUv;

      float tone(vec2 uv) {
        vec3 c = texture2D(tScene, uv).rgb;
        return pow(clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0), 0.4545);
      }

      // A set of parallel lines; amount 0 is empty, 1 is solid.
      float lines(vec2 p, float angle, float amount) {
        vec2 dir = vec2(cos(angle), sin(angle));
        float d = abs(fract(dot(p, dir) / uLine) - 0.5) * 2.0;
        float aa = 1.6 / uLine;
        return smoothstep(-aa, aa, amount * (1.0 + 2.0 * aa) - aa - d);
      }

      void main() {
        vec4 c = texture2D(tScene, vUv);
        float t = tone(vUv);
        float gx = tone(vUv + vec2(uTexel.x, 0.0)) - tone(vUv - vec2(uTexel.x, 0.0));
        float gy = tone(vUv + vec2(0.0, uTexel.y)) - tone(vUv - vec2(0.0, uTexel.y));
        float edge = smoothstep(0.1, 0.32, length(vec2(gx, gy)));

        float dark = 1.0 - t;
        vec2 p = gl_FragCoord.xy;
        float ink = lines(p, 1.25, smoothstep(0.12, 0.86, dark));
        ink = max(ink, lines(p, -0.55, smoothstep(0.52, 1.02, dark)));
        ink = max(ink, edge * 0.9);

        float warm = smoothstep(0.12, 0.6, (c.r - c.b) / max(c.r, 0.02));
        vec3 printed = mix(mix(uPaper, uLamp, warm), uInk, ink);
        gl_FragColor = vec4(mix(c.rgb, printed, smoothstep(0.0, 1.0, c.a)), 1.0);
      }
    `,
  })

// A photo hanging from the ceiling. It bends a little with the walking speed.
export const createCardMaterial = (texture, ratio) =>
  new ShaderMaterial({
    side: 2,
    uniforms: { tMap: { value: texture }, uRatio: { value: ratio }, uBend: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uBend;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(uv.y * 3.14159) * uBend + cos((uv.x - 0.5) * 3.14159) * uBend * 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tMap;
      uniform float uRatio;
      varying vec2 vUv;
      void main() {
        vec2 s = vec2(min(1.0, 1.3333 / uRatio), min(1.0, uRatio / 1.3333));
        vec2 uv = vec2(gl_FrontFacing ? vUv.x : 1.0 - vUv.x, vUv.y);
        gl_FragColor = vec4(texture2D(tMap, (uv - 0.5) * s + 0.5).rgb, 0.0);
      }
    `,
  })
