import * as THREE from 'three';
import { getSharedNoise } from '../../shared/core/noiseTexture.js';
import { createRng } from '../../shared/core/rng.js';

// 横向掠过琴台，头朝 +X。用一组截面同时塑造圆吻、鲸腹、细尾柄和扁平鳍叶。
export function whaleSkin() {
  const positions = [], colors = [], indices = [];
  const back = new THREE.Color('#364684'), flank = new THREE.Color('#489ac1');
  const pearl = new THREE.Color('#fff3e6'), blue = new THREE.Color('#90ecff');
  const ink = new THREE.Color('#121435'), color = new THREE.Color();
  function loft(sections, sides, point) {
    let first = positions.length / 3;
    for (const section of sections) {
      for (let j = 0; j < sides; j++) {
        const a = j * 2 * Math.PI / sides;
        const [x, y, z, tint] = point(section, Math.cos(a), Math.sin(a), j);
        positions.push(x, y, z);
        colors.push(tint.r, tint.g, tint.b);
        if (section === sections[0]) continue;
        const p = first + j, q = first + (j + 1) % sides;
        indices.push(p - sides, q - sides, p, p, q - sides, q);
      }
      first += sides;
    }
  }
  // x、高度中心、垂直半径、侧向半径。腹面浅色纵褶一直延伸到下颌。
  const profile = [
    [-3.88, 0.09, 0.06, 0.05], [-3.57, 0.1, 0.15, 0.27], [-3.14, 0.09, 0.25, 0.22],
    [-2.58, 0.05, 0.35, 0.3], [-1.84, 0.04, 0.52, 0.47], [-1.18, 0.04, 0.73, 0.64],
    [-0.35, 0.01, 0.94, 0.82], [0.48, -0.02, 1.1, 1], [1.39, -0.02, 1.14, 1.08],
    [2.18, -0.01, 1.07, 1.03], [2.95, 0.04, 0.94, 0.91], [3.55, 0.08, 0.75, 0.76],
    [3.99, 0.11, 0.52, 0.52], [4.19, 0.1, 0.28, 0.31], [4.26, 0.1, 0, 0],
  ];
  loft(profile, 40, ([x, y, ry, rz], c, s, j) => {
    const pleat = c < -0.34 && x > -0.4 && j % 2;
    const k = pleat ? 0.975 : 1;
    color.copy(flank).lerp(back, THREE.MathUtils.smoothstep(c, -0.1, 0.7));
    if (c < -0.32) color.copy(pearl).multiplyScalar(pleat ? 0.68 : 1);
    if (x > 2.6 && (j === 12 || j === 28)) color.lerp(ink,.83);
    return [x, y + c * ry * k, s * rz * k, color];
  });
  for (const sign of [-1, 1]) {
    // 一对后掠的胸鳍和有深缺口的双叶尾鳍，沿翼尖逐渐收薄。
    const flipper = [[1.2, -0.29, 0.76, 0.42], [0.98, -0.55, 1.18, 0.45], [0.48, -0.88, 1.68, 0.36],
      [-0.25, -1.2, 2.07, 0.26], [-0.84, -1.32, 2.24, 0.13], [-1.26, -1.28, 2.26, 0]];
    const fluke = [[-3.63, 0.1, 0, 0.36], [-3.75, 0.13, 0.46, 0.54], [-3.99, 0.17, 1, 0.56],
      [-4.34, 0.2, 1.51, 0.42], [-4.64, 0.3, 1.91, 0.25], [-4.98, 0.5, 2.24, 0]];
    for (const fin of [flipper, fluke]) {
      loft(fin, 12, ([x, y, z, r], c, s) => [x + c * r, y + s * r * 0.26, z * sign,
        c > 0.8 || z > 1.9 ? blue : s > 0 ? back : flank]);
    }
  }
  loft([[-1.12, 0.63, 0.47], [-1.23, 0.85, 0.26], [-1.39, 1.13, 0.12], [-1.62, 1.3, 0]], 10,
    ([x, y, r], c, s) => [x + r * c, y, r * s * 0.32, back]);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // 正交的两个形变基叠成向后传播的摆尾波；每帧只需改两个权重，无 CPU 顶点重传。
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [0, Math.PI / 2].map(offset => {
    const delta = new Float32Array(positions.length);
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], z = Math.abs(positions[i + 2]);
      const tail = THREE.MathUtils.smoothstep(-x, 0, 4.9);
      const fin = x > -1.5 ? Math.max(0, z - 1.05) : 0;
      delta[i + 1] = 1.22 * tail * Math.sin(x * 0.81 + offset) + fin * 0.35 * Math.sin(offset + 1.2);
      delta[i] = 0.14 * tail * Math.cos(x * 0.81 + offset);
    }
    return new THREE.Float32BufferAttribute(delta, 3);
  });
  // 两组形变分别计算法线偏移，尾鳍摆动时高光也随弧度移动。
  geometry.morphAttributes.normal = geometry.morphAttributes.position.map(delta => {
    const bent = new THREE.BufferGeometry();
    bent.setIndex(geometry.index);
    const attr = geometry.attributes.position.clone();
    for (let i=0; i<attr.array.length; i++) attr.array[i] += delta.array[i];
    bent.setAttribute('position', attr);
    bent.computeVertexNormals();
    const n = bent.attributes.normal;
    for (let i=0; i<n.array.length; i++) n.array[i] -= geometry.attributes.normal.array[i];
    return n;
  });
  const skin = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.45, emissive: '#161d36',
  }));
  // 斑点锁在未形变的皮肤坐标上，随尾鳍摆动。腹部保留纵褶，两侧各有一只眼睛。
  skin.material.customProgramCacheKey=()=>'dream-whale-skin';
  skin.material.onBeforeCompile=shader=>{
    shader.uniforms.skinGrain={value:getSharedNoise()};
    shader.vertexShader='varying vec3 vSkin;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvSkin=position;');
    shader.fragmentShader='uniform sampler2D skinGrain; varying vec3 vSkin;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 q=vec2(vSkin.x*.35,vSkin.y*.72+abs(vSkin.z)*.27);
        vec3 skinTone=texture2D(skinGrain,q).rgb;
        float rim=smoothstep(-.19,.07,vSkin.y)*(1.-smoothstep(.35,.85,vSkin.y));
        float freckles=smoothstep(.7,.85,texture2D(skinGrain,q*2.5).b)*rim;
        diffuseColor.rgb*=.77+.38*skinTone.g+.18*skinTone.b;
        // 背上的两列珠光斑沿脊线收窄，乘坐视角也能看到皮肤细节。
        float throat = (1.-smoothstep(-.52,-.31,vSkin.y)) * smoothstep(-1.4,.83,vSkin.x);
        float groove = abs(fract(atan(abs(vSkin.z),-vSkin.y)*5.72 + skinTone.r*.095) - .5);
        diffuseColor.rgb *= 1. - throat * .34 * (1.-smoothstep(.01,.087,groove));
        float crest=smoothstep(.56,.87,vSkin.y);
        vec2 spot=vec2(vSkin.x*4.7,abs(vSkin.z)*5.2+.48*sin(vSkin.x*2.9));
        float marks=(1.-smoothstep(.06,.15,length(fract(spot)-.5)))*crest;
        diffuseColor.rgb+=vec3(.27,.84,1.)*(freckles+.83*marks);
        diffuseColor.rgb*=1.+.19*crest*(texture2D(skinGrain,vSkin.xz*1.8).g-.5);
      `);
  };
  const flecks=[];
  for (const s of [-1,1]){
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.114,14,10), new THREE.MeshStandardMaterial({color:ink,roughness:.11}));
    eye.position.set(2.62,-.13,s*.946);
    skin.add(eye);
    flecks.push(2.66,-.1,s*1.062);
    for (const [x,y,ry,rz] of profile.slice(6,12))
      for (const a of [.63,1.12]) flecks.push(x,y+ry*Math.cos(a),s*(rz*Math.sin(a)+.015));
  }
  const sparks = new THREE.BufferGeometry();
  sparks.setAttribute('position', new THREE.Float32BufferAttribute(flecks, 3));
  skin.add(new THREE.Points(sparks, new THREE.PointsMaterial({ color: '#cefffa', size: 0.095 })));
  return skin;
}

export function createSkyWhale(stage) {
  // 低云夹住鲸的出入点，整条航迹在南岸外、翼装航线下方。两排云只占一次实例绘制。
  const rng = createRng(1648);
  const clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ roughness: 1, emissive: '#6c5982' }), 84);
  const puff = new THREE.Object3D();
  for (let i = 0; i < clouds.count; i++) {
    const near = i % 2 === 0;
    puff.position.set(i * 0.61 - 25, rng.range(-0.55, 0.45), (near ? -16.5 : -25) + rng.range(-1, 1));
    puff.scale.set(rng.range(2.3, 4.8), rng.range(1.1, near ? 2.1 : 3.4), rng.range(1.9, 2.8));
    puff.updateMatrix();
    clouds.setMatrixAt(i, puff.matrix);
    clouds.setColorAt(i, new THREE.Color(near ? '#b4a4ed' : '#ffd9f4').multiplyScalar(rng.range(0.78, 1.05)));
  }
  const baseColors = clouds.instanceColor.clone();
  const shade = new THREE.Color();
  const whale = whaleSkin();
  whale.name = 'dream-sky-whale';
  whale.scale.setScalar(1.14);
  stage.add(clouds, whale);
  return {
    hide() {
      whale.visible = false;
      clouds.instanceColor.array.set(baseColors.array);
      clouds.instanceColor.needsUpdate = true;
    },
    swim(t) {
      const u = THREE.MathUtils.clamp((t - 0.45) / 6.55, 0, 1);
      const lift = Math.sin(u * Math.PI), beat = t * 3.4;
      whale.visible = true;
      whale.position.set(30 * u - 15, 8.4 * lift - 0.9 + 0.27 * Math.sin(beat), -20 + 4.4 * lift);
      whale.rotation.set(-0.41 + 0.2 * Math.sin(t * 1.72), -0.34 * Math.cos(u * Math.PI),
        0.46 * Math.cos(u * Math.PI) + 0.075 * Math.sin(beat));
      whale.morphTargetInfluences[0] = Math.cos(beat);
      whale.morphTargetInfluences[1] = Math.sin(beat);
      // 只在掠过时压暗近排云顶，模拟鲸影而不增加实时阴影贴图。
      for (let i = 0; i < clouds.count; i += 2) {
        const dx = clouds.instanceMatrix.array[i * 16 + 12] - whale.position.x;
        const shadow = 1 - 0.58 * lift * Math.exp(-dx * dx / 18);
        clouds.setColorAt(i, shade.fromBufferAttribute(baseColors, i).multiplyScalar(shadow));
      }
      clouds.instanceColor.needsUpdate = true;
      return whale.position;
    },
  };
}
