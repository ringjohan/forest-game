import * as THREE from "three";

/**
 * Objects on this layer skip tone mapping and the grade (instrument displays, engine flames). They are
 * drawn straight to the screen after the composite, depth-tested against the scene.
 */
export const UNGRADED_LAYER = 7;

/**
 * Frame pipeline for every non-space view: the scene renders once into a multisampled HDR target,
 * then screen-space ambient occlusion grounds characters and objects (contact shadows under feet,
 * in clothing folds and where furniture meets the floor), and a filmic grade gives the muted,
 * slightly cool look before tone mapping and sRGB output.
 */
export class PostProcessing {
  private readonly sceneTarget: THREE.WebGLRenderTarget;
  private readonly aoTarget: THREE.WebGLRenderTarget;
  private readonly blurTarget: THREE.WebGLRenderTarget;
  private readonly aoMaterial: THREE.ShaderMaterial;
  private readonly blurMaterial: THREE.ShaderMaterial;
  private readonly compositeMaterial: THREE.ShaderMaterial;
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const depthTexture = new THREE.DepthTexture(1, 1);
    this.sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, samples: 4, depthTexture, depthBuffer: true,
    });
    const half = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.aoTarget = new THREE.WebGLRenderTarget(1, 1, half);
    this.blurTarget = new THREE.WebGLRenderTarget(1, 1, half);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    const depthUniforms = {
      tDepth: { value: depthTexture },
      logFar: { value: 1 },
      tanHalfFov: { value: new THREE.Vector2(1, 1) },
      depthTexel: { value: new THREE.Vector2(1, 1) },
    };
    this.aoMaterial = fullscreen({
      ...depthUniforms,
      resolution: { value: new THREE.Vector2(1, 1) },
      projScale: { value: 1 },
      radius: { value: 0.55 },
      intensity: { value: 1.1 },
      bias: { value: 0.012 },
      fadeDistance: { value: 90 },
    }, `${DEPTH}
      uniform vec2 resolution;
      uniform float projScale;
      uniform float radius;
      uniform float intensity;
      uniform float bias;
      uniform float fadeDistance;
      #define SAMPLES 14
      #define TURNS 7.0

      void main() {
        vec2 uv0 = depthUv(vUv);
        float w = viewDepth(uv0);
        if (w > fadeDistance) { gl_FragColor = vec4(1.0, w, 0.0, 1.0); return; }
        vec3 P = viewPosition(uv0, w);
        // Pick the flatter neighbour on each axis so silhouettes do not smear the reconstructed normal.
        vec3 pr = surfacePoint(uv0 + vec2(depthTexel.x, 0.0));
        vec3 pl = surfacePoint(uv0 - vec2(depthTexel.x, 0.0));
        vec3 pu = surfacePoint(uv0 + vec2(0.0, depthTexel.y));
        vec3 pd = surfacePoint(uv0 - vec2(0.0, depthTexel.y));
        vec3 dx = abs(pr.z - P.z) < abs(P.z - pl.z) ? pr - P : P - pl;
        vec3 dy = abs(pu.z - P.z) < abs(P.z - pd.z) ? pu - P : P - pd;
        vec3 N = normalize(cross(dx, dy));
        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float pixels = clamp(radius * projScale / w, 3.0, 72.0);
        float r2 = radius * radius;
        float sum = 0.0;
        for (int i = 0; i < SAMPLES; i++) {
          float alpha = (float(i) + 0.5) / float(SAMPLES);
          float angle = alpha * TURNS * 6.2831853 + noise * 6.2831853;
          vec2 uv = vUv + vec2(cos(angle), sin(angle)) * alpha * pixels / resolution;
          if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
          vec3 v = surfacePoint(uv) - P;
          float vv = dot(v, v);
          float vn = dot(v, N);
          float f = max(r2 - vv, 0.0);
          // Surfaces far in front (a head before a wall) do not darken what is behind them.
          float thickness = 1.0 - smoothstep(0.2, 0.45, v.z);
          sum += f * f * f * thickness * max((vn - bias * (1.0 + w * 0.02)) / (0.01 * r2 + vv), 0.0);
        }
        float ao = max(0.0, 1.0 - sum * intensity * 5.0 / (r2 * r2 * r2 * float(SAMPLES)));
        ao = mix(ao, 1.0, smoothstep(fadeDistance * 0.55, fadeDistance, w));
        gl_FragColor = vec4(ao, w, 0.0, 1.0);
      }`);

    this.blurMaterial = fullscreen({
      tAO: { value: null },
      direction: { value: new THREE.Vector2(1, 0) },
    }, `
      uniform sampler2D tAO;
      uniform vec2 direction;
      void main() {
        vec2 center = texture2D(tAO, vUv).rg;
        float total = 0.0;
        float weights = 0.0;
        for (int i = -4; i <= 4; i++) {
          vec2 s = texture2D(tAO, vUv + direction * float(i)).rg;
          float spatial = exp(-float(i * i) / 10.0);
          float range = abs(s.g - center.g) / (0.04 + center.g * 0.03);
          float w = spatial * max(0.0, 1.0 - range);
          total += s.r * w;
          weights += w;
        }
        gl_FragColor = vec4(total / max(weights, 1e-4), center.g, 0.0, 1.0);
      }`);

    this.compositeMaterial = fullscreen({
      ...depthUniforms,
      tColor: { value: this.sceneTarget.texture },
      tAO: { value: this.blurTarget.texture },
      aoTexel: { value: new THREE.Vector2(1, 1) },
      saturation: { value: 0.86 },
      contrast: { value: 1.08 },
    }, `${DEPTH}
      uniform sampler2D tColor;
      uniform sampler2D tAO;
      uniform vec2 aoTexel;
      uniform float saturation;
      uniform float contrast;

      float upsampledOcclusion(float w) {
        // Joint bilateral upsample: only half-resolution texels at the same depth contribute.
        vec2 base = (floor(vUv / aoTexel - 0.5) + 0.5) * aoTexel;
        vec2 f = fract(vUv / aoTexel - 0.5);
        float total = 0.0;
        float weights = 0.0;
        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
          vec2 s = texture2D(tAO, base + vec2(float(x), float(y)) * aoTexel).rg;
          float bilinear = (x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y);
          float depth = 1.0 / (1e-3 + abs(s.g - w) / max(w, 0.1));
          float weight = bilinear * depth;
          total += s.r * weight;
          weights += weight;
        }
        return weights > 0.0 ? total / weights : 1.0;
      }

      void main() {
        vec3 color = texture2D(tColor, vUv).rgb;
        float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
        float ao = upsampledOcclusion(viewDepth(vUv));
        // Occlusion only removes sky and bounce light: brightly sunlit pixels keep most of their
        // light, and lamps, windows and bulbs emit their own.
        ao = mix(ao, 1.0, 0.55 * smoothstep(0.35, 1.2, luma));
        ao = mix(ao, 1.0, smoothstep(1.4, 4.0, luma));
        color *= ao;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        vec3 c = max(gl_FragColor.rgb, 0.0);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, saturation);
        // Cool, slightly green-blue shadows and warm highlights, like graded film stock.
        c *= mix(vec3(0.93, 0.985, 1.04), vec3(1.035, 1.0, 0.95), smoothstep(0.04, 0.65, l));
        vec3 g = pow(c, vec3(1.0 / 2.2));
        g = clamp((g - 0.5) * contrast + 0.5, 0.0, 1.0);
        g = mix(g, g * g * (3.0 - 2.0 * g), 0.12);
        gl_FragColor.rgb = pow(g, vec3(2.2));
        #include <colorspace_fragment>
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        // Hand the scene depth to the screen so ungraded overlays are hidden behind geometry.
        gl_FragDepth = texture2D(tDepth, vUv).x;
      }`);
    this.compositeMaterial.depthTest = true;
    this.compositeMaterial.depthWrite = true;
    this.compositeMaterial.depthFunc = THREE.AlwaysDepth;
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    const w = Math.max(1, Math.floor(width * pixelRatio));
    const h = Math.max(1, Math.floor(height * pixelRatio));
    this.sceneTarget.setSize(w, h);
    const hw = Math.max(1, Math.floor(w / 2));
    const hh = Math.max(1, Math.floor(h / 2));
    this.aoTarget.setSize(hw, hh);
    this.blurTarget.setSize(hw, hh);
    this.aoMaterial.uniforms.resolution.value.set(hw, hh);
    this.aoMaterial.uniforms.depthTexel.value.set(1 / w, 1 / h);
    this.compositeMaterial.uniforms.depthTexel.value.set(1 / w, 1 / h);
    this.compositeMaterial.uniforms.aoTexel.value.set(1 / hw, 1 / hh);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, ungraded = false): void {
    const renderer = this.renderer;
    const layers = camera.layers.mask;
    camera.layers.disable(UNGRADED_LAYER);
    renderer.setRenderTarget(this.sceneTarget);
    renderer.render(scene, camera);
    camera.layers.mask = layers;
    const logFar = Math.log2(camera.far + 1);
    const p = camera.projectionMatrix.elements;
    for (const material of [this.aoMaterial, this.compositeMaterial]) {
      material.uniforms.logFar.value = logFar;
      material.uniforms.tanHalfFov.value.set(1 / p[0], 1 / p[5]);
    }
    this.aoMaterial.uniforms.projScale.value = this.aoTarget.height * 0.5 * p[5];
    this.pass(this.aoMaterial, this.aoTarget);
    this.blurMaterial.uniforms.tAO.value = this.aoTarget.texture;
    this.blurMaterial.uniforms.direction.value.set(1 / this.aoTarget.width, 0);
    this.pass(this.blurMaterial, this.blurTarget);
    this.blurMaterial.uniforms.tAO.value = this.blurTarget.texture;
    this.blurMaterial.uniforms.direction.value.set(0, 1 / this.aoTarget.height);
    this.pass(this.blurMaterial, this.aoTarget);
    this.compositeMaterial.uniforms.tAO.value = this.aoTarget.texture;
    this.pass(this.compositeMaterial, null);
    if (ungraded) this.renderUngraded(scene, camera);
  }

  private renderUngraded(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const renderer = this.renderer;
    const layers = camera.layers.mask;
    const background = scene.background;
    const autoClear = renderer.autoClear;
    const shadows = renderer.shadowMap.autoUpdate;
    camera.layers.set(UNGRADED_LAYER);
    // A colour background would clear the composited frame, and the shadows are already current.
    scene.background = null;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    try {
      renderer.render(scene, camera);
    } finally {
      camera.layers.mask = layers;
      scene.background = background;
      renderer.autoClear = autoClear;
      renderer.shadowMap.autoUpdate = shadows;
    }
  }

  private pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCamera);
  }
}

/**
 * Fades directional and spot shadows out over the outer tenth of their shadow map instead of
 * cutting them off at a hard line where the shadow camera ends.
 */
export function softenShadowEdges(): void {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes("shadowEdgeFade")) return;
  const test = "bool frustumTest = inFrustum && shadowCoord.z <= 1.0;";
  const result = "return mix( 1.0, shadow, shadowIntensity );";
  if (!chunk.includes(test) || !chunk.includes(result)) throw new Error("Skuggshadern har ändrats i three.js och kan inte tonas i kanten.");
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk
    .replace(test, `${test}
		vec2 shadowEdge = abs( shadowCoord.xy - 0.5 ) * 2.0;
		float shadowEdgeFade = smoothstep( 0.9, 1.0, max( shadowEdge.x, shadowEdge.y ) );`)
    .replace(result, "return mix( 1.0, shadow, shadowIntensity * ( 1.0 - shadowEdgeFade ) );");
}

/** Decodes three.js' logarithmic depth (gl_FragDepth = log2(1 + w) / log2(far + 1)) back to view space. */
const DEPTH = `
  uniform sampler2D tDepth;
  uniform float logFar;
  uniform vec2 tanHalfFov;
  uniform vec2 depthTexel;
  float viewDepth(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    return d >= 1.0 ? 1e6 : exp2(d * logFar) - 1.0;
  }
  vec3 viewPosition(vec2 uv, float w) {
    return vec3((uv * 2.0 - 1.0) * tanHalfFov * w, -w);
  }
  // Positions are rebuilt at the centre of the depth texel they were read from; any offset
  // between the two shows up as false occlusion bands on surfaces seen at grazing angles.
  vec2 depthUv(vec2 uv) {
    return (floor(uv / depthTexel) + 0.5) * depthTexel;
  }
  vec3 surfacePoint(vec2 uv) {
    vec2 c = depthUv(uv);
    return viewPosition(c, viewDepth(c));
  }
`;

function fullscreen(uniforms: Record<string, THREE.IUniform>, fragmentShader: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `varying vec2 vUv;\n${fragmentShader}`,
    depthTest: false,
    depthWrite: false,
  });
}
