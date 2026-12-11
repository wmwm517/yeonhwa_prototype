'use strict';
// ─────────────────────────────────────────────────────────────
// 화면 후처리 셰이더 (WebGL 1)
//  게임 캔버스(#game, 960×540)를 매 프레임 텍스처로 올려 화면 해상도의 #post 캔버스에 다시 그린다.
//  HUD 캔버스는 위에 그대로 겹치므로 글자 · UI는 셰이더를 거치지 않는다.
//   - 블룸: 밝은 곳(횃불 · 불꽃 · 베기 궤적 · 달)만 뽑아 두 단계로 흐리게 번져 더한다
//   - 색보정: 그늘은 남보랏빛, 빛은 따뜻하게, 대비 · 채도 살짝
//   - 충격파 굴절 · 색수차 맥동 · 一擊 임팩트 프레임 · 타격 줌 — FX가 값을 넣는다 (fx.shock / pulse / impactFrame)
//   - 비네트 · 필름 그레인
//   - 픽셀 아트는 '선명한 쌍선형'으로 확대해 어떤 창 크기에서도 픽셀 크기가 고르고 가장자리만 부드럽다
//   - 맵 4 컷신 클로즈업도 여기서 확대한다 (셰이더가 꺼져 있으면 예전처럼 CSS로)
//  WebGL이 없거나, 캔버스가 오염됐거나(PNG를 file://로 직접 읽은 경우 — js/asset_embed.js 참고), 컨텍스트를
//  잃으면 스스로 꺼지고 원래 캔버스를 그대로 보여 준다.
// ─────────────────────────────────────────────────────────────
const POST_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const POST_HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uTex;
`;

// 밝은 곳 뽑기 + 1/4 축소: 쌍선형 네 탭 = 4×4 텍셀 평균. 무릎이 부드러운 문턱, 채도 높은 빛은 조금 더
const POST_FS_BRIGHT = POST_HEAD + `
uniform vec2 uTexel;
uniform float uThr, uKnee;
vec3 tap(vec2 o) { return texture2D(uTex, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = (tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0))) * 0.25;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThr + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float w = max(soft, br - uThr) / max(br, 1e-4);
  float sat = br - min(c.r, min(c.g, c.b));
  gl_FragColor = vec4(c * w * (1.0 + 0.35 * sat), 1.0);
}`;

// 1/2 축소 (넓은 번짐 단계)
const POST_FS_DOWN = POST_HEAD + `
uniform vec2 uTexel;
void main() {
  vec3 c = texture2D(uTex, vUv + vec2(-1.0, -1.0) * uTexel).rgb + texture2D(uTex, vUv + vec2(1.0, -1.0) * uTexel).rgb
         + texture2D(uTex, vUv + vec2(-1.0, 1.0) * uTexel).rgb + texture2D(uTex, vUv + vec2(1.0, 1.0) * uTexel).rgb;
  gl_FragColor = vec4(c * 0.25, 1.0);
}`;

// 가우스 흐림 9탭 (쌍선형 다섯 번으로)
const POST_FS_BLUR = POST_HEAD + `
uniform vec2 uDir;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb * 0.2270270270;
  c += texture2D(uTex, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(uTex, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(uTex, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(uTex, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;

// 최종 합성 (화면 해상도). p = 원본 좌표 0..1, y는 아래로
const POST_FS_COMPOSITE = POST_HEAD + `
uniform sampler2D uBloomA, uBloomB;
uniform vec2 uSrcSize, uScale, uCenter;
uniform float uZoom, uTime, uAberr, uImpact, uBloom, uGrain, uVig, uGrade, uWaveW;
uniform vec4 uWave[4];   // x, y (원본 비율), 반지름 (높이 비율), 세기
const float AR = 960.0 / 540.0;

vec2 flipY(vec2 p) { return vec2(p.x, 1.0 - p.y); }
// 선명한 쌍선형: 텍셀 안쪽은 그 텍셀 색 그대로, 경계 한 화면 픽셀 폭만 섞는다
vec3 src(vec2 p) {
  vec2 t = p * uSrcSize, fl = floor(t), cd = t - fl - 0.5;
  vec2 rr = 0.5 - 0.5 / uScale;
  vec2 f = (cd - clamp(cd, -rr, rr)) * uScale + 0.5;
  return texture2D(uTex, flipY((fl + f) / uSrcSize)).rgb;
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec2 s = vec2(vUv.x, 1.0 - vUv.y);
  vec2 p = uCenter + (s - 0.5) / uZoom;
  // 충격파: 고리 앞은 밀고 뒤는 당긴다 (가우스 미분 꼴) · 고리 위는 살짝 밝게
  vec2 bend = vec2(0.0);
  float ringLit = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 w = uWave[i];
    if (w.w <= 0.0) continue;
    vec2 d = (p - w.xy) * vec2(AR, 1.0);
    float dist = length(d);
    float x = (dist - w.z) / uWaveW;
    float g = exp(-x * x);
    bend += d / max(dist, 1e-4) * (g * x * w.w) / vec2(AR, 1.0);
    ringLit += g * w.w;
  }
  p -= bend * 0.02;
  // 색수차: 화면 가장자리일수록 크게
  vec2 dc = p - 0.5;
  vec2 ab = dc * uAberr * (0.35 + 2.4 * dot(dc, dc));
  vec3 col = vec3(src(p + ab).r, src(p).g, src(p - ab).b);
  // 블룸 (좁은 번짐 + 넓은 번짐)
  vec3 bl = texture2D(uBloomA, flipY(p)).rgb * 0.85 + texture2D(uBloomB, flipY(p)).rgb * 1.15;
  col += bl * uBloom + ringLit * 0.05;
  // 색보정
  float l = luma(col);
  vec3 g = col * mix(vec3(0.90, 0.88, 1.12), vec3(1.07, 1.0, 0.89), smoothstep(0.08, 0.7, l));
  vec3 gc = clamp(g, 0.0, 1.0);
  g = mix(g, gc * gc * (3.0 - 2.0 * gc), 0.2);
  g = mix(vec3(luma(g)), g, 1.1);
  col = mix(col, g, uGrade);
  // 一擊 임팩트 프레임: 흑 · 백 · 핏빛 세 색으로
  if (uImpact > 0.0) {
    float li = smoothstep(0.36, 0.46, luma(col));
    vec3 imp = mix(vec3(0.035, 0.01, 0.03), vec3(1.0, 0.97, 0.93), li);
    if (col.r - max(col.g, col.b) > 0.16 && col.r > 0.38) imp = vec3(0.93, 0.09, 0.13);
    col = mix(col, imp, uImpact);
  }
  // 비네트 (화면 기준)
  vec2 v = (s - 0.5) * vec2(1.0, 0.82);
  col *= 1.0 - uVig * smoothstep(0.08, 0.55, dot(v, v) * 1.6);
  // 필름 그레인 (어두운 곳에 조금 더)
  float n = hash(gl_FragCoord.xy + fract(uTime * 7.31) * 517.0) - 0.5;
  col += n * uGrain * (1.1 - 0.6 * luma(col));
  gl_FragColor = vec4(col, 1.0);
}`;

const Post = {
  on: false, canvas: null, gl: null, source: null,
  t: 0, w: 0, h: 0,

  init(stage, source) {
    if (!CFG.POST_FX || /[?&]post=0/.test(location.search)) return;
    const c = document.createElement('canvas');
    c.id = 'post';
    const gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) { console.warn('[post] WebGL을 쓸 수 없어 후처리를 끈다'); return; }
    try {
      this.gl = gl;
      this.prog = {
        bright: this.program(POST_FS_BRIGHT),
        down: this.program(POST_FS_DOWN),
        blur: this.program(POST_FS_BLUR),
        comp: this.program(POST_FS_COMPOSITE),
      };
    } catch (e) { console.warn('[post] 셰이더를 만들지 못해 후처리를 끈다', e); this.gl = null; return; }
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    this.srcTex = this.texture(CFG.VIEW_W, CFG.VIEW_H);
    const qw = CFG.VIEW_W / 4, qh = Math.round(CFG.VIEW_H / 4);
    this.A = this.target(qw, qh); this.B = this.target(qw, qh);
    this.C = this.target(qw / 2, Math.round(qh / 2)); this.D = this.target(qw / 2, Math.round(qh / 2));
    this.waveBuf = new Float32Array(16);
    this.source = source;
    this.canvas = c;
    stage.insertBefore(c, source.nextSibling);
    source.style.visibility = 'hidden';
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.disable('WebGL 컨텍스트를 잃었다'); });
    this.on = true;
  },

  disable(why) {
    if (!this.on) return;
    console.warn('[post] 후처리를 끈다: ' + why);
    this.on = false;
    if (this.canvas) this.canvas.remove();
    this.source.style.visibility = '';
  },

  program(fs) {
    const gl = this.gl;
    const sh = (type, srcText) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, srcText);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, POST_VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  },

  texture(w, h) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  },
  target(w, h) {
    const gl = this.gl, tex = this.texture(w, h), fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb, w, h };
  },

  // 화면(무대) 크기에 맞춰 그리는 해상도를 정한다. 너무 큰 화면은 2560 폭에서 멈춘다
  resize(w, h) {
    if (!this.on) return;
    const k = Math.min(1, 2560 / w);
    this.w = Math.max(1, Math.round(w * k));
    this.h = Math.max(1, Math.round(h * k));
    this.canvas.width = this.w;
    this.canvas.height = this.h;
  },

  pass(prog, target, tex, set) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
    gl.viewport(0, 0, target ? target.w : this.w, target ? target.h : this.h);
    gl.useProgram(prog.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(prog.u.uTex, 0);
    if (set) set(prog.u, gl);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  },

  // G.frame 끝에서 매 프레임. dt = 실제 경과 시간 (히트스톱 중에도 흐른다)
  render(G, dt) {
    if (!this.on) return;
    const gl = this.gl;
    if (gl.isContextLost()) return;
    this.t += dt;
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.source);
    } catch (e) {
      this.disable('게임 캔버스를 읽을 수 없다 (file://로 PNG를 직접 불러와 캔버스가 오염됨 — node tools/embed_assets.mjs)');
      return;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const P = this.prog, A = this.A, B = this.B, C = this.C, D = this.D;
    const VW = CFG.VIEW_W, VH = CFG.VIEW_H;
    // 1) 밝은 곳 → A (1/4) → 가로 · 세로 흐림
    this.pass(P.bright, A, this.srcTex, (u, g) => {
      g.uniform2f(u.uTexel, 1 / VW, 1 / VH);
      g.uniform1f(u.uThr, CFG.POST_BLOOM_THRESHOLD);
      g.uniform1f(u.uKnee, 0.22);
    });
    this.pass(P.blur, B, A.tex, (u, g) => g.uniform2f(u.uDir, 1 / A.w, 0));
    this.pass(P.blur, A, B.tex, (u, g) => g.uniform2f(u.uDir, 0, 1 / A.h));
    // 2) A → C (1/8) → 넓은 번짐
    this.pass(P.down, C, A.tex, (u, g) => g.uniform2f(u.uTexel, 1 / A.w, 1 / A.h));
    this.pass(P.blur, D, C.tex, (u, g) => g.uniform2f(u.uDir, 1.5 / C.w, 0));
    this.pass(P.blur, C, D.tex, (u, g) => g.uniform2f(u.uDir, 0, 1.5 / C.h));
    // 3) 합성 → 화면
    const fx = G.fx, V = G.view, z = (V.z || 1) * (1 + (fx ? fx.zoomKick : 0));
    const wb = this.waveBuf;
    wb.fill(0);
    if (fx && G.state !== 'menu') {
      let i = 0;
      for (const w of fx.waves) {
        if (i >= 4) break;
        const u = w.t / w.dur;
        wb[i * 4] = (w.x - V.x) / VW;
        wb[i * 4 + 1] = (w.y - V.y) / VH;
        wb[i * 4 + 2] = U.lerp(w.r0, w.r1, U.easeOutCubic(u)) / VH;
        wb[i * 4 + 3] = w.amp * Math.pow(1 - u, 1.6);
        i++;
      }
    }
    const scale = Math.max(1, (this.w / VW) * z);
    this.pass(P.comp, null, this.srcTex, (u, g) => {
      g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, A.tex); g.uniform1i(u.uBloomA, 1);
      g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, C.tex); g.uniform1i(u.uBloomB, 2);
      g.activeTexture(g.TEXTURE0);
      g.uniform2f(u.uSrcSize, VW, VH);
      g.uniform2f(u.uScale, scale, scale);
      g.uniform2f(u.uCenter, (V.cx || VW / 2) / VW, (V.cy || VH / 2) / VH);
      g.uniform1f(u.uZoom, z);
      g.uniform1f(u.uTime, this.t);
      g.uniform1f(u.uAberr, CFG.POST_ABERRATION + (fx ? fx.aberr : 0));
      g.uniform1f(u.uImpact, fx && fx.impactT > 0 ? 1 : 0);
      g.uniform1f(u.uBloom, CFG.POST_BLOOM);
      g.uniform1f(u.uGrain, CFG.POST_GRAIN);
      g.uniform1f(u.uVig, CFG.POST_VIGNETTE);
      g.uniform1f(u.uGrade, CFG.POST_GRADE);
      g.uniform1f(u.uWaveW, 0.045);
      g.uniform4fv(u.uWave, wb);
    });
  },
};
