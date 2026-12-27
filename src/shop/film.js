// The last pass: rain in front of the lens, tone mapping, vignette and grain.
export const FilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAspect: { value: 1 },
    uTime: { value: 0 },
    uRain: { value: 0 },
    uDrift: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAspect, uTime, uRain, uDrift;
    varying vec2 vUv;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

    // One sheet of falling streaks; more columns is further away.
    float sheet(vec2 p, float columns, float speed, float seed) {
      p.x += p.y * 0.09 + uDrift * 14.0 / columns;
      float x = p.x * columns;
      float id = floor(x);
      float r = hash(vec2(id, seed));
      float y = p.y * columns * 0.052 + uTime * speed * (0.85 + 0.3 * r) + r * 31.0;
      float on = step(0.45, hash(vec2(id, floor(y) + seed)));
      float side = (fract(x) - 0.5 - (r - 0.5) * 0.6) * 9.0;
      float along = fract(y);
      return on * exp(-side * side * 2.2) * smoothstep(0.0, 0.05, along) * smoothstep(0.42, 0.05, along);
    }

    // Khronos PBR Neutral: photos keep their own colours, only highlights roll off.
    vec3 neutral(vec3 c) {
      float x = min(c.r, min(c.g, c.b));
      float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
      c -= offset;
      float peak = max(c.r, max(c.g, c.b));
      if (peak < 0.76) return c;
      float d = 0.24;
      float n = 1.0 - d * d / (peak + d - 0.76);
      c *= n / peak;
      return mix(c, vec3(n), 1.0 - 1.0 / (0.15 * (peak - n) + 1.0));
    }

    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uRain > 0.001) {
        vec2 p = vec2(vUv.x * uAspect, vUv.y);
        float drops = sheet(p, 46.0, 1.5, 3.0) * 0.8 + sheet(p, 92.0, 1.25, 11.0) * 0.55 + sheet(p, 170.0, 1.0, 29.0) * 0.4;
        // Drops catch the light that hangs around them.
        vec3 around = (texture2D(tDiffuse, vUv + vec2(0.0, 0.05)).rgb + texture2D(tDiffuse, vUv - vec2(0.03, 0.04)).rgb + texture2D(tDiffuse, vUv + vec2(0.04, -0.02)).rgb) / 3.0;
        c += drops * uRain * (vec3(0.05, 0.065, 0.08) + min(around, vec3(1.5)) * 0.5);
      }
      c = neutral(c);
      vec2 q = vUv - 0.5;
      c *= 1.0 - dot(q, q) * 0.55;
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.022;
      gl_FragColor = vec4(c, 1.0);
    }
  `,
}
