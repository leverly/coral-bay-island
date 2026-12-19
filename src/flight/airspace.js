import * as THREE from 'three';
import { skyUniforms } from '../shared/core/realMaterials.js';
import { getSharedNoise } from '../shared/core/noiseTexture.js';
import { ISLES, SEGMENTS } from './geography.js';
import { createScenery } from './scenery.js';

// The photographed hemisphere is always behind the terrain. No cloud volumes
// between the camera and the islands, or in the combat pass.
const weather = [
  // haze, zenith, sea, sunlight, sun slope (x, y), direct / sky intensity
  [0xa8d8eb, 0x337ec4, 0x08749a, 0xffe5bc, -.32, .245, 3, 1.6],
  [0xe2b899, 0x486a80, 0x215859, 0xffad61, .30, .165, 3.3, 1.4],
  [0xc4dde1, 0x5095b1, 0x167e81, 0xffefcb, -.24, .23, 2.8, 1.65],
  [0xe8bfcf, 0x7064ae, 0x4563a4, 0xffb99f, .25, .19, 3, 1.65],
  [0x9b85b9, 0x212b67, 0x17355e, 0xff7e83, -.3, .079, 1.6, 1.1],
];
const common = /* glsl */ `
  uniform vec3 uSun, uLight, uHaze, uBlue, uSea;
  uniform float uTime;
  uniform sampler2D uNoise;
  varying vec3 vRay;
  vec3 atmosphere(vec3 dir) {
    float air = exp(-max(dir.y,0.) * 9.);
    return mix(uBlue, uHaze * 1.55, air);
  }
`;
const output = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

function backdrop(scene, uniforms) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(55000, 32, 16), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vRay, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${common}
      uniform sampler2D uCloudMap;
      uniform float uCloudMix;
      void main() {
        vec3 dir = normalize(vRay);
        float s = clamp(dot(dir, uSun), 0., 1.);
        // Uncompress a telephoto strip of the panorama; its sun sits at (.5,.533).
        float az = atan(dir.x,-dir.z) - atan(uSun.x,-uSun.z);
        float v = .533 * max(dir.y,0.) / max(.19,uSun.y);
        v = min(v,.533) + .45 * (1.-exp(-max(0.,v-.533)*2.2));
        vec3 photo = texture2D(uCloudMap, vec2(.5+az*.33+.006*sin(uTime*.025),v)).rgb;
        vec3 base = atmosphere(dir);
        vec3 sky = photo * (vec3(.22) + 1.45*sqrt(base)) + base*.16;
        vec3 color = mix(base, sky, uCloudMix*.87*smoothstep(.01,.095,dir.y));
        color += uLight * (.14*pow(s,12.) + .54*pow(s,96.) + 1.42*pow(s,830.)
          + 9.*smoothstep(.99991,.99995,s));
        gl_FragColor = vec4(color,1.);
        ${output}
      }`,
  }));
  sky.name = 'Photographic sky';
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  scene.add(sky);

  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(100000, 100000).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vRay;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          vRay = vec3(position.x, -cameraPosition.y, position.z);
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vRay, 1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        ${common}
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D uShelf;
        uniform vec3 uIsle;
        uniform float uSector;
        uniform vec2 uShip;
        float sounding(vec2 p) {
          vec2 uv = (p - uIsle.xy) / uIsle.z;
          if (max(abs(uv.x), abs(uv.y)) > 1.) return 1.;
          uv = ((uv * .5 + .5) * ${SEGMENTS}. + .5) / ${SEGMENTS + 1}.;
          uv.y = (uv.y + uSector) / ${ISLES.length}.;
          return texture2D(uShelf, uv).r;
        }
        void main() {
          #include <logdepthbuf_fragment>
          vec3 dir = normalize(vRay);
          vec2 p = cameraPosition.xz + vRay.xz;
          float dist = length(vRay);
          vec2 drift = vec2(.72, -.28) * uTime;
          vec3 a = texture2D(uNoise,(p - drift * 1.9) / vec2(82.,32.)).rgb - .5;
          vec3 b = texture2D(uNoise,(p.yx + drift * 3.2) / vec2(172.,365.)).rgb - .5;
          vec3 c = texture2D(uNoise,(p - drift * 6.) / vec2(1300.,790.)).rgb - .5;
          float swell = a.b * .42 + b.g * .65 + c.r * .38;
          vec2 slope = a.rg*.26 + b.br*.19 + c.gb*.08;
          vec3 normal = normalize(vec3(slope.x,1.,slope.y));
          vec3 reflected = reflect(dir,normal);
          float fresnel = .046 + .39 * pow(1.-clamp(dot(-dir,normal),0.,1.),5.);
          float depth = sounding(p + slope*14.);
          float water = clamp(depth + c.b*.26 + b.r*.08,0.,1.);
          vec3 shoal = mix(vec3(.29,.86,.67), vec3(.015,.49,.44), smoothstep(.0,.39,water));
          vec3 sea = mix(shoal,uSea,smoothstep(.16,.91,water));
          sea *= 1. + swell*.43 + c.g*.29;
          sea = mix(sea, atmosphere(reflected), fresnel);
          // Broken reflection of the island facing the channel, and the carrier's wake.
          float coast = sounding(p - vec2(0.,350.+310.*swell));
          sea *= 1. - .39*(1.-coast);
          vec2 ship = p-uShip;
          ship.y -= .2*ship.x + a.b*8.;
          sea *= 1. - .62*(1.-smoothstep(.5,1.2,length(ship/vec2(81.,27.))));
          float wake = (1.-smoothstep(2.,14.,abs(abs(ship.y)-max(4.,12.-ship.x*.15))))
                     * smoothstep(-318.,-65.,ship.x) * (1.-smoothstep(35.,76.,ship.x));
          float sunDot = clamp(dot(reflected, uSun),0.,1.);
          sea += uLight * (.19*pow(sunDot,49.) + 4.4*pow(sunDot,925.));
          float breaker = 1.-smoothstep(.004,.054,depth + .024*swell);
          float foam = breaker*(.56+b.g*.6) + smoothstep(.46,.67,swell)*.54 + wake*(.45+b.g*.48);
          sea = mix(sea, vec3(1.05,1.23,1.28), clamp(foam,0.,.92));
          float aerial = exp(-dist * .000083)*(1.-smoothstep(17000.,45000.,dist));
          gl_FragColor = vec4(mix(uHaze*1.55, sea, aerial),1.);
          ${output}
        }`,
    }));
  ocean.name = 'Open ocean';
  ocean.renderOrder = -990;
  ocean.frustumCulled = false;
  scene.add(ocean);
}

export function createAirspace(scene) {
  scene.fog = new THREE.FogExp2(0xa8d8eb, .000118);
  const key = new THREE.DirectionalLight();
  const sky = new THREE.HemisphereLight(0xd8edff, 0x7fa1ad);
  scene.add(key, sky);
  const noise = getSharedNoise(), time = { value: 0 };
  const { shelf, islands } = createScenery(scene, noise, time);
  const uniforms = {
    ...skyUniforms(), uSun: { value: new THREE.Vector3() }, uTime: time, uNoise: { value: noise },
    uShelf: { value: shelf }, uIsle: { value: new THREE.Vector3() }, uSector: { value: -1 },
    uShip: { value: new THREE.Vector2() }, uLight: { value: key.color }, uHaze: { value: scene.fog.color },
    uBlue: { value: new THREE.Color() }, uSea: { value: new THREE.Color() },
  };
  backdrop(scene, uniforms);
  return {
    update(dt, time, camera, sector = 0, ship) {
      uniforms.uTime.value = time;
      if (ship) uniforms.uShip.value.set(ship.x, ship.z);
      if (uniforms.uSector.value === sector) return;
      uniforms.uSector.value = sector;
      const isle = ISLES[sector];
      islands.forEach((group, i) => { group.visible = i === sector; });
      uniforms.uIsle.value.set(isle.x, isle.z, isle.half);
      const [haze, blue, sea, light, x, y, direct, fill] = weather[sector];
      scene.fog.color.set(haze);
      uniforms.uSun.value.set(x, y, -1).normalize();
      uniforms.uBlue.value.set(blue);
      uniforms.uSea.value.set(sea);
      key.position.set(x * 2.7, .94, .31);
      key.color.set(light);
      key.intensity = direct;
      sky.color.set(0xd8edff).lerp(uniforms.uBlue.value, .26);
      sky.intensity = fill;
    },
  };
}
