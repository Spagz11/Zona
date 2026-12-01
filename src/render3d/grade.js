// Final image pass: the scene is rendered in HDR to an off-screen buffer, then
// tone-mapped and colour graded here in one full-screen pass. The grade is
// modelled on DayZ's look: slightly desaturated, cool shadows and warm
// highlights, gently lifted blacks, soft contrast and a light vignette.

import * as THREE from '../../lib/three.module.min.js';

export class Grade {
  constructor(renderer, quality) {
    this.renderer = renderer;
    const gl2 = renderer.capabilities.isWebGL2;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: gl2 ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true, samples: gl2 && quality === 'high' ? 4 : 0 });
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: this.rt.texture }, exposure: { value: 1.0 }, sat: { value: 0.84 }, aspect: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float exposure; uniform float sat; uniform float aspect;
        varying vec2 vUv;
        // ACES filmic (same fit three.js uses)
        vec3 gradeRRT(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
        vec3 gradeAces(vec3 c) {
          const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
          const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
          c *= exposure / 0.6;
          return clamp(OUT * gradeRRT(IN * c), 0.0, 1.0);
        }
        vec3 gradeSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        void main() {
          vec3 c = gradeAces(texture2D(tDiffuse, vUv).rgb);
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, sat);                                              // a little desaturated
          c *= mix(vec3(0.92, 0.98, 1.06), vec3(1.05, 1.0, 0.93), smoothstep(0.02, 0.45, l));   // cool shadows, warm highlights
          c = c * 0.97 + vec3(0.006, 0.008, 0.009);                              // lifted blacks
          vec3 s = gradeSRGB(c);
          s = mix(s, s * s * (3.0 - 2.0 * s), 0.18);                             // soft S-curve
          vec2 v = (vUv - 0.5) * vec2(aspect, 1.0);
          s *= 1.0 - 0.32 * pow(clamp(length(v) * 1.15, 0.0, 1.0), 2.4);         // vignette
          gl_FragColor = vec4(s, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  setSize(w, h) {
    const pr = this.renderer.getPixelRatio();
    this.rt.setSize(Math.floor(w * pr), Math.floor(h * pr));
    this.mat.uniforms.aspect.value = w / h;
  }
  // draw the world and the first-person view, then grade to the screen
  render(scene, vmScene, cam) {
    const r = this.renderer;
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, cam);
    r.clearDepth();
    r.render(vmScene, cam);
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }
}
