/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';
import './FluxLines.css';

const MAX_COLORS = 8;
const INTRO_SECONDS = 1.8;
const FLOW = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FIELD = `
float hash(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float smin(float a, float b, float k) {
  float r = exp2(-a / k) + exp2(-b / k);
  return -k * log2(r);
}

float sinlerp(float a, float b, float w) {
  return mix(a, b, (sin(w * 3.14159265 - 3.14159265 / 2.0) + 1.0) / 2.0);
}

float vn(vec2 p, float s, float seed) {
  vec2 cellp = floor(p / s);
  vec2 relp = mod(p, s);
  float g1 = hash(vec3(cellp, seed));
  float g2 = hash(vec3(cellp.x + 1.0, cellp.y, seed));
  float g3 = hash(vec3(cellp.x + 1.0, cellp.y + 1.0, seed));
  float g4 = hash(vec3(cellp.x, cellp.y + 1.0, seed));
  float bx = sinlerp(g1, g2, relp.x / s);
  float tx = sinlerp(g4, g3, relp.x / s);
  return sinlerp(bx, tx, relp.y / s);
}

float dbn(vec2 p, float s, float seed) {
  float o = s / 2.0;
  float n0 = vn(p, s, seed);
  float n1 = vn(p + vec2(o, o), s, seed + 0.1);
  float n2 = vn(p + vec2(-o, o), s, seed + 0.2);
  float n3 = vn(p + vec2(o, -o), s, seed + 0.3);
  float n4 = vn(p + vec2(-o, -o), s, seed + 0.4);
  return (2.0 * n0 + 1.5 * n1 + 1.25 * n2 + 1.125 * n3 + n4) / 7.0;
}
`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uFlow;
uniform float uSpeed;
uniform float uScale;
uniform float uTurbulence;
uniform float uFluidity;
uniform float uRimWidth;
uniform float uSharpness;
uniform float uShimmer;
uniform float uGlow;
uniform float uLine;
uniform float uMaxHalf;
uniform vec3 uColors[${MAX_COLORS}];
uniform int uColorCount;
uniform vec4 uMagnet;
uniform vec4 uSwirl;
uniform float uReveal;
uniform float uLight;
uniform float uOpaque;
uniform vec3 uBackground;
uniform float uOpacity;
out vec4 outColor;
${FIELD}

vec3 palette(float h) {
  float x = clamp(h, 0.0, 1.0) * float(uColorCount - 1);
  int i = int(floor(x));
  int j = min(i + 1, uColorCount - 1);
  return mix(uColors[i], uColors[j], smoothstep(0.0, 1.0, x - float(i)));
}

void main() {
  float ref = 700.0 / max(uScale, 0.05);
  vec2 frag = gl_FragCoord.xy;
  vec2 toMagnet = (frag - uMagnet.xy) / uResolution.y;
  float pull = uMagnet.z * exp(-dot(toMagnet, toMagnet) / (uMagnet.w * uMagnet.w));
  if (pull > 0.001) {
    float angle = pull * 0.55;
    float c = cos(angle);
    float s = sin(angle);
    frag = uMagnet.xy + mat2(c, s, -s, c) * (frag - uMagnet.xy);
  }
  if (uSwirl.w > 0.0) {
    vec2 d = frag - uSwirl.xy;
    float reach = uSwirl.z;
    float angle = uSwirl.w * exp(-dot(d, d) / (reach * reach));
    float c = cos(angle);
    float s = sin(angle);
    frag = uSwirl.xy + mat2(c, s, -s, c) * d;
  }
  vec2 p = frag / uResolution.y * ref;

  float spd = 200.0 * uSpeed;
  float t = uTime;
  vec2 dir = uFlow;
  vec2 perp = vec2(-dir.y, dir.x);
  float distort1 = vn(p + perp * (t * spd), 60.0, 10.0) * 50.0 * uTurbulence;
  float distort2 = vn(p - perp * (t * spd), 120.0, 15.0) * 100.0 * uTurbulence;
  float peaks = dbn(p + distort1 + dir * (t * spd * 0.5), 40.0, 1.0);
  float peaks2 = dbn(p + distort2 - dir * (t * spd * 0.5), 40.0, 0.0);
  float field = smin(peaks, peaks2, max(uFluidity, 0.001));

  float slope = length(vec2(dFdx(field), dFdy(field)));
  float gap = abs(field - 0.4);
  float pixels = gap / max(slope, 1e-6);
  float halfBand = max(uRimWidth, 0.001) * 0.5;
  float across = max(gap / halfBand, pixels / uMaxHalf);
  float band = 5.0 * uRimWidth * (1.0 - across);
  float reveal = smoothstep(0.2, 0.85, pull);
  float shimmer = vn(p + dir * (t * spd * 0.5), 60.0, 12.0) * uShimmer * (1.0 - reveal * 0.75);
  float lit = clamp(band - shimmer, 0.0, 1.0);
  float glow = pow(lit, uSharpness) * uGlow * (1.0 + reveal * 0.25);
  float core = uLine > 0.0 ? smoothstep(uLine + 0.75, uLine - 0.75, pixels) * max(smoothstep(0.08, 0.6, glow), reveal) : 0.0;
  float shine = clamp(glow, 0.0, 1.0);
  float energy = max(shine * shine, core * 0.85) * uReveal;

  float h = clamp(0.5 + (peaks - peaks2) * 0.8, 0.0, 1.0);
  vec3 tint = palette(h);

  if (uLight > 0.5) {
    float chroma = max(tint.r, max(tint.g, tint.b)) - min(tint.r, min(tint.g, tint.b));
    vec3 ink = mix(vec3(0.07, 0.07, 0.08), tint * 0.55, clamp(chroma * 1.6, 0.0, 1.0));
    float cover = energy * uOpacity;
    outColor = uOpaque > 0.5 ? vec4(mix(uBackground, ink, cover), 1.0) : vec4(ink * cover, cover);
    return;
  }

  vec3 light = tint * energy * uOpacity;
  outColor = uOpaque > 0.5 ? vec4(uBackground + light, 1.0) : vec4(light, max(light.r, max(light.g, light.b)));
}`;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const hexToRgb = (hex: string): [number, number, number] => {
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  const num = parseInt(clean, 16);
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
};

const compile = (gl: WebGL2RenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

export interface FluxLinesProps {
  colors?: string[];
  speed?: number;
  scale?: number;
  turbulence?: number;
  fluidity?: number;
  rimWidth?: number;
  sharpness?: number;
  shimmer?: number;
  glow?: number;
  lineWidth?: number;
  flowDirection?: 'up' | 'down' | 'left' | 'right';
  mouseInteraction?: boolean;
  mouseStrength?: number;
  mouseRadius?: number;
  mouseDampening?: number;
  clickSwirl?: boolean;
  intro?: boolean;
  lightMode?: boolean;
  transparent?: boolean;
  backgroundColor?: string;
  opacity?: number;
  paused?: boolean;
  mixBlendMode?: any;
  dpr?: number | 'auto';
  className?: string;
  style?: React.CSSProperties;
}

export function FluxLines({
  colors = ['#ffffff', '#ffffff', '#ffffff'],
  speed = 0.5,
  scale = 1.6,
  turbulence = 1,
  fluidity = 0.1,
  rimWidth = 0.2,
  sharpness = 2.5,
  shimmer = 1.5,
  glow = 2,
  lineWidth = 1,
  flowDirection = 'down',
  mouseInteraction = true,
  mouseStrength = 1,
  mouseRadius = 0.35,
  mouseDampening = 0.15,
  clickSwirl = true,
  intro = true,
  lightMode = false,
  transparent = true,
  backgroundColor = '#120f17',
  opacity = 1,
  paused = false,
  mixBlendMode,
  dpr = 'auto',
  className = '',
  style = {},
}: FluxLinesProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      return;
    }

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      console.warn('WebGL2 not supported, FluxLines disabled.');
      return;
    }

    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(program));
      return;
    }

    const posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPosLoc = gl.getAttribLocation(program, 'aPosition');

    const uniforms = {
      uResolution: gl.getUniformLocation(program, 'uResolution'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uFlow: gl.getUniformLocation(program, 'uFlow'),
      uSpeed: gl.getUniformLocation(program, 'uSpeed'),
      uScale: gl.getUniformLocation(program, 'uScale'),
      uTurbulence: gl.getUniformLocation(program, 'uTurbulence'),
      uFluidity: gl.getUniformLocation(program, 'uFluidity'),
      uRimWidth: gl.getUniformLocation(program, 'uRimWidth'),
      uSharpness: gl.getUniformLocation(program, 'uSharpness'),
      uShimmer: gl.getUniformLocation(program, 'uShimmer'),
      uGlow: gl.getUniformLocation(program, 'uGlow'),
      uLine: gl.getUniformLocation(program, 'uLine'),
      uMaxHalf: gl.getUniformLocation(program, 'uMaxHalf'),
      uColorCount: gl.getUniformLocation(program, 'uColorCount'),
      uColors: Array.from({ length: MAX_COLORS }, (_, i) =>
        gl.getUniformLocation(program, `uColors[${i}]`)
      ),
      uMagnet: gl.getUniformLocation(program, 'uMagnet'),
      uSwirl: gl.getUniformLocation(program, 'uSwirl'),
      uReveal: gl.getUniformLocation(program, 'uReveal'),
      uLight: gl.getUniformLocation(program, 'uLight'),
      uOpaque: gl.getUniformLocation(program, 'uOpaque'),
      uBackground: gl.getUniformLocation(program, 'uBackground'),
      uOpacity: gl.getUniformLocation(program, 'uOpacity'),
    };

    let animationFrameId: number;
    let width = 0;
    let height = 0;
    let time = 0;
    let lastTimestamp = performance.now();
    let introStart = performance.now();
    let isVisible = true;

    const observerCallback: IntersectionObserverCallback = (entries) => {
      for (const entry of entries) {
        isVisible = entry.isIntersecting;
      }
    };
    const visibilityObserver = new IntersectionObserver(observerCallback, { threshold: 0 });
    visibilityObserver.observe(canvas);

    const handleVisibilityChange = () => {
      if (document.hidden) {
        isVisible = false;
      } else {
        isVisible = true;
        lastTimestamp = performance.now();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const mouse = { x: -1000, y: -1000, tx: -1000, ty: -1000 };
    const magnet = { x: -1000, y: -1000, strength: 0, radius: 0 };
    const swirl = { x: 0, y: 0, reach: 0, angle: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.tx = e.clientX - rect.left;
      mouse.ty = rect.height - (e.clientY - rect.top);
    };

    const handlePointerLeave = () => {
      mouse.tx = -1000;
      mouse.ty = -1000;
    };

    const handleClick = (e: PointerEvent) => {
      if (!clickSwirl) return;
      const rect = canvas.getBoundingClientRect();
      swirl.x = e.clientX - rect.left;
      swirl.y = rect.height - (e.clientY - rect.top);
      swirl.reach = Math.min(rect.width, rect.height) * 0.4;
      swirl.angle = (Math.random() - 0.5) * 6.28;
    };

    if (mouseInteraction) {
      window.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerleave', handlePointerLeave);
    }
    if (clickSwirl) {
      canvas.addEventListener('pointerdown', handleClick);
    }

    const resize = () => {
      const displayWidth = canvas.clientWidth;
      const displayHeight = canvas.clientHeight;
      const maxDpr = typeof dpr === 'number' ? dpr : 1.5;
      const targetDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const renderWidth = Math.floor(displayWidth * targetDpr);
      const renderHeight = Math.floor(displayHeight * targetDpr);

      if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
        canvas.width = renderWidth;
        canvas.height = renderHeight;
        width = displayWidth;
        height = displayHeight;
        gl.viewport(0, 0, renderWidth, renderHeight);
      }
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();

    const render = (timestamp: number) => {
      const delta = (timestamp - lastTimestamp) / 1000;
      lastTimestamp = timestamp;

      if (isVisible && !paused) {
        time += delta * speed * 0.2;
      }

      if (isVisible) {
        resize();

        if (mouseInteraction) {
          const factor = 1 - Math.pow(Math.max(0, 1 - mouseDampening), delta * 60);
          mouse.x += (mouse.tx - mouse.x) * factor;
          mouse.y += (mouse.ty - mouse.y) * factor;

          const active = mouse.tx > -500 ? 1 : 0;
          magnet.x = mouse.x;
          magnet.y = mouse.y;
          magnet.strength += (active * mouseStrength - magnet.strength) * factor;
          magnet.radius = height * mouseRadius;
        }

        if (clickSwirl && swirl.angle !== 0) {
          swirl.angle *= 0.92;
          if (Math.abs(swirl.angle) < 0.001) swirl.angle = 0;
        }

        let revealProgress = 1;
        if (intro) {
          const elapsed = (timestamp - introStart) / 1000;
          revealProgress = clamp(elapsed / INTRO_SECONDS, 0, 1);
          revealProgress = revealProgress * revealProgress * (3 - 2 * revealProgress);
        }

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.useProgram(program);

        gl.uniform2f(uniforms.uResolution, width, height);
        gl.uniform1f(uniforms.uTime, time);
        const flowVec = FLOW[flowDirection] || FLOW.down;
        gl.uniform2f(uniforms.uFlow, flowVec[0], flowVec[1]);
        gl.uniform1f(uniforms.uSpeed, speed);
        gl.uniform1f(uniforms.uScale, scale);
        gl.uniform1f(uniforms.uTurbulence, turbulence);
        gl.uniform1f(uniforms.uFluidity, fluidity);
        gl.uniform1f(uniforms.uRimWidth, rimWidth);
        gl.uniform1f(uniforms.uSharpness, sharpness);
        gl.uniform1f(uniforms.uShimmer, shimmer);
        gl.uniform1f(uniforms.uGlow, glow);
        gl.uniform1f(uniforms.uLine, lineWidth);

        const maxHalf = Math.max(width, height) * 0.5;
        gl.uniform1f(uniforms.uMaxHalf, maxHalf);

        const validColors = colors.slice(0, MAX_COLORS);
        gl.uniform1i(uniforms.uColorCount, validColors.length);
        validColors.forEach((hex, i) => {
          const rgb = hexToRgb(hex);
          gl.uniform3f(uniforms.uColors[i], rgb[0], rgb[1], rgb[2]);
        });

        gl.uniform4f(uniforms.uMagnet, magnet.x, magnet.y, magnet.strength, magnet.radius);
        gl.uniform4f(uniforms.uSwirl, swirl.x, swirl.y, swirl.reach, swirl.angle);
        gl.uniform1f(uniforms.uReveal, revealProgress);
        gl.uniform1f(uniforms.uLight, lightMode ? 1 : 0);
        gl.uniform1f(uniforms.uOpaque, transparent ? 0 : 1);

        const bgHex = lightMode && transparent ? '#ffffff' : backgroundColor;
        const bgRgb = hexToRgb(bgHex);
        gl.uniform3f(uniforms.uBackground, bgRgb[0], bgRgb[1], bgRgb[2]);
        gl.uniform1f(uniforms.uOpacity, opacity);

        gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
        gl.enableVertexAttribArray(aPosLoc);
        gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (mouseInteraction) {
        window.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerleave', handlePointerLeave);
      }
      if (clickSwirl) {
        canvas.removeEventListener('pointerdown', handleClick);
      }
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(posBuffer);
    };
  }, [
    colors,
    speed,
    scale,
    turbulence,
    fluidity,
    rimWidth,
    sharpness,
    shimmer,
    glow,
    lineWidth,
    flowDirection,
    mouseInteraction,
    mouseStrength,
    mouseRadius,
    mouseDampening,
    clickSwirl,
    intro,
    lightMode,
    transparent,
    backgroundColor,
    opacity,
    paused,
    dpr,
  ]);

  return (
    <div
      className={`flux-lines-container ${className}`}
      style={{ mixBlendMode, ...style }}
    >
      <canvas ref={canvasRef} className="flux-lines-canvas" />
    </div>
  );
}

export default FluxLines;
