import { coastalUniforms, coastalLightGLSL, lightOcean } from '../core/coastalLight.js';
import * as THREE from 'three';
import { islandHeightAt } from '../world/fields.js';
import { createOceanGrid, waveGLSL } from '../core/waterSurface.js';
import { cloudGLSL, skyUniforms } from '../core/realMaterials.js';
import { addGroundDetail } from '../core/surfaceDetail.js';
import { getSharedNoise } from '../core/noiseTexture.js';
import { buildRibbon, samplePath } from '../core/pathBuilder.js';
import { ISLAND_THEMES } from '../../islands/themes.js';

/* ================================================================== */
/*  四岛共用的程序化造景工具：地形、主题海水、小径、发光体              */
/* ================================================================== */

export function coastGLSL(id) {
  return ISLAND_THEMES[id]?.coastGLSL || ISLAND_THEMES.emerald.coastGLSL;
}

/** 给地形生成程序化地表贴图（主题配色，带多层噪声、海拔分带与主题细节） */
function paintTerrain(id, SIZE, TEX) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = TEX;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(TEX, TEX);
  const d = img.data;
  const hAt = (x, z) => islandHeightAt(id, x, z);
  const th = ISLAND_THEMES[id]?.palette || ISLAND_THEMES.emerald.palette;
  const hash = (x, z) => {
    const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    return n - Math.floor(n);
  };
  const vnoise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z);
    const fx = x - xi, fz = z - zi;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), e = hash(xi + 1, zi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v;
  };
  for (let py = 0; py < TEX; py++) {
    for (let px = 0; px < TEX; px++) {
      const x = ((px + 0.5) / TEX - 0.5) * SIZE;
      const z = ((py + 0.5) / TEX - 0.5) * SIZE;
      const h = hAt(x, z);
      const n1 = vnoise(x * 0.11 + 3.1, z * 0.11 + 7.7);
      const n2 = vnoise(x * 0.37 + 11.0, z * 0.37 + 2.0);
      const n3 = vnoise(x * 1.15 + 5.0, z * 1.15 + 9.0);
      const landK = Math.min(1, Math.max(0, (h - 0.55) / 0.55));
      const patch = 0.5 + 0.5 * Math.sin(x * 0.37 + Math.sin(z * 0.31) * 1.9) * Math.cos(z * 0.29 + x * 0.13);
      const g = hash(px * 1.7, py * 0.9) - 0.5;
      const sandMix = landK * landK * (3 - 2 * landK);
      // 植被三色混合（大尺度 + 中尺度）
      const vMix = Math.min(1, Math.max(0, patch * 0.55 + n1 * 0.6));
      const gA = th.grassA, gB = th.grassB;
      const gr = gA[0] + (gB[0] - gA[0]) * vMix;
      const gg = gA[1] + (gB[1] - gA[1]) * vMix;
      const gb = gA[2] + (gB[2] - gA[2]) * vMix;
      let r = th.sand[0] + (gr - th.sand[0]) * sandMix;
      let gg2 = th.sand[1] + (gg - th.sand[1]) * sandMix;
      let b = th.sand[2] + (gb - th.sand[2]) * sandMix;
      // 细碎色斑与草叶噪点
      const speck = (n2 - 0.5) * 26 + (n3 - 0.5) * 14;
      r += speck; gg2 += speck; b += speck * 0.8;
      // 花朵/落叶色点（草地）
      if (id === 'emerald' && n2 > 0.72 && n3 > 0.6) {
        r += 34; gg2 += 16; b += 6;
      }
      // 山顶裸岩（海拔 + 噪声扰动边界）
      const rockStart = id === 'emerald' ? 28 : id === 'cloudveil' ? 19 : id === 'dream' ? 16 : 8.5;
      const rockK = Math.min(1, Math.max(0, (h - rockStart + (n2 - 0.5) * 2.4) / 5.5));
      const rk = th.rock;
      r = r + (rk[0] + (n3 - 0.5) * 24 - r) * rockK;
      gg2 = gg2 + (rk[1] + (n3 - 0.5) * 24 - gg2) * rockK;
      b = b + (rk[2] + (n3 - 0.5) * 24 - b) * rockK;
      // 雪线（星梦与云阙的最高峰）
      if (id !== 'neon' && id !== 'emerald') {
        const snowStart = id === 'dream' ? 20.8 : 34.0;
        const snowy = Math.min(1, Math.max(0, (h - snowStart + (n2 - 0.5) * 1.6) / 3.2));
        r += (238 - r) * snowy; gg2 += (240 - gg2) * snowy; b += (246 - b) * snowy;
      }
      // 主题地表细节
      if (id === 'neon') {
        // 发光电路网格（只在陆地上）
        const gx = Math.abs(((x + 1000) % 6) - 3), gz = Math.abs(((z + 1000) % 6) - 3);
        const grid = Math.max(0, 1 - Math.min(gx, gz) / 0.55) * landK;
        r += grid * 10; gg2 += grid * 23; b += grid * 31;
        // 平台金属感：大块暗色分区
        const plate = Math.floor((x + 200) / 9) + Math.floor((z + 200) / 9);
        if (plate % 2 === 0 && landK > 0.5) { r -= 8; gg2 -= 8; b -= 8; }
      }
      if (id === 'dream') {
        // 星光草甸：紫色草地上散落荧光小点
        if (landK > 0.6 && n3 > 0.84) {
          r += 60; gg2 += 66; b += 40;
        }
      }
      if (id === 'cloudveil') {
        // 茶山与梯田色带（高海拔更翠绿）
        if (landK > 0.5 && h > 3 && h < 9 && n2 > 0.45) {
          r -= 10; gg2 += 14; b -= 6;
        }
      }
      // 沙滩颗粒 / 湿沙 / 海底
      const w = 1 - landK;
      const ripple = 0.5 + 0.5 * Math.sin(x * 1.5 + z * 0.22 + n1 * 4);
      r += (-14 + 14 * ripple + (n3 - 0.5) * 10) * w;
      gg2 += (-12 + 13 * ripple + (n3 - 0.5) * 10) * w;
      b += (-10 + 12 * ripple + (n3 - 0.5) * 10) * w;
      const wet = Math.min(1, Math.max(0, (0.35 - h) / 0.35)) * Math.min(1, Math.max(0, (h + 0.25) / 0.25));
      r += (th.rock[0] * 0.8 - r) * wet * 0.45;
      gg2 += (th.rock[1] * 0.8 - gg2) * wet * 0.45;
      b += (th.rock[2] * 0.8 - b) * wet * 0.45;
      const deepT = Math.min(1, Math.max(0, (-h - 0.15) / 2.4));
      r += (th.deep[0] - r) * deepT;
      gg2 += (th.deep[1] - gg2) * deepT;
      b += (th.deep[2] - b) * deepT;
      r += g * 9; gg2 += g * 9; b += g * 9;
      const i = (py * TEX + px) * 4;
      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, gg2));
      d[i + 2] = Math.max(0, Math.min(255, b));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** 主题地形网格 */
export function createThemeTerrain(id, { size = 132, seg = 260, texSize = 768 } = {}) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, islandHeightAt(id, pos.getX(i), pos.getZ(i)));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const map = paintTerrain(id, size, texSize);
  const mat = new THREE.MeshStandardMaterial({
    map, roughness: 0.94, metalness: id === 'neon' ? 0.28 : 0,
    emissive: id === 'neon' ? new THREE.Color('#123a52') : new THREE.Color('#000000'),
    emissiveIntensity: id === 'neon' ? 0.35 : 0,
    emissiveMap: id === 'neon' ? map : null,
  });
  addGroundDetail(mat, geo, id);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = `${id}-terrain`;
  return mesh;
}

/** 主题海水（与主题海岸线一致的浅滩/浪花 + 阳光波光 + 浅水焦散） */
export function createThemeWater(id, {
  deep = '#0b4a80', shallow = '#1a9db0', lagoon = '#63dcc8', foam = '#fff7ea',
  size = 560, seg = 180, sunColor = '#ffd08a', skyTop = '#2a5cbc', skyMid = '#e9a98c', horizon = '#ffc07a',
} = {}) {
  const noise = getSharedNoise();
  const geo = createOceanGrid(size, seg, 172, 5);
  const uniforms = {
    ...skyUniforms(),
    ...coastalUniforms(),
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.45, 0.55, 0.5).normalize() },
    uFogDensity: { value: 0.0036 },
    uHalfSize: { value: size * 0.5 },
    uDeep: { value: new THREE.Color(deep) },
    uShallow: { value: new THREE.Color(shallow) },
    uLagoon: { value: new THREE.Color(lagoon) },
    uFoam: { value: new THREE.Color(foam) },
    uSunColor: { value: new THREE.Color(sunColor) },
    uSkyTop: { value: new THREE.Color(skyTop) },
    uSkyMid: { value: new THREE.Color(skyMid) },
    uHorizon: { value: new THREE.Color(horizon) },
    uNoise: { value: noise },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    fog: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vW;
      varying vec3 vN;
      varying float vCrest;
      varying vec2 vIslandXZ;
      ${waveGLSL}
      void main(){
        vIslandXZ=position.xz;
        vec4 wp=modelMatrix*vec4(position,1.0);
        float r=length(vIslandXZ);
        float amp=mix(0.32,1.0,smoothstep(33.0,76.0,r));
        float shortWave=1.0-smoothstep(72.0,140.0,r);
        vec3 wave=oceanWave(vIslandXZ,uTime,vec4(0.34,0.28,0.16*shortWave,0.08*shortWave))*amp;
        wp.y+=wave.x;
        vCrest=wave.x;
        vN=normalize(vec3(-wave.y,1.0,-wave.z));
        vW=wp.xyz;
        gl_Position=projectionMatrix*viewMatrix*wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeep, uShallow, uLagoon, uFoam, uSunColor, uSkyTop, uSkyMid, uHorizon;
      uniform sampler2D uNoise;
      ${cloudGLSL}
  ${coastalLightGLSL}
      varying vec3 vW;
      varying vec3 vN;
      varying float vCrest;
      uniform vec3 uSunDir;
      uniform float uFogDensity, uHalfSize;
      varying vec2 vIslandXZ;
      ${coastGLSL(id)}
      void main(){
        // 岸线、泄湖、噪声都锚在岛内；视线、雾和细节衰减使用真实相机距离。
        vec2 xz=vIslandXZ;
        float dCam=distance(cameraPosition,vW);
        float dist=length(xz);
        float edge=coastEdge(xz);
        float t=uTime;
        vec4 nA=texture2D(uNoise,xz*0.05+vec2(t*0.02,-t*0.012));
        vec4 nB=texture2D(uNoise,xz*0.17+vec2(-t*0.03,t*0.02));
        vec4 nC=texture2D(uNoise,xz*0.52+vec2(t*0.06,t*0.045));
        vec2 g=(nA.rg-0.5)*0.7+(nB.rg-0.5)*0.5+(nC.rg-0.5)*0.32;
        float farT=smoothstep(45.0,200.0,dCam);
        g*=mix(.175,.041,farT);
        vec3 N=normalize(vN+vec3(g.x,0.0,g.y));
        vec3 V=normalize(cameraPosition-vW);
        vec3 R=reflect(-V,N);
        R.y=abs(R.y)+0.02;
        float shallowT=1.0-smoothstep(edge*0.62,edge+40.0,dist);
        float lagoonT=1.0-smoothstep(edge-2.0,edge+12.0,dist);
        vec3 col=mix(uDeep,uShallow,pow(shallowT,1.3));
        col=mix(col,uLagoon,pow(lagoonT,2.0)*0.92);
        float light=sunAtWater(vW);
        float caustic=causticLace(uNoise,xz+g*2.6,t);
        vec3 L=normalize(uSunDir);
        float diff=max(dot(N,L),0.);
        col*=.28+light*(.31+.57*diff);
        col+=uLagoon*caustic*.35*lagoonT*light*(1.-farT);
        float fres=.027+.973*pow(1.-clamp(dot(N,V),0.,1.),5.);
        vec3 rd=normalize(R);
        vec3 sky=mix(uHorizon,mix(uSkyMid,uHorizon,0.45),smoothstep(0.0,0.22,rd.y));
        sky=mix(sky,uSkyTop,smoothstep(0.16,0.62,rd.y));
        sky=realSky(sky,rd,L,0.56);
        ${id === 'neon' ? 'sky=mix(sky,uSkyMid,.86); sky=mix(sky,uHorizon*.74,farT);' : ''}
        vec3 refl=coastReflection(sky,vec3(vW.x,-.02,vW.z),N,dCam);
        col=mix(col,refl,clamp(.105+.83*fres,0.,.93));
        float spec=max(dot(N,normalize(V+L)),0.);
        col+=uSunColor*light*(.31+fres)*(.61*pow(spec,260.)+8.*pow(spec,1100.));
        // 岸线泡沫
        float shore=smoothstep(edge-2.2,edge+0.8,dist)*(1.0-smoothstep(edge+1.4,edge+8.0,dist));
        float period=0.5+0.5*sin(t*1.55-dist*0.85+nA.r*5.0);
        float shoreBreak=shore*(0.26+0.74*period);
        float foamNoise=smoothstep(0.32,0.72,nB.g*0.6+nC.b*0.4+(nC.g-0.5)*0.4);
        float crest=smoothstep(0.62,1.2,vCrest);
        float foam=clamp(crest*0.34+shoreBreak*0.84,0.0,1.0)*foamNoise;
        col=mix(col,uFoam*(.28+.72*light),foam*.42);
        float fog=1.0-exp(-pow(dCam*uFogDensity,2.0));
        float rim=smoothstep(0.52,1.0,${id !== 'neon' ? 'dist' : 'max(abs(xz.x),abs(xz.y))'}/uHalfSize);
        col=mix(col,uHorizon*.92,max(fog,rim));
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'theme-water';
  lightOcean(mesh, id === 'neon');
  mesh.position.y = -0.02;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return {
    mesh, uniforms,
    update(t) {
      uniforms.uTime.value = t;
    },
  };
}

/** 主题天空球（与主天空同构但配色随主题，支持星空/云量/极光等风格化参数） */
export function createThemeSky({
  sunset = 0,
  top = '#3f7fd6', mid = '#8fc7ea', horizon = '#d9f1ff', sun = '#fff2d0', sunDir = [-0.45, 0.55, 0.5],
  clouds = 0.7, cloudColor = '#ffffff', stars = 0.0, aurora = 0.0, auroraColor = '#7fe0ff', bands = 0.0, ring = 0.0,
} = {}) {
  const noise = getSharedNoise();
  const uniforms = {
    ...skyUniforms(),
    uTop: { value: new THREE.Color(top) },
    uMid: { value: new THREE.Color(mid) },
    uHorizon: { value: new THREE.Color(horizon) },
    uSun: { value: new THREE.Color(sun) },
    uCloudColor: { value: new THREE.Color(cloudColor) },
    uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
    uTime: { value: 0 },
    uClouds: { value: clouds },
    uStars: { value: stars },
    uNight: { value: 0 },
    uSunset: { value: sunset },
    uAurora: { value: aurora },
    uAuroraColor: { value: new THREE.Color(auroraColor) },
    uBands: { value: bands },
    uRing: { value: ring },
    uNoise: { value: noise },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    // 天空只跟随相机旋转，避免登岛环绕时日轮与屏幕眩光产生视差。
    vertexShader: `varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop,uMid,uHorizon,uSun,uSunDir,uCloudColor,uAuroraColor;
      uniform float uTime,uClouds,uStars,uAurora,uBands,uRing,uSunset,uNight;
      uniform sampler2D uNoise;
      ${cloudGLSL}
      varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        float h=d.y;
        vec3 col=mix(uHorizon,uMid,smoothstep(0.0,0.28,h));
        col=mix(col,uTop,smoothstep(0.20,0.78,h));
        col=realSky(col,d,uSunDir,mix(0.84,0.39,clamp(uStars+uAurora,0.0,1.0)));
        // 风格化色带（星梦）
        if(uBands>0.01 && h>0.0){
          float b=sin(h*22.0+uTime*0.15)*0.5+0.5;
          col=mix(col,col*1.18+uHorizon*0.10,b*uBands*0.12*smoothstep(0.0,0.3,h));
        }
        // 极光（霓虹）
        if(uAurora>0.01 && h>0.03){
          vec2 uv=d.xz/(h+0.35);
          float a1=texture2D(uNoise,uv*0.28+vec2(uTime*0.012,0.0)).g;
          float a2=texture2D(uNoise,uv*0.5-vec2(uTime*0.008,0.02)).r;
          float band=smoothstep(0.52,0.85,a1*0.6+a2*0.5);
          float curtain=sin(uv.x*7.0+uTime*0.3+uv.y*2.0)*0.5+0.5;
          col+=uAuroraColor*band*curtain*uAurora*smoothstep(0.03,0.3,h)*(1.0-smoothstep(0.45,0.8,h));
        }
        // 光环（星梦双月环/未来日环）
        if(uRing>0.01){
          float rd=abs(h-0.34);
          col+=uSun*uRing*(1.0-smoothstep(0.0,0.035,rd))*0.14;
        }
        float sd=max(dot(d,normalize(uSunDir)),0.0);
        col+=uSun*(pow(sd,12.0)*0.09+pow(sd,360.0)*0.62+smoothstep(0.99986,0.99996,sd)*2.4);
        if(uSunset>0.){
          vec3 sunset=mix(uHorizon,uMid,smoothstep(.01,.29,h));
          sunset=mix(sunset,uTop,smoothstep(.16,.67,h));
          float sheet=texture2D(uNoise,d.xz*1.3+vec2(h*5.+uTime*.003,h*2.)).r;
          col=mix(col,sunset*(.65+.56*sheet),uSunset*.63);
          col+=uSun*(.48*pow(sd,9.)+1.21*pow(sd,127.)+3.4*smoothstep(.99944,.99962,sd));
        }
        // 星空
        if(uStars>0.01 && h>0.06){
          vec3 n=floor(d*220.0);
          float st=fract(sin(dot(n,vec3(12.9898,78.233,37.719)))*43758.5453);
          float tw=step(0.9965,st)*smoothstep(0.06,0.4,h);
          col+=vec3(0.86,0.92,1.0)*tw*uStars*(0.55+0.45*sin(uTime*2.0+st*60.0));
        }
        // 云层
        if(h>0.01 && uClouds>0.01){
          vec2 uv=d.xz/(h+0.18)*0.62+vec2(uTime*0.004,uTime*0.002);
          float c=texture2D(uNoise,uv*0.6).r*0.6+texture2D(uNoise,uv*1.5).g*0.4;
          float cover=1.0-uClouds*0.45;
          c=smoothstep(cover,cover+0.24,c)*smoothstep(0.01,0.16,h)*(1.0-smoothstep(0.7,0.95,h));
          vec3 cc=mix(uCloudColor,uSun,0.18*pow(sd,4.0));
          col=mix(col,cc,c*mix(0.82,0.14,uCloudMix));
        }
        col=mix(uHorizon*0.92,col,smoothstep(-0.03,0.015,h));
        if(uNight>0.0){
          vec3 night=mix(vec3(.156,.108,.215),vec3(.021,.06,.19),smoothstep(.04,.52,h));
          night=mix(night,vec3(.004,.016,.071),smoothstep(.4,.95,h));
          vec2 uv=d.xz/(1.+max(h,0.));
          vec2 cell=uv*114.;
          float seed=texture2D(uNoise,(floor(cell)+.5)/512.).a;
          float star=step(.965,seed)*(1.-smoothstep(.015,.16,length(fract(cell)-.5)));
          night+=star*(.52+.24*sin(uTime*1.6+seed*435.))*smoothstep(.15,.5,h);
          float moon=distance(d,normalize(vec3(.34,.78,-.63)));
          vec3 light=vec3(1.,.94,.77);
          float maria=texture2D(uNoise,uv*15.).g;
          night+=light*(.33*exp(-moon*14.)+(1.08+1.67*maria)*(1.-smoothstep(.047,.049,moon)));
          vec2 wind=uv*vec2(1.4,3.8)+vec2(uTime*.003,0.);
          float veil=texture2D(uNoise,wind).r+.32*texture2D(uNoise,wind*1.6).g;
          night=mix(night,vec3(.28,.3,.5),.24*smoothstep(.68,1.13,veil));
          col=mix(col,night,uNight);
        }
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(360, 44, 26), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.name = 'theme-sky';
  return {
    mesh, uniforms,
    update(t) {
      uniforms.uTime.value = t;
    },
  };
}

/** 沿高度场铺设小径（可选石板/夯土贴图与路缘石厚度） */
export function createThemePaths(id, paths, {
  color = '#e6d3b0', edge = '#b88a56', halfWidth = 0.9, map = null,
  edgeHeight = 0.16, edgeWidth = 0.22,
} = {}) {
  const group = new THREE.Group();
  group.name = `${id}-paths`;
  const mat = new THREE.MeshStandardMaterial({
    color: map ? '#ffffff' : color, roughness: 0.9, metalness: 0, map: map || null,
  });
  const edgeMat = new THREE.MeshStandardMaterial({ color: edge, roughness: 0.88 });
  const yAt = (x, z) => Math.max(islandHeightAt(id, x, z), 0.2);
  for (const raw of paths) {
    const pts = samplePath(raw, 22);
    group.add(buildRibbon(pts, { halfWidth, lift: 0.07, yAt, material: mat, edgeMaterial: edgeMat, edgeHeight, edgeWidth }));
  }
  return group;
}

/** 沿高度场的地标模型摆放辅助 */
export function themeY(id) {
  return (x, z) => islandHeightAt(id, x, z);
}

export function mesh(geo, mat, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (opts.rotY) m.rotation.y = opts.rotY;
  if (opts.rotX) m.rotation.x = opts.rotX;
  if (opts.rotZ) m.rotation.z = opts.rotZ;
  if (opts.scale) m.scale.setScalar(opts.scale);
  m.castShadow = opts.castShadow !== false;
  m.receiveShadow = opts.receiveShadow !== false;
  return m;
}

/** 发光材质（用于全息/水晶/灯笼等） */
export function glowMat(color, intensity = 1.4, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: '#ffffff', emissive: color, emissiveIntensity: intensity,
    roughness: 0.25, metalness: 0.1, ...opts,
  });
}

/** 一张可更新的 Canvas 圆牌/横幅贴图 */
export function makeLabelTexture(text, { bg = '#22303c', fg = '#fff3d6', sub = '', w = 512, h = 128, icon = '', border = 'rgba(255,240,210,0.75)' } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = bg;
  const r = Math.min(h / 2, 24);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(4, 4, w - 8, h - 8, r); else ctx.rect(4, 4, w - 8, h - 8);
  ctx.fill();
  ctx.save();
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,0.14)');
  g.addColorStop(0.4, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const y = (i / 26) * h + Math.sin(i * 1.7) * 3;
    ctx.strokeStyle = i % 2 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y + 4, w * 0.6, y - 4, w, y); ctx.stroke();
  }
  ctx.restore();
  ctx.lineWidth = 5; ctx.strokeStyle = border; ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,240,210,0.25)';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(13, 13, w - 26, h - 26, Math.max(4, r - 8)); else ctx.rect(13, 13, w - 26, h - 26);
  ctx.stroke();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `bold ${sub ? Math.round(h * 0.32) : Math.round(h * 0.42)}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`;
  ctx.fillText(`${icon}${icon ? ' ' : ''}${text}`, w / 2, sub ? h * 0.4 : h * 0.52);
  if (sub) {
    ctx.font = `bold ${Math.round(h * 0.2)}px "PingFang SC","Hiragino Sans GB",sans-serif`;
    ctx.fillStyle = 'rgba(255,244,220,0.82)';
    ctx.fillText(sub, w / 2, h * 0.68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
