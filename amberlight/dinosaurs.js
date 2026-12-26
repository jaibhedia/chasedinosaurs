import { T, V, PI, sin, cos, abs, group, mat, shine, lit, mesh, ball, flow, bake } from './shapes.js';
import { contact } from './effects.js';
import blueData from './art/doux.bin?url';
import redData from './art/mort.bin?url';

// A short view model keeps the claws in frame without rendering the inside of Doux.
export function forearms(camera, mort = false) {
  return [-1, 1].map((side) => {
    const arm = group(camera);
    const hide = mort ? 0xb74b24 : 0x144859;
    flow(
      arm,
      hide,
      [
        [side * 0.131, -0.124, 0.18, 0.067],
        [side * 0.06, -0.048, 0.092, 0.044],
        [0, 0, 0, 0.036],
        [0, 0.006, -0.052, 0.041],
      ],
      12,
    );
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.021,
        y = i * 0.013;
      flow(
        arm,
        hide,
        [
          [x, 0.003, -0.032, 0.021],
          [x * 1.31, y, -0.088, 0.016],
          [x * 1.38, y - 0.009, -0.13, 0.011],
        ],
        9,
      );
      flow(
        arm,
        0x201e24,
        [
          [x * 1.38, y - 0.009, -0.128, 0.013],
          [x * 1.42, y - 0.016, -0.158, 0.009],
          [x * 1.36, y - 0.049, -0.174, 0],
        ],
        9,
      );
    }
    for (let i = 0; i < 4; i++)
      flow(
        arm,
        mort ? (i % 2 ? 0x642818 : 0xdf7931) : i % 2 ? 0x152e43 : 0x207a77,
        [
          [side * 0.046, -0.023, 0.046 + i * 0.026, 0.019],
          [side * 0.146, -0.03, 0.095 + i * 0.029, 0.021],
          [side * 0.232, -0.046, 0.113 + i * 0.041, 0],
        ],
        8,
      );
    bake(arm);
    arm.rotation.y = side * 0.58;
    return arm;
  });
}

function posture(geo, m) {
  const pos = geo.attributes.position;
  const soft = (a, b, v) => T.MathUtils.smoothstep(v, a, b);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const head = soft(0.63, 1.59, -z) * soft(1.04, 1.67, y);
    const drop = head * ((m ? 0.13 : 0.265) + (m ? 0.146 : 0.095) * (-z - 1.68));
    const jaw = soft(1.59, 1.97, -z);
    const flex = soft(0.18, 1.38, z) * soft(0.95, 1.16, y);
    const hind = soft(0.12, 0.31, -x) * (1 - soft(0.38, 1.19, y));
    const reach = soft(0.32, 0.48, abs(x)) * (1 - soft(0.99, 1.45, y)) * soft(0.3, 0.66, -z);
    pos.setXYZ(
      i,
      x + flex * (m ? 0.06 : 0.23),
      y -
        drop +
        0.074 * flex -
        (m ? 0.025 : 0.119) * reach +
        jaw * (1.92 - y) * (m ? 0.068 : 0.24) +
        0.078 * hind,
      z - (m ? 0.067 : 0.184) * head - (x > 0 ? 0.154 : -0.035) * reach + (m ? 0.25 : 0.136) * hind,
    );
  }
  if (geo.index) geo.computeVertexNormals();
}

function hide(m) {
  const skin = new T.MeshStandardMaterial({ roughness: 0.63 });
  skin.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec3 rest;varying vec3 animal;\n' +
      s.vertexShader.replace('#include <begin_vertex>', 'animal=rest;\n#include <begin_vertex>');
    s.fragmentShader =
      `varying vec3 animal;
    float rand3(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
    float rumple(vec3 p){
      vec3 q=floor(p);vec3 f=fract(p);f=f*f*(3.-2.*f);
      vec3 x=vec3(1,0,0),y=x.yxz,z=x.yzx;
      return mix(mix(mix(rand3(q),rand3(q+x),f.x),mix(rand3(q+y),rand3(q+x+y),f.x),f.y),
        mix(mix(rand3(q+z),rand3(q+x+z),f.x),mix(rand3(q+y+z),rand3(q+x+y+z),f.x),f.y),f.z);
    }
    float stroke(float a,float w){return 1.-smoothstep(w,w+.013,abs(a));}
    ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    vec3 p=animal;
    float fine=rumple(121.*p), fleck=rumple(39.*p), tint=rumple(p*vec3(12.,13.,7.));
    float noise=(tint-.5)*.045+(fleck-.5)*.022+(fine-.5)*.013;
    float x=abs(p.x), y=p.y+noise,z=p.z+noise;
    vec3 indigo=${m ? 'vec3(.088,.018,.026)' : 'vec3(.009,.03,.064)'};
    vec3 body=${m ? 'vec3(.43,.086,.035)' : 'vec3(.027,.16,.235)'};
    vec3 blue=${m ? 'vec3(.69,.21,.055)' : 'vec3(.067,.332,.39)'};
    vec3 accent=${m ? 'vec3(.97,.48,.13)' : 'vec3(.34,.75,.679)'};
    vec3 bone=vec3(.66,.53,.337);
    float tail=smoothstep(.4,1.6,z);
    float spine=1.36-.207*tail+.34*smoothstep(2.,3.7,z)+.683*smoothstep(.83,1.53,-z);
    float lat=(y-spine)/mix(.407,.12,tail);
    float neck=smoothstep(.76,1.24,-z);
    float mask=smoothstep(1.31,1.65,-z);
    float low=1.-smoothstep(.34,.82,y);
    vec3 color=mix(blue,body,smoothstep(-.44,.47,lat));
    color=mix(color,indigo,.9*smoothstep(.36,.86,lat));
    float crosswind=z*17.-lat*1.8+sin(5.4*z)*.65+2.*tail;
    float bar=sin(crosswind)+.33*sin(2.05*crosswind+1.)+.14*sin(27.*y);
    float bands=smoothstep(.77,.92,bar+.75*lat+.38*tail-.32*sin(z*11.));
    color=mix(color,indigo,.79*bands);
    float shield=.02+.115*cos(z*6.5)+.15*smoothstep(.8,1.4,-z);
    color=mix(color,accent,stroke(lat-shield,.025+.069*tint)*(1.-smoothstep(.36,.67,x))*(1.-tail)*.89);
    color=mix(color,bone,(1.-smoothstep(-.56,-.41,lat))*(1.-smoothstep(.18,.357,x))*(1.-smoothstep(1.5,2.6,z)));
    float limb=smoothstep(.16,.32,x)*(1.-smoothstep(1.01,1.42,y))*(1.-smoothstep(1.05,1.17,y)*smoothstep(.69,1.06,z));
    vec3 leg=mix(indigo,body,smoothstep(.3,1.45,y));
    leg=mix(leg,blue,.39*tint);
    leg=mix(leg,indigo,stroke(sin(19.*(z+.46*y)+sin(9.*z)),.47)*smoothstep(.66,1.25,y)*.78);
    color=mix(color,leg,limb);
    color=mix(color,vec3(.061,.054,.054)+.079*tint,low);
    float line=2.126+.146*(z+1.7)+.028*sin(z*7.);
    vec3 face=mix(body,indigo,.82*smoothstep(2.035,2.266,y));
    face=mix(face,indigo,stroke(y-line,.072)*(smoothstep(-2.14,-1.81,z)));
    face=mix(face,accent,stroke(y-line-.099,.018)*(smoothstep(-1.97,-1.74,z)));
    face=mix(face,bone,.74*(1.-smoothstep(1.865,1.938,y)));
    face=mix(face,indigo,.82*stroke(y-line+.07,.019)*smoothstep(-1.85,-1.54,z));
    color=mix(color,face,mask);
    color*=.74+.47*fine+.31*(tint-.5)+.19*(fleck-.5);
    color*=1.-.26*stroke(sin(y*172.+sin(z*72.+x*88.)*.88),.077)*smoothstep(.38,.62,fleck);
    // Staggered pebble scales follow the direction of the lateral stripe.
vec2 sUV=vec2(z+.31*x,y-.08*sin(z*4.)+x*.53)*vec2(30.,38.);
sUV+=.165*vec2(fleck,tint);
sUV.x+=mod(floor(sUV.y),2.)*.5;
vec2 cell=fract(sUV)-.5;
float dist2=dot(cell,cell);
float resolved=1.-smoothstep(.39,1.3,length(fwidth(sUV)));
float bevel=(smoothstep(.042,.19,dist2)-smoothstep(.179,.26,dist2))*cell.y;
float relief=1.-smoothstep(.031,.33,dist2);
color*=1.+resolved*(.18*relief-.14+.47*bevel);
float flecks=pow(smoothstep(.58,.89,tint),3.)*smoothstep(.49,.72,fleck);
color+=flecks*accent*.41;
color*=1.-.19*(1.-smoothstep(.1,.62,y));
diffuseColor.rgb=color;

    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),.0,1.),3.);
       outgoingLight+=vec3(1.,.605,.291)*grazing*max(.0,dot(normal,normalize(vec3(-.65,.69,.13))))*1.18;
       outgoingLight+=diffuseColor.rgb*vec3(1.,.84,.68)*max(.0,dot(normal,normalize(vec3(.63,.7,.4))))*.56;
       #include <opaque_fragment>`,
        );
  };
  skin.customProgramCacheKey = () => (m ? 'umber' : 'ocean');
  return skin;
}
export async function runner(stage, m) {
  const g = group(stage),
    b = new Uint8Array(await (await fetch(m ? redData : blueData)).arrayBuffer());
  const count = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
  const coords = new Int16Array(b.buffer, b.byteOffset + 4, count * 3);
  const triangles = new Uint16Array(b.buffer, b.byteOffset + 4 + count * 6, (b.length - 4 - count * 6) / 2);
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    'position',
    new T.BufferAttribute(
      Float32Array.from(coords, (a) => a / 9000),
      3,
    ),
  );
  const index = triangles.slice();
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i];
    index[i] = index[i + 1];
    index[i + 1] = a;
  }
  geo.setIndex(new T.BufferAttribute(index, 1));
  geo.setAttribute('rest', geo.attributes.position.clone());
  posture(geo, m);
  const body = mesh(g, geo, hide(m));
  const detail = group(g);
  const deep = m ? 0x401d23 : 0x0b2539,
    mid = m ? 0x9f4021 : 0x175067,
    pale = m ? 0xcf6f31 : 0x38868c;
  const ochre = 0xd88737,
    ivory = 0xe7daba,
    black = 0x100f17,
    keratin = 0x25212a;
  const eye = shine(0xf9a425, 0.21),
    pupil = shine(0x090f14, 0.18);
  eye.emissive.setHex(0xda6012);
  eye.emissiveIntensity = 0.67;
  // Tapered, ridged vanes with a lighter edge and an opposing dark plane.
  function vane(start, end, width, c, tip, tilt = 0) {
    let a = V(...start),
      d = V(...end).sub(a);
    const across = V(cos(tilt), sin(tilt), 0);
    let up = d.clone().cross(across).normalize();
    const v = [],
      ix = [];
    for (let i = 0; i <= 9; i++) {
      let t = i / 9,
        mid = a
          .clone()
          .addScaledVector(d, t)
          .addScaledVector(up, 0.073 * sin(t * PI) * d.length());
      const w = width * (1 - t) * (0.68 + 1.18 * sin(PI * t));
      for (let j = 0; j < 5; j++) {
        v.push(
          ...mid
            .clone()
            .addScaledVector(across, (j - 2) * 0.5 * w)
            .addScaledVector(up, (1 - abs(j - 2) * 0.5) * w * 0.46)
            .toArray(),
        );
        const k = i * 5 + j;
        if (i && j) ix.push(k - 6, k - 1, k, k, k - 5, k - 6);
      }
    }
    let geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    geo.setIndex(ix);
    geo.computeVertexNormals();
    let material = mat(c);
    material.side = T.DoubleSide;
    mesh(detail, geo, material);
    if (tip)
      flow(
        detail,
        tip,
        [0, 0.36, 0.68, 0.97].map((t) => [
          ...a
            .clone()
            .addScaledVector(d, t)
            .addScaledVector(
              up,
              0.073 * sin(t * PI) * d.length() + width * (1 - t) * (0.68 + 1.18 * sin(PI * t)) * 0.46,
            )
            .toArray(),
          0.008 * (1 - t),
        ]),
        6,
        2,
      );
  }
  for (const j of [-1, 1]) {
    const f = m ? j * 1.18 : j;
    const orbit = group(detail, 0.201 * f, 2.127, -1.702);
    orbit.rotation.y = 0.29 * j;
    ball(orbit, black, 0, 0, 0, 0.042, 0.051, 0.079);
    ball(orbit, eye, 0.024 * j, 0, -0.013, 0.023, 0.039, 0.042);
    ball(orbit, pupil, 0.041 * j, 0.001, -0.02, 0.008, 0.031, 0.021);
    ball(orbit, lit(0xfffbcd), 0.047 * j, 0.018, -0.031, 0.005, 0.006, 0.006);
    flow(orbit, deep, [
      [0, 0.001, -0.095, 0.006],
      [0.026 * j, 0.029, -0.048, 0.014],
      [0.032 * j, 0.05, 0.017, 0.015],
      [0, 0.06, 0.102, 0.002],
    ]);
    flow(orbit, deep, [
      [0, -0.014, -0.084, 0.005],
      [0.019 * j, -0.046, -0.008, 0.011],
      [0.024 * j, -0.036, 0.044, 0.009],
      [0, 0.002, 0.099, 0],
    ]);
    ball(detail, black, f * 0.109, 2.047, -2.225, 0.013, 0.011, 0.031).rotation.x = -0.28;
    // lip, gum and inset teeth
    const jaw = [
      [0.007, 1.931, -2.335, 0.003],
      [0.089, 1.915, -2.29, 0.006],
      [0.13, 1.905, -2.208, 0.012],
      [0.134, 1.901, -2.119, 0.017],
      [0.141, 1.903, -1.982, 0.017],
      [0.169, 1.917, -1.837, 0.011],
      [0.197, 1.91, -1.724, 0.007],
      [0.209, 1.908, -1.615, 0.001],
    ];
    flow(
      detail,
      black,
      jaw.map(([x, y, z, r]) => [f * x, y, z, r * (m ? 1.26 : 1)]),
      10,
      4,
      0.57,
    );
    for (let i of m ? [1, 2, 5, 6, 8] : [2, 5]) {
      const z = -2.264 + i * 0.035,
        x = 0.125 + 0.042 * (i / 10) ** 2,
        y = 1.925 - 0.01 * sin(i * 0.51);
      let len = 0.031 + (m ? 0.014 : 0.004) * (1 + sin(i * 2.4));
      flow(
        detail,
        ivory,
        [
          [f * x, y, z, 0.01],
          [f * x, y - len * 0.53, z + 0.003, 0.007],
          [f * x * 0.98, y - len, z + 0.011, 0],
        ],
        7,
        3,
      );
    }
    if (!m) {
      for (let k = 0; k < 6; k++) {
        const t = k / 5;
        vane(
          [j * (0.077 + 0.14 * t), 2.282 - 0.136 * t, -1.636 + 0.155 * t],
          [j * (0.16 + 0.137 * t), 2.414 - 0.299 * t, -0.872 - 0.153 * t],
          0.076 - 0.023 * t,
          [deep, mid, pale, deep, mid, deep][k],
          k === 1 ? ochre : k === 3 ? 0x7ad1c3 : null,
          -j * t * 1.4,
        );
      }
      for (let k = 0; k < 7; k++) {
        let z = -1.39 + k * 0.106,
          y = 2.175 - k * 0.07;
        vane(
          [j * 0.035, y, z],
          [j * (0.09 + 0.023 * sin(k)), y + 0.074, z + 0.408],
          0.076,
          k % 3 ? deep : mid,
          k % 3 === 0 ? pale : null,
          -j * 0.41,
        );
      }
      for (let k = 0; k < 8; k++) {
        let z = (j > 0 ? -0.88 : -0.771) - 0.215 + 0.046 * k;
        vane(
          [j * 0.553, 1.031, z],
          [j * (0.64 + 0.055 * sin(k * 0.55)), 0.787 + 0.033 * k, z + 0.481 - 0.028 * k],
          0.053,
          k % 3 ? deep : mid,
          k % 4 === 0 ? pale : null,
          j * 1.12,
        );
      }
    } else {
      flow(
        detail,
        0x77503f,
        [
          [j * 0.216, 2.249, -1.68, 0.097],
          [j * 0.246, 2.352, -1.619, 0.091],
          [j * 0.308, 2.454, -1.534, 0.06],
          [j * 0.36, 2.559, -1.405, 0.001],
        ],
        9,
        5,
      );
      for (let i = 0; i < 6; i++)
        flow(
          detail,
          deep,
          [
            [j * 0.162, 2.23 - i * 0.074, -1.475 + i * 0.115, 0.066],
            [j * 0.209, 2.261 - i * 0.074, -1.398 + i * 0.115, 0.043],
            [j * 0.228, 2.297 - i * 0.074, -1.276 + i * 0.115, 0],
          ],
          8,
          4,
        );
    }
    let z0 = j === 1 ? -0.88 : -0.771;
    for (let i = -1; i <= 1; i++) {
      let x = j * (0.468 + i * 0.041),
        y = 0.761 + abs(i) * 0.038,
        z = z0 - 0.306 - i * 0.069;
      flow(
        detail,
        keratin,
        [
          [x, y + 0.013, z, 0.023],
          [x - j * 0.028, y - 0.034, z + 0.01, 0.019],
          [x - j * 0.035, y - 0.073, z + 0.069, 0],
        ],
        9,
      );
    }
    function talon(u, v, w, r) {
      if (j < 0) [v, w] = [0.61 * v + 0.793 * w, -0.793 * v + 0.61 * w];
      return [j * ((j < 0 ? 0.326 : 0.348) + u), (j < 0 ? 0.364 : 0.114) + v, (j < 0 ? 1.235 : 0.121) + w, r];
    }
    for (let i = 0; i < 2; i++) {
      let a = i * 0.117,
        b = i * 0.055 - 0.266;
      flow(
        detail,
        keratin,
        [
          talon(a, -0.056, b + 0.018, 0.038),
          talon(a, -0.048, b - 0.043, 0.028),
          talon(a + i * 0.019, -0.095, b - 0.124, 0.001),
        ],
        10,
      );
    }
    flow(
      detail,
      keratin,
      [
        talon(-0.129, 0.071, -0.177, 0.048),
        talon(-0.13, 0.11, -0.251, 0.04),
        talon(-0.135, 0.083, -0.306, 0.027),
        talon(-0.135, 0.001, -0.343, 0.001),
      ],
      12,
    );
  }
  if (!m) vane([0, 2.287, -1.592], [0, 2.433, -0.769], 0.09, deep, pale);
  else
    for (let i = 0; i < 11; i++) {
      let z = -0.78 + i * 0.195,
        y = [1.792, 1.833, 1.79, 1.725, 1.72, 1.723, 1.693, 1.604, 1.536, 1.476, 1.404][i];
      let w = 0.17 - i * 0.008;
      flow(
        detail,
        deep,
        [
          [0, y - 0.051, z, w * 0.72],
          [0, y + 0.041, z + 0.061, w * 0.57],
          [0, y + w, z + 0.145, 0.001],
        ],
        7,
        3,
        0.55,
      );
    }
  bake(detail);
  detail.children.forEach((o) => posture(o.geometry, m));
  const shade = contact(g, 1.85, 4.2, 0, 0, 0.69);
  const soles = [1, -1].map((side) => contact(g, 0.73, 1.03, side * 0.34, 0, 0.93));
  return { g, body, detail, shade, soles };
}
