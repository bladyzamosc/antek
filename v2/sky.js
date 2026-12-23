// Słoneczne niebo: kopuła z gradientem i słońcem + kilkanaście niskopoligonowych chmur dryfujących z wiatrem.
import * as THREE from './lib/three.module.min.js';

export const SKY = { zenith: 0x4db2f0, horizon: 0xd9f2fd, sun: 0xffe9a8 }; // paleta prototypu: soczysty błękit + ciepły horyzont

export function buildSky(scene, sunDir) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1300, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { zen: { value: new THREE.Color(SKY.zenith) }, hor: { value: new THREE.Color(SKY.horizon) },
      sunCol: { value: new THREE.Color(SKY.sun) }, sunDir: { value: sunDir.clone().normalize() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 zen, hor, sunCol, sunDir; varying vec3 vDir;
      void main(){
        float h = max(vDir.y, 0.0);
        vec3 c = mix(hor, zen, pow(h, 0.55));
        float s = max(dot(vDir, sunDir), 0.0);
        c = mix(c, vec3(1.0, 0.93, 0.78), pow(1.0 - h, 6.0) * 0.45); // ciepły pas przy horyzoncie
        c += sunCol * (pow(s, 900.0) * 1.8 + pow(s, 40.0) * 0.4 + pow(s, 6.0) * 0.14); // tarcza + poświata
        if (vDir.y < 0.0) c = hor;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -1;
  scene.add(dome);

  // chmury: skupiska spłaszczonych kul, białe z jasnoniebieskim cieniem od spodu
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xb9cfe0, flatShading: true, fog: false }); // jasne, puszyste chmury
  const clouds = [];
  const R = (i, k) => { const x = Math.sin(i * 91.7 + k * 13.3) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 18; i++) {
    const g = new THREE.Group();
    const n = 4 + Math.floor(R(i, 1) * 4);
    for (let j = 0; j < n; j++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), cloudMat);
      const sx = 22 + R(i * 7 + j, 2) * 26;
      b.scale.set(sx, sx * 0.55, sx * 0.8);
      b.position.set((j - n / 2) * 22 + R(i, j + 3) * 10, R(i, j + 9) * 8, (R(i, j + 5) - 0.5) * 24);
      g.add(b);
    }
    const a = R(i, 20) * Math.PI * 2, d = 250 + R(i, 21) * 650;
    g.position.set(Math.cos(a) * d, 190 + R(i, 22) * 90, Math.sin(a) * d);
    g.rotation.y = R(i, 23) * Math.PI;
    scene.add(g); clouds.push(g);
  }
  const wind = new THREE.Vector3(3.5, 0, 1.2); // m/s - powolny dryf
  return {
    update(camera, dt) {
      dome.position.copy(camera.position);
      for (const c of clouds) {
        c.position.addScaledVector(wind, dt);
        // chmury krążą wokół gracza - gdy odpłyną za daleko, wracają z drugiej strony
        const dx = c.position.x - camera.position.x, dz = c.position.z - camera.position.z;
        if (Math.hypot(dx, dz) > 1000) { c.position.x = camera.position.x - dx * 0.9; c.position.z = camera.position.z - dz * 0.9; }
      }
    },
  };
}
