// The last pass: ink lines, sun haze and rain in front of the lens.
export const FilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uPixel: { value: [1, 1] },
    uLine: { value: 1 },
    uAspect: { value: 1 },
    uTime: { value: 0 },
    uRain: { value: 0 },
    uDrift: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uPixel;
    uniform float uLine, uAspect, uTime, uRain, uDrift;
    varying vec2 vUv;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float code(vec2 o) { return texture2D(tDiffuse, vUv + o * uPixel).a; }

    // One sheet of falling streaks; more columns is further away.
    float sheet(vec2 p, float columns, float speed, float seed) {
      p.x += p.y * 0.09 + uDrift * 14.0 / columns;
      float x = p.x * columns;
      float id = floor(x);
      float r = hash(vec2(id, seed));
      float y = p.y * columns * 0.052 + uTime * speed * (0.85 + 0.3 * r) + r * 31.0;
      float on = step(0.5, hash(vec2(id, floor(y) + seed)));
      float side = (fract(x) - 0.5 - (r - 0.5) * 0.6) * 11.0;
      float along = fract(y);
      return on * exp(-side * side * 2.6) * smoothstep(0.0, 0.03, along) * smoothstep(0.4, 0.1, along);
    }

    void main() {
      vec4 t = texture2D(tDiffuse, vUv);
      vec3 c = t.rgb;
      // Planes have no second derivative in this code, so only edges show.
      float a = t.a * 2.0;
      float e = abs(code(vec2(uLine, 0.0)) + code(vec2(-uLine, 0.0)) - a) + abs(code(vec2(0.0, uLine)) + code(vec2(0.0, -uLine)) - a);
      float ink = smoothstep(0.055, 0.15, e);
      c = mix(c, c * vec3(0.36, 0.22, 0.42) + vec3(0.012, 0.004, 0.03), ink * 0.86);

      // Late sun from the upper right.
      float haze = smoothstep(1.25, 0.0, distance(vec2(vUv.x * uAspect, vUv.y), vec2(uAspect * 1.02, 1.0)));
      c += vec3(1.0, 0.62, 0.3) * haze * haze * 0.3 * uRain;

      if (uRain > 0.001) {
        vec2 p = vec2(vUv.x * uAspect, vUv.y);
        float drops = sheet(p, 40.0, 1.5, 3.0) * 0.6 + sheet(p, 84.0, 1.25, 11.0) * 0.42 + sheet(p, 160.0, 1.0, 29.0) * 0.28;
        c = mix(c, vec3(0.94, 0.97, 1.0), clamp(drops * uRain * 0.62, 0.0, 1.0));
      }
      // Paint keeps its colour; only the brightest part rolls off.
      c = mix(c, 1.0 - exp(-(c - 0.8) / 0.2) * 0.2, step(0.8, c));
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      gl_FragColor = vec4(c, 1.0);
    }
  `,
}
