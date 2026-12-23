import * as T from 'three';
import { bakeStatic, cylBetween } from '../../../shared/island-kit/kit.js';
import { loft, inlay } from '../../../shared/island-kit/loft.js';
import { applySurface } from '../../../shared/core/realMaterials.js';

const V = T.Vector3;
function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, mat);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

// The curved windshield and the rubber retaining strips share the same rim.
function windscreen(boat, rubber, metal) {
  const glass = new T.MeshPhysicalMaterial({
    color: '#294b68', metalness: .27, roughness: .084, clearcoat: 1, clearcoatRoughness: .095,
    side: T.DoubleSide, transparent: true, opacity: .71, depthWrite: false,
  });
  const point = (u,v) => new V(
    u * (.307 - .067*v),
    .863 + v*(.307 - .077*u**4) - .067*u*u,
    1.026 - .174*v - .115*u*u,
  );
  const surface = new T.PlaneGeometry(1,1,20,6);
  const {position,uv} = surface.attributes;
  for (let i=0;i<position.count;i++) {
    const p=point(2*uv.getX(i)-1,uv.getY(i));
    position.setXYZ(i,p.x,p.y,p.z);
  }
  surface.computeVertexNormals();
  part(boat,surface,glass).name='curved-windshield';
  for (const edge of [u=>point(u*2-1,1),u=>point(u*2-1,0),u=>point(-1,u),u=>point(1,u)]) {
    const path=new T.CatmullRomCurve3(Array.from({length:13},(_,i)=>edge(i/12)));
    part(boat,new T.TubeGeometry(path,16,.008,6),rubber);
  }
  for(const side of [-1,1]) {
    for(const v of [.1,.43,.78]) {
      const p=point(.979*side,v);
      part(boat,new T.SphereGeometry(.012,8,6),metal,p.x,p.y,p.z);
    }
    const lever = new T.CatmullRomCurve3([new V(.255*side,1.04,.731),new V(.319*side,1.066,.8),
      new V(.434*side,1.054,.814),new V(.532*side,1.052,.788)]);
    part(boat,new T.TubeGeometry(lever,12,.012,6),metal);
  }
}

// Shape the sleeve or trouser along a seated joint chain. Parallel transport
// keeps the texture and the elliptical cross section stable around the bend.
function suitPanel(rider, mat, samples, bands = []) {
  const curve = new T.CatmullRomCurve3(samples.map(([x,y,z])=>new V(x,y,z)));
  const steps = (samples.length-1)*3, sides = 12;
  const p=[],uv=[];
  const sections = new Map();
  const across=new V(1,0,0);
  for(let i=0;i<=steps;i++) {
    const t=i/steps, k=Math.min(samples.length-2,Math.floor(i/3));
    const r=T.MathUtils.lerp(samples[k][3],samples[k+1][3],i/3-k);
    const tangent=curve.getTangent(t), center=curve.getPoint(t);
    across.addScaledVector(tangent,-across.dot(tangent)).normalize();
    const front=new V().crossVectors(tangent,across);
    // Material boundaries share the same rings. No shells overlap at the cuffs.
    const material=bands.find(([lo,hi])=>i>lo && i<=hi)?.[2] ?? mat;
    if(!sections.has(material)) sections.set(material,[]);
    const indices=sections.get(material);
    for(let j=0;j<sides;j++) {
      const theta=2*Math.PI*j/sides;
      const q=center.clone().addScaledVector(across,r*Math.cos(theta)).addScaledVector(front,r*1.09*Math.sin(theta));
      p.push(...q);
      uv.push(j/sides,t*1.85);
      if(i===0) continue;
      const a=i*sides+j,b=i*sides+(j+1)%sides;
      indices.push(a-sides,b-sides,a, a,b-sides,b);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(Array.from(sections.values()).flat());
  geo.computeVertexNormals();
  for(const [material,indices] of sections) {
    if (!indices.length) continue;
    part(rider,sections.size===1 ? geo : geo.clone().setIndex(indices),material);
  }
}

// 船舷防擦条以水线两侧的同一组横断面为准。艏部上翘，尾部让出喷水推进器。
export function fairing(parent, paint, trim, rubber) {
  const boat = new T.Group();
  const alloy = new T.MeshStandardMaterial({ color: '#bdc8ca', metalness: 0.72, roughness: 0.31 });
  windscreen(boat,rubber,alloy);
  const line = [
    [-1.48, 0.22, 0.35],
    [-1.38, 0.22, 0.5],
    [-1.09, 0.21, 0.56],
    [-0.46, 0.21, 0.57],
    [0.32, 0.23, 0.57],
    [0.87, 0.296, 0.52],
    [1.27, 0.37, 0.4],
    [1.61, 0.445, 0.21],
    [1.8, 0.49, 0.065],
  ];
  part(
    boat,
    loft(
      line.map(([z, y, w]) => [z, y - 0.135, w * 0.955, 0.19]),
      0.82,
    ),
    rubber,
  );
  part(
    boat,
    loft(
      line.map(([z, y, w]) => [z, y + 0.044, w, 0.112]),
      0.53,
    ),
    paint,
  );
  part(
    boat,
    loft(
      line.map(([z, y, w]) => [z, y - 0.022, w + 0.013, 0.035]),
      0.44,
    ),
    trim,
  );
  const cowl = [
    [-1.16,.405,.21,.09],[-.88,.451,.312,.17],[-.31,.47,.286,.16],
    [.18,.49,.221,.15],[.36,.485,.312,.168],[.54,.483,.37,.201],
    [.74,.526,.417,.229],[.86,.53,.426,.233],[1.04,.546,.398,.217],
    [1.27,.54,.32,.17],[1.49,.534,.208,.104],[1.64,.522,.096,.049],
  ];
  const white = new T.MeshStandardMaterial({color:'#f7f1e3',roughness:.31,metalness:.32});
  part(boat, loft(cowl, .62, 36), paint);
  const strake = line.map(([z,y,w]) => [z,y+.044,w,.112]);
  for (const side of [-1,1]) {
    part(boat, inlay(cowl,.62,[[.38,-.86,-.76],[.71,-.55,.23],[.94,-.29,.448],
      [1.18,.04,.51],[1.46,.51,.567]],side), rubber);
    part(boat, inlay(cowl,.62,[[.42,-.582,-.562],[.71,.27,.39],[.94,.48,.57],
      [1.18,.534,.613],[1.46,.59,.613]],side,.012), white);
    part(boat, inlay(strake,.53,[[-1.37,.1,.45],[-.71,-.22,.31],[-.28,-.22,-.197]],side), rubber);
    part(boat, inlay(strake,.53,[[.415,-.224,-.21],[.9,-.18,.32],[1.4,-.094,.49],[1.711,.38,.481]],side),white);
    for (let k=0;k<6;k++) {
      const tread = part(boat,new T.BoxGeometry(.204,.011,.032),alloy,side*.395,.373,-.749+k*.123);
      tread.rotation.y = side * .28;
    }
    const mirror = part(boat,loft([[.698,.841,.038,.026],[.79,.856,.106,.049],[.901,.852,.081,.047],[.993,.82,.024,.009]]),rubber,side*.326);
    mirror.castShadow = true;
    part(boat,loft([[.738,.847,.077,.033],[.796,.874,.104,.039],[.917,.861,.066,.038],[.986,.814,.023,.011]]),paint,side*.326);
  }
  part(
    boat,
    loft([
      [-1.17, 0.643, 0.126, 0.045],
      [-1, 0.689, 0.254, 0.108],
      [-0.79, 0.703, 0.274, 0.1],
      [-0.51, 0.663, 0.234, 0.119],
      [-0.22, 0.644, 0.19, 0.102],
      [0.12, 0.67, 0.172, 0.09],
      [0.37, 0.686, 0.115, 0.038],
    ]),
    rubber,
  );
  part(
    boat,
    loft([
      [0.36, 0.634, 0.17, 0.076],
      [0.62, 0.745, 0.29, 0.16],
      [0.8, 0.805, 0.303, 0.16],
      [0.96, 0.77, 0.272, 0.117],
      [1.36, 0.65, 0.063, 0.032],
    ]),
    trim,
  );
  part(
    boat,
    loft([
      [0.61, 0.85, 0.21, 0.118],
      [0.72, 0.889, 0.26, 0.126],
      [0.94, 0.831, 0.244, 0.1],
      [1.1, 0.78, 0.118, 0.05],
    ]),
    rubber,
  );
  for (const s of [-1, 1]) {
    part(
      boat,
      loft([
        [-1.32, 0.34, 0.085, 0.02],
        [-0.83, 0.346, 0.135, 0.026],
        [0.2, 0.36, 0.136, 0.022],
        [0.51, 0.398, 0.086, 0.03],
      ]),
      rubber,
      s * 0.407,
    );
    for (let j = 0; j < 5; j++) {
      part(
        boat,
        new T.BoxGeometry(0.037, 0.106, 0.016),
        alloy,
        s * (0.433 - 0.007 * j),
        0.52 + j * 0.008,
        0.87 + 0.048 * j,
      ).rotation.x = 0.52;
    }
    part(
      boat,
      loft([
        [-1.38, 0.324, 0.06, 0.042],
        [-1.25, 0.398, 0.092, 0.067],
        [-0.86, 0.439, 0.057, 0.046],
        [-0.59, 0.358, 0.039, 0.016],
      ]),
      paint,
      s * 0.437,
    );
    const edge = new T.CatmullRomCurve3([
      new V(s * 0.52, 0.32, 0.35),
      new V(s * 0.507, 0.409, 0.79),
      new V(s * 0.377, 0.486, 1.27),
      new V(s * 0.15, 0.55, 1.66),
    ]);
    part(boat, new T.TubeGeometry(edge, 14, 0.028, 6), rubber);
    boat.add(cylBetween(new V(s * 0.235, 0.58, -1.1), new V(s * 0.245, 0.68, -1.29), 0.025, 0.035, alloy));
  }
  boat.add(cylBetween(new V(-0.245, 0.68, -1.29), new V(0.245, 0.68, -1.29), 0.031, 0.031, alloy));
  for (const [r, d, z, m] of [
    [0.154, 0.25, -1.48, rubber],
    [0.147, 0.054, -1.604, alloy],
    [0.112, 0.07, -1.61, rubber],
  ]) {
    part(boat, new T.CylinderGeometry(r, r, d, 16), m, 0, 0.147, z).rotation.x = Math.PI / 2;
  }
  for (const [r, z] of [
    [0.104, -1.642],
    [0.072, -1.65],
  ]) {
    part(boat, new T.TorusGeometry(r, 0.009, 5, 16), alloy, 0, 0.147, z);
  }
  bakeStatic(boat);
  parent.add(boat);
}

// 坐姿的髋、膝、肩、肘和握把按艇身坐标布置，切到第一人称时整组隐藏。
export function pilot(rider, paint, trim, black) {
  const neoprene = applySurface(new T.MeshStandardMaterial({ color: '#172737', roughness: 0.83 }), 'fabric', {
    strength: 0.42,
  });
  const visor = new T.MeshPhysicalMaterial({
    color: '#1e6389', metalness: .74, roughness: .115, clearcoat: 1, clearcoatRoughness: .065,
  });
  const jacket = applySurface(new T.MeshStandardMaterial({color:paint.color,roughness:.63}),
    'fabric',{strength:.56,repeat:[2.4,2.4]});
  const pad = (m, x, y, z, w, h, d) => part(rider, new T.SphereGeometry(1, 12, 8), m, x, y, z).scale.set(w, h, d);
  const limb = (m, a, b, r1, r2) => rider.add(cylBetween(new V(...a), new V(...b), r2, r1, m, 9));
  pad(neoprene, 0, 0.841, -0.198, 0.21, 0.143, 0.19);
  // 救生背心含收腰、领口、腰带和反光带。
  const chest = (m, rows) => part(rider, loft(rows, 0.76, 16).rotateX(-Math.PI / 2), m);
  chest(jacket, [
    [0.82, 0.17, 0.157, 0.113],
    [0.909, 0.13, 0.187, 0.15],
    [1.14, -0.006, 0.22, 0.147],
    [1.28, -0.076, 0.237, 0.132],
    [1.341, -0.107, 0.163, 0.103],
  ]);
  for (const y of [0.93, 1.05, 1.213]) {
    const w = 0.187 + (y - 0.9) * 0.153;
    chest(
      y > 1.2 ? trim : neoprene,
      [y - 0.021, y + 0.021].map((h) => [h, 0.13 - (h - 0.909) * 0.56, w + 0.008, 0.157]),
    );
  }
  limb(neoprene, [0, 1.28, 0.09], [0, 1.456, 0.174], 0.106, 0.087);
  for (const s of [-1, 1]) {
    const hip = [s * 0.13, 0.84, -0.212],
      knee = [s * 0.296, 0.676, 0.237],
      foot = [s * 0.36, 0.434, -0.065];
    suitPanel(rider,neoprene,[
      [...hip,.119],[s*.199,.803,-.078,.137],[s*.263,.74,.112,.111],
      [...knee,.094],[s*.317,.618,.205,.082],[s*.344,.524,.089,.074],[...foot,.055],
    ]);
    // Sealed side seam, ribbed cuffs and boot sole.
    const stitch = new T.CatmullRomCurve3([
      new V(s*.254,.875,-.212),new V(s*.343,.797,-.051),new V(s*.383,.737,.114),
      new V(s*.39,.697,.22)]);
    part(rider,new T.TubeGeometry(stitch,13,.006,5),trim);
    for(const h of [0,.025,.05]) limb(black,[s*.352,.469+h,.003+h],[s*.351,.482+h,.019+h],.067,.068);
    pad(black, s * 0.36, 0.423, 0.005, 0.078, 0.065, 0.168);
    pad(trim, s * 0.36, 0.393, 0.012, 0.08, 0.021, 0.162);
    const shoulder = [s * 0.211, 1.254, 0.076],
      elbow = [s * 0.332, 1.048, 0.335],
      grip = [s * 0.431, 1.036, 0.72];
    suitPanel(rider,neoprene,[
      [...shoulder,.083],[s*.261,1.196,.17,.092],[s*.307,1.092,.283,.065],
      [...elbow,.068],[s*.359,1.052,.436,.076],[s*.404,1.042,.586,.053],[...grip,.041],
    ], [[4,5,trim],[11,14,jacket],[14,15,trim],[16,18,black]]);
    pad(black,...grip,.073,.078,.077);
    for(let i=-1;i<=2;i++) {
      pad(black,s*(.424+.029*i),1.042,.78,.018,.052,.029);
      pad(trim,s*(.424+.029*i),1.083,.752,.012,.013,.021);
    }
    limb(neoprene, [s * 0.106, 1.04, -0.092], [s * 0.14, 1.302, -0.031], 0.028, 0.028);
  }
  // A continuous shell, wraparound visor, chin guard and recessed vents.
  chest(black, [[1.37,-.226,.124,.114],[1.412,-.252,.155,.157],[1.537,-.222,.176,.192],[1.62,-.209,.163,.152]]);
  chest(paint, [[1.438,-.142,.124,.093],[1.535,-.162,.174,.138],[1.614,-.21,.179,.189],
    [1.663,-.206,.146,.164],[1.701,-.204,.089,.097],[1.714,-.204,.032,.034]]);
  chest(visor,[[1.491,-.269,.156,.139],[1.524,-.26,.174,.17],[1.581,-.249,.18,.181],[1.605,-.244,.17,.163]]);
  chest(paint,[[1.391,-.281,.124,.14],[1.431,-.277,.156,.163],[1.476,-.277,.156,.141]]);
  for(const y of [1.418,1.439,1.46]) pad(black,0,y,.44-(y>1.44?.011:0),.051,.005,.009);
  for (const s of [-1, 1]) pad(trim, s * 0.17, 1.533, 0.235, 0.013, 0.035, 0.035);
  for (const s of [-1, 1]) {
    // Separate protective shoulder cap, reflective forearm panel and knee shell.
    pad(black, s*.217,1.247,.087,.089,.095,.088);
    pad(paint, s*.243,1.254,.089,.071,.092,.084);
    for (const y of [.944,1.07]) {
      part(rider,new T.BoxGeometry(.053,.062,.026),black,s*.104,y,.052+.55*(y-.944));
    }
    pad(black,s*.313,.687,.259,.093,.101,.077);
    pad(paint,s*.366,.689,.26,.052,.071,.066);
    for (const y of [1.514,1.557]) {
      part(rider,new T.CylinderGeometry(.021,.021,.014,10),neoprene,s*.18,y,.227).rotation.z=Math.PI/2;
    }
    pad(black,s*.146,1.465,.31,.029,.04,.085);
    for (let i=0;i<3;i++) pad(trim,s*.157,1.461,.301+.024*i,.019,.017,.006);
  }
  const crest = new T.CatmullRomCurve3([new V(0,1.581,.38),new V(0,1.684,.319),
    new V(0,1.72,.21),new V(0,1.669,.094),new V(0,1.571,.033)]);
  part(rider,new T.TubeGeometry(crest,19,.023,7),black);
  for (const s of [-1,1]) part(rider,new T.TubeGeometry(crest,19,.009,6),trim,s*.032);
  for (const y of [.912,1.05]) part(rider,new T.BoxGeometry(.111,.066,.044),black,0,y,.037+(y-.912)*.52);
  bakeStatic(rider);
}
