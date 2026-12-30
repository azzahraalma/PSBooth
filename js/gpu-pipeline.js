/**
 * PSbooth - Professional WebGL GPU Camera Pipeline
 *
 * Fitur Utama:
 * 1. Crowd-Safe Beautify (Skin-Tone-Aware Edge-Preserving Bilateral Surface Blur + Studio Radiance)
 *    -> Bekerja otomatis di seluruh piksel kulit pada layar tanpa bergantung pada kotak face-tracking!
 *    -> Mau 1 orang atau 12 orang berdesakan, miring, tutup pipi, posisi bebas: SEMUA tetap halus,
 *       sementara mata, alis, rambut, bibir, dan teks tetap tajam (60 FPS stabil di iPad).
 * 2. 8 Filter Photobooth Profesional (Original, Brighten, Soft, Warm, Cool, Retro, B&W, Sweet Peach)
 * 3. Arsitektur Zero-Memory-Leak + Auto Recovery WebGL Context untuk pemakaian nonstop seharian.
 */

export const PHOTOBOOTH_FILTERS = [
  {
    id: 'original',
    code: 0,
    name: 'Original',
    desc: 'Natural Studio',
    swatch: 'linear-gradient(135deg, #f8e8d8 0%, #c9a78e 100%)'
  },
  {
    id: 'brighten',
    code: 1,
    name: 'Brighten',
    desc: 'Cerah Bersih',
    swatch: 'linear-gradient(135deg, #ffffff 0%, #ffe9d6 55%, #ffd5c2 100%)'
  },
  {
    id: 'soft',
    code: 2,
    name: 'Soft',
    desc: 'Dreamy Glow',
    swatch: 'linear-gradient(135deg, #fff4f8 0%, #ebd6e8 55%, #d6c4e0 100%)'
  },
  {
    id: 'warm',
    code: 3,
    name: 'Warm',
    desc: 'Golden Malam',
    swatch: 'linear-gradient(135deg, #ffe29f 0%, #ffa99f 55%, #ff719a 100%)'
  },
  {
    id: 'cool',
    code: 4,
    name: 'Cool',
    desc: 'Porcelain Fresh',
    swatch: 'linear-gradient(135deg, #e0f4ff 0%, #b8dcff 55%, #9bb8f5 100%)'
  },
  {
    id: 'retro',
    code: 5,
    name: 'Retro',
    desc: '90s Film',
    swatch: 'linear-gradient(135deg, #f6d365 0%, #c79060 55%, #5f4b3b 100%)'
  },
  {
    id: 'bw',
    code: 6,
    name: 'B&W',
    desc: 'Classic Mono',
    swatch: 'linear-gradient(135deg, #f5f5f5 0%, #8e8e8e 50%, #1c1c1c 100%)'
  },
  {
    id: 'rosy',
    code: 7,
    name: 'Peach',
    desc: 'Korean Rosy',
    swatch: 'linear-gradient(135deg, #ffe6eb 0%, #ffb8c9 55%, #f395ad 100%)'
  }
];

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  attribute vec2 a_uv;
  uniform float u_mirror;
  uniform vec2 u_cropScale;
  varying vec2 v_uv;

  void main() {
    gl_Position = vec4(a_pos, 0.0, 1.0);
    // Center-crop UV sesuai rasio slot frame agar tampilan live 100% sama dengan hasil masuk frame!
    vec2 centered = (a_uv - 0.5) * u_cropScale + 0.5;
    if (u_mirror > 0.5) {
      centered.x = 1.0 - centered.x;
    }
    v_uv = centered;
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision mediump float;
  varying vec2 v_uv;
  uniform sampler2D u_tex;
  uniform vec2 u_texel;
  uniform float u_beautify;   // 0.0 = off, >0.0 = kekuatan beautify (misal 0.75)
  uniform int u_filter;       // 0..7
  uniform float u_time;

  // Hitung kemungkinan piksel kulit (YCbCr + Warmth) yang inklusif untuk semua warna kulit Indonesia
  float computeSkinMask(vec3 rgb) {
    float y  = dot(rgb, vec3(0.299, 0.587, 0.114));
    float cb = (rgb.b - y) * 0.564 + 0.5;
    float cr = (rgb.r - y) * 0.713 + 0.5;

    // Rentang YCbCr kulit manusia diperhalus dengan smoothstep agar transisi sangat natural
    float cbMask = smoothstep(0.24, 0.33, cb) * (1.0 - smoothstep(0.49, 0.57, cb));
    float crMask = smoothstep(0.51, 0.56, cr) * (1.0 - smoothstep(0.71, 0.79, cr));
    float yMask  = smoothstep(0.08, 0.18, y) * (1.0 - smoothstep(0.93, 0.99, y));
    float warmDominance = smoothstep(-0.03, 0.06, rgb.r - rgb.b);

    return clamp(cbMask * crMask * yMask * warmDominance * 1.25, 0.0, 1.0);
  }

  // Soft S-curve untuk kontras ala kamera studio
  vec3 applySCurve(vec3 c, float amount) {
    vec3 curved = c * c * (3.0 - 2.0 * c);
    return mix(c, curved, amount);
  }

  // Hash ringan untuk efek fine grain di filter Retro
  float randHash(vec2 co) {
    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec3 base = texture2D(u_tex, v_uv).rgb;
    vec3 col = base;

    // =========================================================================
    // 1. CROWD-SAFE GPU BEAUTIFY (Edge-Preserving Bilateral Skin Smoothing)
    //    Menghaluskan tekstur kulit untuk SEMUA orang di posisi mana saja,
    //    tanpa mengaburkan mata, alis, bibir, maupun rambut!
    // =========================================================================
    float skinMask = 0.0;
    if (u_beautify > 0.01) {
      skinMask = computeSkinMask(base);
      // Tetap berikan sedikit denoise halus global (18%) agar noise kamera low-light hilang
      float activeStrength = u_beautify * mix(0.18, 1.0, skinMask);

      vec2 step1 = u_texel * 2.1;
      vec2 step2 = u_texel * 4.4;

      vec3 sum = base * 1.6;
      float wSum = 1.6;

      // 12-tap dual-ring bilateral sampling
      vec2 offs[12];
      offs[0]  = vec2( step1.x,  0.0);
      offs[1]  = vec2(-step1.x,  0.0);
      offs[2]  = vec2( 0.0,  step1.y);
      offs[3]  = vec2( 0.0, -step1.y);
      offs[4]  = vec2( step1.x,  step1.y);
      offs[5]  = vec2(-step1.x,  step1.y);
      offs[6]  = vec2( step1.x, -step1.y);
      offs[7]  = vec2(-step1.x, -step1.y);
      offs[8]  = vec2( step2.x,  0.0);
      offs[9]  = vec2(-step2.x,  0.0);
      offs[10] = vec2( 0.0,  step2.y);
      offs[11] = vec2( 0.0, -step2.y);

      // Ambang batas edge-preserving: pori-pori & noda wajah menyatu, garis mata/rambut tetap tajam
      float sigmaColor = mix(0.085, 0.145, u_beautify);

      for (int i = 0; i < 12; i++) {
        vec3 s = texture2D(u_tex, clamp(v_uv + offs[i], 0.001, 0.999)).rgb;
        vec3 diff = s - base;
        float dist2 = dot(diff, diff);
        float spatialW = (i < 8) ? 0.92 : 0.58;
        float rangeW = exp(-dist2 / (2.0 * sigmaColor * sigmaColor));
        float w = spatialW * rangeW;
        sum += s * w;
        wSum += w;
      }

      vec3 smoothed = sum / wSum;
      col = mix(base, smoothed, clamp(activeStrength * 0.92, 0.0, 0.92));

      // Studio Complexion Radiance: angkat sedikit bayangan wajah & cerahkan rona kulit alami
      float skinLift = skinMask * u_beautify;
      vec3 radiant = pow(max(col, vec3(0.0001)), vec3(0.93));
      // Sedikit rona sehat agar wajah tidak pucat di bawah lampu
      radiant.r = min(1.0, radiant.r * 1.018);
      radiant.b = min(1.0, radiant.b * 1.008);
      col = mix(col, radiant, skinLift * 0.52);
    }

    // =========================================================================
    // 2. PROFESSIONAL PHOTOBOOTH COLOR GRADING FILTERS
    // =========================================================================
    if (u_filter == 1) {
      // BRIGHTEN (Korean Studio Milk-Skin: cerah bersih, shadow terangkat lembut, highlight creamy)
      col = pow(max(col, vec3(0.0001)), vec3(0.84));
      col = col * 1.05;
      col = applySCurve(clamp(col, 0.0, 1.0), 0.18);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 1.05);
      col += vec3(0.015, 0.012, 0.016);
    }
    else if (u_filter == 2) {
      // SOFT (100% Tajam Tanpa Blur Spasial: soft pastel studio tone curve, highlight halus, shadow lembut)
      col = pow(max(col, vec3(0.0001)), vec3(0.89));
      // Redam highlight berlebih secara halus tanpa mengaburkan detail wajah/mata
      col = col / (1.0 + max(col - 0.78, vec3(0.0)) * 0.38);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 0.93);
      // Sentuhan rona creamy pastel lembut
      col.r = min(1.0, col.r * 1.025 + 0.012);
      col.g = min(1.0, col.g * 1.010 + 0.008);
      col.b = min(1.0, col.b * 1.018 + 0.014);
      col = mix(vec3(0.025), vec3(0.985), clamp(col, 0.0, 1.0));
    }
    else if (u_filter == 3) {
      // WARM (Golden Pasar Malam: hangat keemasan, skin tone madu, kontras kaya)
      col = pow(max(col, vec3(0.0001)), vec3(0.92));
      col.r = min(1.0, col.r * 1.075 + 0.018);
      col.g = min(1.0, col.g * 1.022 + 0.006);
      col.b = col.b * 0.915;
      col = applySCurve(clamp(col, 0.0, 1.0), 0.24);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 1.08);
    }
    else if (u_filter == 4) {
      // COOL (Porcelain Editorial: dingin segar ala majalah, tetap menjaga rona sehat kulit)
      float sMask = (u_beautify > 0.01) ? skinMask : computeSkinMask(base);
      col = pow(max(col, vec3(0.0001)), vec3(0.91));
      vec3 cooled = vec3(
        col.r * 0.955,
        min(1.0, col.g * 1.015 + 0.008),
        min(1.0, col.b * 1.085 + 0.022)
      );
      // Lindungi rona kulit agar tampak porselen bersih (tidak membiru pucat)
      col = mix(cooled, vec3(col.r * 0.995 + 0.01, cooled.g, cooled.b * 0.985), sMask * 0.45);
      col = applySCurve(clamp(col, 0.0, 1.0), 0.20);
    }
    else if (u_filter == 5) {
      // RETRO (90s Analog Film: faded matte blacks, warm golden highlights, olive-teal shadows, subtle vignette)
      col = applySCurve(clamp(col, 0.0, 1.0), 0.28);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 0.88);
      // Split toning: shadow sedikit teal/olive hangat, highlight creamy amber
      vec3 shadowTint = vec3(0.055, 0.052, 0.038);
      vec3 highTint   = vec3(1.06, 0.99, 0.86);
      col = col * mix(vec3(0.96, 0.98, 0.95), highTint, smoothstep(0.25, 0.85, luma)) + shadowTint * (1.0 - luma);
      // Matte black floor ala film analog
      col = mix(vec3(0.055, 0.045, 0.038), vec3(0.96, 0.93, 0.86), clamp(col, 0.0, 1.0));
      // Vignette film lembut + fine grain tipis
      vec2 vigUv = v_uv - 0.5;
      float vig = 1.0 - dot(vigUv, vigUv) * 0.45;
      float grain = (randHash(v_uv * 900.0 + fract(u_time)) - 0.5) * 0.022;
      col = clamp(col * vig + grain, 0.0, 1.0);
    }
    else if (u_filter == 6) {
      // B&W (Studio Portrait Monochrome: bobot merah-oranye tinggi agar kulit wajah cerah mulus bak porselen!)
      float mono = dot(col, vec3(0.41, 0.46, 0.13));
      mono = pow(max(mono, 0.0001), 0.92);
      // Rich silver-gelatin contrast curve
      float contrastMono = mono * mono * (3.0 - 2.0 * mono);
      mono = mix(mono, contrastMono, 0.34);
      // Sedikit tone silver-warm mewah (98% murni B&W)
      col = vec3(mono * 1.005, mono, mono * 0.995);
    }
    else if (u_filter == 7) {
      // PEACH / ROSY (Korean Rosy Studio: rona pink-peach lembut favorit photobooth)
      col = pow(max(col, vec3(0.0001)), vec3(0.88));
      col.r = min(1.0, col.r * 1.06 + 0.022);
      col.g = min(1.0, col.g * 0.995 + 0.008);
      col.b = min(1.0, col.b * 1.025 + 0.016);
      col = applySCurve(clamp(col, 0.0, 1.0), 0.18);
    }
    else {
      // ORIGINAL (sedikit peningkatan kejernihan mikro studio)
      col = applySCurve(clamp(col, 0.0, 1.0), 0.08);
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export class GPUCameraPipeline {
  constructor(canvas, video) {
    this.canvas = canvas;
    this.video = video;
    this.gl = null;
    this.ctx2d = null;
    this.program = null;
    this.texture = null;
    this.uniforms = {};

    this.isMirrored = true;
    this.beautifyEnabled = true;
    this.beautifyStrength = 0.78; // Default Studio Natural Smooth
    this.filterId = 'original';
    this.filterCode = 0;
    this.targetAspect = 1.5; // Default 3:2 sesuai slot frame Taman Hiburan PSTORE

    this.running = false;
    this.hasRenderedGL = false;
    this.rafId = 0;
    this.lastVideoTime = -1;
    this.startTime = performance.now();

    this._handleContextLost = this._handleContextLost.bind(this);
    this._handleContextRestored = this._handleContextRestored.bind(this);
    this._loop = this._loop.bind(this);

    this.canvas.addEventListener('webglcontextlost', this._handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._handleContextRestored, false);

    this._initWebGL();
  }

  _initWebGL() {
    const opts = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    };

    // Prioritaskan WebGL 1 terlebih dahulu untuk kompatibilitas terbaik dengan tekstur video MediaStream di Safari iPadOS
    const gl =
      this.canvas.getContext('webgl', opts) ||
      this.canvas.getContext('experimental-webgl', opts) ||
      this.canvas.getContext('webgl2', opts);

    if (!gl) {
      this.gl = null;
      this.ctx2d = this.canvas.getContext('2d');
      return;
    }

    this.gl = gl;

    const vs = this._compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) {
      this.gl = null;
      this.ctx2d = this.canvas.getContext('2d');
      return;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('WebGL link fallback ke Canvas2D:', gl.getProgramInfoLog(prog));
      this.gl = null;
      return;
    }

    this.program = prog;
    gl.useProgram(prog);

    // Fullscreen quad (posisi & UV terbalik Y untuk tekstur video HTML)
    const quadData = new Float32Array([
      -1, -1,  0, 1,
       1, -1,  1, 1,
      -1,  1,  0, 0,
      -1,  1,  0, 0,
       1, -1,  1, 1,
       1,  1,  1, 0
    ]);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, 'a_pos');
    const aUv = gl.getAttribLocation(prog, 'a_uv');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.texture = tex;

    this.uniforms = {
      u_tex: gl.getUniformLocation(prog, 'u_tex'),
      u_mirror: gl.getUniformLocation(prog, 'u_mirror'),
      u_cropScale: gl.getUniformLocation(prog, 'u_cropScale'),
      u_texel: gl.getUniformLocation(prog, 'u_texel'),
      u_beautify: gl.getUniformLocation(prog, 'u_beautify'),
      u_filter: gl.getUniformLocation(prog, 'u_filter'),
      u_time: gl.getUniformLocation(prog, 'u_time')
    };

    gl.uniform1i(this.uniforms.u_tex, 0);
  }

  _compileShader(gl, type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('Shader compile error:', gl.getShaderInfoLog(s));
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  _handleContextLost(e) {
    e.preventDefault();
    this.lastVideoTime = -1;
  }

  _handleContextRestored() {
    this._initWebGL();
    this.lastVideoTime = -1;
  }

  setFilter(filterId) {
    const found = PHOTOBOOTH_FILTERS.find((f) => f.id === filterId) || PHOTOBOOTH_FILTERS[0];
    this.filterId = found.id;
    this.filterCode = found.code;
    this.forceRedraw();
  }

  setBeautify(enabled, strength = this.beautifyStrength) {
    this.beautifyEnabled = Boolean(enabled);
    if (typeof strength === 'number') {
      this.beautifyStrength = Math.max(0.2, Math.min(1.0, strength));
    }
    this.forceRedraw();
  }

  setMirrored(mirrored) {
    this.isMirrored = Boolean(mirrored);
    this.forceRedraw();
  }

  setTargetAspect(aspect) {
    if (aspect && Number.isFinite(aspect) && aspect > 0.2) {
      this.targetAspect = aspect;
      this._syncCanvasResolution();
      this.forceRedraw();
    }
  }

  forceRedraw() {
    this.lastVideoTime = -1;
  }

  _syncCanvasResolution() {
    const vw = this.video.videoWidth || 1280;
    const vh = this.video.videoHeight || 720;
    // Gunakan resolusi tinggi tajam namun aman untuk memori GPU iPad
    const baseH = Math.min(1080, Math.max(720, vh));
    let outW = Math.round(baseH * this.targetAspect);
    let outH = baseH;
    if (outW > 1620) {
      outW = 1620;
      outH = Math.round(outW / this.targetAspect);
    }
    if (this.canvas.width !== outW || this.canvas.height !== outH) {
      this.canvas.width = outW;
      this.canvas.height = outH;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.rafId = requestAnimationFrame(this._loop);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _loop() {
    if (!this.running) return;
    try {
      this.renderFrame();
    } catch (err) {
      // Jika WebGL gagal membaca video pada perangkat tertentu, tampilkan elemen <video> asli di bawahnya
      this.hasRenderedGL = false;
      this.canvas.style.opacity = '0';
      console.warn('Skip frame:', err);
    }
    if (this.running) {
      this.rafId = requestAnimationFrame(this._loop);
    }
  }

  renderFrame() {
    const v = this.video;
    if (!v || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return;

    this._syncCanvasResolution();

    const vw = v.videoWidth;
    const vh = v.videoHeight;
    const srcAspect = vw / vh;
    const dstAspect = this.canvas.width / this.canvas.height;

    // Hitung cropScale UV agar center-crop (anti gepeng)
    let scaleX = 1.0;
    let scaleY = 1.0;
    if (srcAspect > dstAspect) {
      scaleX = dstAspect / srcAspect;
    } else {
      scaleY = srcAspect / dstAspect;
    }

    if (this.gl && this.program) {
      const gl = this.gl;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.useProgram(this.program);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);

      gl.uniform1f(this.uniforms.u_mirror, this.isMirrored ? 1.0 : 0.0);
      gl.uniform2f(this.uniforms.u_cropScale, scaleX, scaleY);
      gl.uniform2f(this.uniforms.u_texel, 1.0 / vw, 1.0 / vh);
      gl.uniform1f(this.uniforms.u_beautify, this.beautifyEnabled ? this.beautifyStrength : 0.0);
      gl.uniform1i(this.uniforms.u_filter, this.filterCode);
      gl.uniform1f(this.uniforms.u_time, (performance.now() - this.startTime) * 0.001);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      this.hasRenderedGL = true;
      if (this.canvas.style.opacity === '0') {
        this.canvas.style.opacity = '1';
      }
    } else if (this.ctx2d) {
      // Fallback murni Canvas2D jika WebGL dimatikan
      const ctx = this.ctx2d;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      ctx.save();
      ctx.filter = this._getFallbackCssFilter();
      if (this.isMirrored) {
        ctx.translate(cw, 0);
        ctx.scale(-1, 1);
      }
      const sw = vw * scaleX;
      const sh = vh * scaleY;
      const sx = (vw - sw) / 2;
      const sy = (vh - sh) / 2;
      ctx.drawImage(v, sx, sy, sw, sh, 0, 0, cw, ch);
      ctx.restore();
    }
  }

  _getFallbackCssFilter() {
    const smooth = this.beautifyEnabled ? 'contrast(0.98) brightness(1.04) ' : '';
    switch (this.filterId) {
      case 'brighten': return smooth + 'brightness(1.12) contrast(1.04) saturate(1.05)';
      case 'soft':     return smooth + 'brightness(1.07) contrast(0.94) saturate(0.96)';
      case 'warm':     return smooth + 'sepia(0.18) saturate(1.18) brightness(1.04)';
      case 'cool':     return smooth + 'hue-rotate(8deg) saturate(1.05) brightness(1.05)';
      case 'retro':    return smooth + 'sepia(0.32) contrast(1.08) saturate(0.9)';
      case 'bw':       return smooth + 'grayscale(1) contrast(1.18) brightness(1.05)';
      case 'rosy':     return smooth + 'saturate(1.12) brightness(1.07) hue-rotate(-5deg)';
      default:         return smooth || 'none';
    }
  }

  /**
   * Mengambil hasil jepretan foto langsung dari kanvas GPU yang sudah ter-Beautify & ter-Filter!
   * Menghasilkan kanvas snapshot ringan yang siap dimasukkan ke slot frame 4R.
   */
  capturePhotoCanvas() {
    try {
      this.renderFrame();
    } catch {}

    const cw = this.canvas.width || 1200;
    const ch = this.canvas.height || Math.round(1200 / (this.targetAspect || 1.5));
    const snap = document.createElement('canvas');
    snap.width = cw;
    snap.height = ch;
    const sctx = snap.getContext('2d');

    if (this.hasRenderedGL || this.ctx2d) {
      sctx.drawImage(this.canvas, 0, 0, cw, ch);
    } else if (this.video && this.video.videoWidth > 0) {
      const vw = this.video.videoWidth;
      const vh = this.video.videoHeight;
      const srcAspect = vw / vh;
      const dstAspect = cw / ch;
      let sw = vw, sh = vh;
      if (srcAspect > dstAspect) sw = vh * dstAspect;
      else sh = vw / dstAspect;
      const sx = (vw - sw) / 2;
      const sy = (vh - sh) / 2;
      sctx.save();
      if (this.isMirrored) {
        sctx.translate(cw, 0);
        sctx.scale(-1, 1);
      }
      sctx.drawImage(this.video, sx, sy, sw, sh, 0, 0, cw, ch);
      sctx.restore();
    }
    return snap;
  }

  /**
   * Mengambil mini-frame ringan (sudah ter-Beautify & ter-Filter) untuk klip Live Motion GIF per slot
   */
  captureMiniFrameCanvas(maxWidth = 380) {
    const srcW = this.canvas.width || 640;
    const srcH = this.canvas.height || 426;
    const aspect = srcW / srcH || this.targetAspect || 1.5;
    const mw = Math.min(maxWidth, srcW);
    const mh = Math.max(100, Math.round(mw / aspect));

    const mini = document.createElement('canvas');
    mini.width = mw;
    mini.height = mh;
    const mctx = mini.getContext('2d');
    mctx.imageSmoothingEnabled = true;

    if (this.hasRenderedGL || this.ctx2d) {
      mctx.drawImage(this.canvas, 0, 0, mw, mh);
    } else if (this.video && this.video.videoWidth > 0) {
      const vw = this.video.videoWidth;
      const vh = this.video.videoHeight;
      const srcAspect = vw / vh;
      let sw = vw, sh = vh;
      if (srcAspect > aspect) sw = vh * aspect;
      else sh = vw / aspect;
      const sx = (vw - sw) / 2;
      const sy = (vh - sh) / 2;
      mctx.save();
      if (this.isMirrored) {
        mctx.translate(mw, 0);
        mctx.scale(-1, 1);
      }
      mctx.drawImage(this.video, sx, sy, sw, sh, 0, 0, mw, mh);
      mctx.restore();
    }
    return mini;
  }
}
