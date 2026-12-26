import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  Path,
  Shape,
  ExtrudeGeometry,
  CapsuleGeometry,
  Scene,
  OrthographicCamera,
  WebGLRenderer,
  Group,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  LatheGeometry,
  TorusGeometry,
  CylinderGeometry,
  SphereGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  BufferGeometry,
  Float32BufferAttribute,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// A little studio. Three light cards and an artificial horizon reflect in the varnish.
const vertexShader = `
varying vec3 n;
varying vec3 point;
void main(){
  n=normalMatrix*normal;
  point=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const fragmentShader = `
varying vec3 n;
varying vec3 point;
uniform vec3 base;
uniform float metal;
uniform float gloss;
float softbox(vec3 r,vec3 aim,vec3 s,float b){
  vec3 p=abs(r-aim)-s;
  return 1.-smoothstep(-b,b,max(max(p.x,p.y),p.z));
}
void main() {
  vec3 N=normalize(n);
  vec3 R=reflect(vec3(0.,0.,-1.),N);
  float edge=pow(1.-clamp(N.z,0.,1.),2.);
  float key=dot(N,normalize(vec3(-.65,.83,.66)))*.5+.5;
  float shadow=mix(.37,1.08,smoothstep(.03,.93,key));
  vec3 dark=vec3(.11,.12,.43);
  vec3 color=base*shadow+dark*(1.-shadow)*.56;
  color+=vec3(.12,.18,.27)*pow(max(0.,dot(N,normalize(vec3(.64,-1.,-.12)))),4.);
  color+=vec3(.145,.11,.08)*smoothstep(.7,1.,key);
  color+=vec3(.13,.11,.09)*smoothstep(.67,1.,key)*max(.0,point.y);
  float f=.5+.5*sin(6.*R.x+2.7*R.y+1.5*R.z);
  float chrome=.15+(.6+.25*f)*smoothstep(.02,.24,f);
  color=mix(color,base*chrome+vec3(.052,.073,.12),metal);
  float b=.028+.115*(1.-gloss);
  float spec=.72*softbox(R,vec3(-.56,.64,.41),vec3(.28,.11,.51),b)
   +.48*softbox(R,vec3(-.78,.41,.42),vec3(.055,.34,.51),b)
   +.88*softbox(R,vec3(.92,.26,.25),vec3(.056,.5,.22),b)
   +.61*softbox(R,vec3(.04,.785,-.47),vec3(.62,.10,.26),b)
   +.28*softbox(R,vec3(-.02,-.87,-.2),vec3(.72,.055,.48),b)
   +.26*pow(max(0.,dot(R,normalize(vec3(-.2,.7,.5)))),6.)
   +.42*pow(max(0.,dot(R,normalize(vec3(-.5,.4,.8)))),70.);
  color=mix(color,vec3(.67,.84,1.),edge*.65);
  color=mix(color,vec3(1.,.992,1.),clamp(spec*gloss,0.,1.));
  gl_FragColor=vec4(color,1.);
}`
function paint(hex, gloss = 0.66, metal = 0) {
  const rgb = new Vector3(hex >> 16, (hex >> 8) & 255, hex & 255).divideScalar(255)
  return new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { base: { value: rgb }, metal: { value: metal }, gloss: { value: gloss } },
  })
}
function piece(parent, geo, material, x = 0, y = 0, z = 0) {
  const part = new Mesh(geo, material)
  parent.add(part)
  part.position.set(x, y, z)
  return part
}
const lime = paint(0xceff16, 0.96)
function flower() {
  const item = new Group(),
    ring = 180,
    levels = 64,
    vertices = [],
    faces = []
  for (let j = 0; j <= levels; j++) {
    const phi = (j / levels - 0.5) * Math.PI
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * 2 * Math.PI,
        k = Math.cos(phi)
      const radius =
        k * (0.614 + (0.258 * Math.cos(6 * a) - 0.03 * Math.cos(12 * a)) * Math.pow(k, 0.32))
      vertices.push(Math.cos(a) * radius, Math.sin(a) * radius, 0.3 * Math.sin(phi))
      if (j === 0) continue
      const n = (j - 1) * ring + i,
        m = (j - 1) * ring + ((i + 1) % ring)
      faces.push(n, m, n + ring, m, m + ring, n + ring)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  piece(item, geo, paint(0xb188ff, 0.89))
  return item
}
function coil(isNight) {
  const item = new Group(),
    pts = [],
    mat = paint(isNight ? 0xde9cff : 0xb28cfe, 0.9, isNight ? 0.2 : 0)
  for (let i = 0; i <= 150; i++) {
    const t = i / 150,
      a = t * Math.PI * (isNight ? 4.6 : 5.7) + 0.4
    pts.push(new Vector3(1.7 * (t - 0.5), Math.sin(a) * 0.32, Math.cos(a) * 0.33))
  }
  piece(item, new TubeGeometry(new CatmullRomCurve3(pts), 240, 0.095, 24, false), mat)
  for (const p of [pts[0], pts.at(-1)])
    piece(item, new SphereGeometry(0.095, 24, 16), mat, p.x, p.y, p.z)
  return item
}
const spring = () => coil(false),
  loop = () => coil(true)
function star() {
  const item = new Group(),
    ring = 112,
    levels = 60
  const vertices = [],
    faces = []
  for (let j = 0; j <= levels; j++) {
    const phi = (j / levels - 0.5) * Math.PI
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * 2 * Math.PI
      const k = Math.cos(phi)
      const r = k * (0.6 + 0.232 * Math.cos(4 * a) * Math.pow(k, 0.32) + 0.03 * Math.cos(8 * a))
      vertices.push(Math.cos(a) * r, Math.sin(a) * r, 0.363 * Math.sin(phi))
      if (j === 0) continue
      const n = (j - 1) * ring + i,
        m = (j - 1) * ring + ((i + 1) % ring)
      faces.push(n, m, n + ring, m, m + ring, n + ring)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  piece(item, geometry, lime)
  return item
}
// Clock coordinates are local to the dial. All moving parts pivot around its center.
const PI = Math.PI,
  chrome = paint(0xdfdafa, 0.9, 0.82),
  purple = paint(0x8652ee, 0.83),
  sunset = paint(0xff571a, 0.86)
function rod(parent, a, b, r, mat, sides = 28) {
  const A = new Vector3(...a),
    B = new Vector3(...b),
    dir = B.clone().sub(A),
    C = A.clone().lerp(B, 0.5)
  const cylinder = piece(parent, new CylinderGeometry(r, r, dir.length(), sides), mat, ...C)
  cylinder.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize())
  return cylinder
}
function pathTube(parent, points, r, mat) {
  piece(parent, new TubeGeometry(new CatmullRomCurve3(points), 160, r, 18, false), mat)
  for (const p of [points[0], points.at(-1)])
    piece(parent, new SphereGeometry(r, 16, 12), mat, p.x, p.y, p.z)
}
function alarm() {
  const item = new Group(),
    clock = new Group()
  const ink = paint(0x261834, 0.32),
    cream = paint(0xfff6dd, 0.32),
    poppy = paint(0xff4711, 0.55)
  item.add(clock)
  clock.position.y = -0.065
  function disk(r, d, mat, z) {
    const part = piece(clock, new CylinderGeometry(r, r, d, 80), mat, 0, 0, z)
    part.rotation.x = PI / 2
  }
  function bezel(r, d, mat, z) {
    piece(clock, new TorusGeometry(r, d, 28, 92), mat, 0, 0, z)
  }
  disk(0.657, 0.3, sunset, 0)
  bezel(0.544, 0.123, sunset, -0.15)
  bezel(0.55, 0.114, sunset, 0.15)
  bezel(0.563, 0.019, chrome, 0.252)
  disk(0.523, 0.036, cream, 0.226)
  bezel(0.519, 0.018, poppy, 0.24)
  for (let i = 0; i < 12; i++) {
    const a = (PI * i) / 6,
      k = i % 3 === 0,
      r = k ? 0.416 : 0.44
    const mark = piece(
      clock,
      new RoundedBoxGeometry(k ? 0.046 : 0.029, k ? 0.121 : 0.075, 0.019, 2, 0.011),
      ink,
      r * Math.sin(a),
      r * Math.cos(a),
      0.25,
    )
    mark.rotation.z = -a
  }
  function hand(length, width, z, mat) {
    const pivot = new Group()
    pivot.position.z = z
    clock.add(pivot)
    piece(
      pivot,
      new RoundedBoxGeometry(width, length, 0.039, 4, width / 2),
      mat,
      0,
      length * 0.375,
      0,
    )
    return pivot
  }
  const short = hand(0.31, 0.072, 0.272, ink),
    long = hand(0.436, 0.054, 0.308, ink),
    seconds = hand(0.51, 0.024, 0.338, poppy)
  disk(0.065, 0.05, poppy, 0.359)
  disk(0.03, 0.018, chrome, 0.387)
  for (const sign of [-1, 1]) {
    rod(clock, [sign * 0.285, -0.46, 0], [sign * 0.395, -0.736, 0], 0.07, chrome)
    const foot = piece(clock, new SphereGeometry(0.087, 24, 16), purple, sign * 0.395, -0.722, 0)
    foot.scale.set(1.2, 0.7, 1.2)
    foot.rotation.z = sign * 0.41
    rod(clock, [sign * 0.31, 0.455, 0], [sign * 0.528, 0.783, 0], 0.035, chrome)
    const bell = new Group()
    clock.add(bell)
    bell.position.set(sign * 0.448, 0.615, 0)
    bell.rotation.z = -sign * 0.612
    piece(bell, new SphereGeometry(0.285, 48, 32, 0, 2 * PI, 0, PI / 2), purple).scale.y = 0.84
    piece(bell, new CylinderGeometry(0.276, 0.277, 0.03, 48), ink, 0, -0.013, 0)
    piece(bell, new TorusGeometry(0.278, 0.033, 20, 60), purple).rotation.x = PI / 2
    piece(bell, new SphereGeometry(0.059, 24, 16), chrome, 0, 0.24, 0)
  }
  rod(clock, [0, 0.64, 0], [0, 0.8, 0], 0.028, chrome)
  piece(clock, new RoundedBoxGeometry(0.198, 0.09, 0.11, 4, 0.044), chrome, 0, 0.8, 0)
  item.userData.play = (t) => {
    short.rotation.z = PI * 0.31 - 0.002 * t
    long.rotation.z = -PI * 0.285 - 0.016 * t
    seconds.rotation.z = -PI * (0.9 + Math.floor(t * 2) / 30)
    clock.rotation.z = t % 7 < 0.55 ? 0.068 * Math.sin(t * 46) : 0
  }
  return item
}
function reminder() {
  const item = new Group()
  const back = paint(0x6533de, 0.9),
    face = paint(0xfaf5ff, 0.42),
    cap = paint(0x9664ff, 0.94),
    dot = paint(0xbeb3f6, 0.57),
    accent = paint(0xff6017, 0.86)
  const base = (parent, x, y, z, w, h, d, r, mat) =>
    piece(parent, new RoundedBoxGeometry(w, h, d, 5, r), mat, x, y, z)
  base(item, 0, -0.04, 0, 1.43, 1.34, 0.4, 0.19, back)
  base(item, 0, -0.045, 0.158, 1.34, 1.21, 0.19, 0.096, face)
  base(item, 0, 0.389, 0.205, 1.37, 0.352, 0.199, 0.089, cap)
  for (const x of [-0.36, 0.36]) {
    piece(item, new TorusGeometry(0.158, 0.058, 20, 44), chrome, x, 0.61, 0.163).rotation.y = PI / 2
  }
  for (const y of [0.022, -0.293])
    for (const x of [-0.383, 0, 0.383]) {
      if (x === 0.383 && y < 0) continue
      base(item, x, y, 0.254, 0.192, 0.172, 0.07, 0.034, x === 0 && y > 0 ? accent : dot)
    }
  const done = new Group()
  item.add(done)
  done.position.set(0.56, -0.451, 0.366)
  piece(done, new CylinderGeometry(0.321, 0.321, 0.14, 60), lime).rotation.x = PI / 2
  piece(done, new TorusGeometry(0.285, 0.069, 24, 52), lime)
  pathTube(
    done,
    [
      new Vector3(-0.14, 0.005, 0.112),
      new Vector3(-0.051, -0.1, 0.105),
      new Vector3(0.149, 0.125, 0.11),
    ],
    0.041,
    paint(0x20244c, 0.35),
  )
  item.userData.play = (t) => {
    done.rotation.z = Math.sin(t * 1.6) * 0.12
    done.position.z = 0.392 + 0.075 * Math.sin(t * 1.7)
  }
  return item
}
function paperclip() {
  const item = new Group(),
    points = []
  const arc = (y, r, left) => {
    for (let i = 0; i <= 30; i++) {
      const a = (i / 30) * PI
      points.push(
        new Vector3(
          left + r * Math.cos(a) * (y > 0 ? 1 : -1),
          y + Math.sin(a) * r * (y > 0 ? 1 : -1),
          0.012 * Math.sin(a),
        ),
      )
    }
  }
  points.push(new Vector3(0.294, -0.41, 0))
  arc(0.54, 0.294, 0)
  arc(-0.57, 0.23, -0.064)
  arc(0.354, 0.167, -0.001)
  points.push(new Vector3(-0.168, -0.38, 0))
  pathTube(item, points, 0.055, paint(0xee97fe, 0.96, 0.29))
  return item
}
function pencil() {
  const item = new Group()
  const gold = paint(0xffc225, 0.76),
    wood = paint(0xffcc89, 0.24),
    black = paint(0x352a42, 0.38),
    pink = paint(0xff6694, 0.66)
  rod(item, [0, -0.58, 0], [0, 0.622, 0], 0.12, gold, 8)
  rod(item, [0, 0.608, 0], [0, 0.773, 0], 0.123, chrome, 48)
  for (const t of [0.615, 0.653, 0.737, 0.77])
    piece(item, new TorusGeometry(0.124, 0.009, 14, 48), chrome, 0, t, 0).rotation.x = PI / 2
  rod(item, [0, 0.773, 0], [0, 0.854, 0], 0.113, pink, 40)
  piece(item, new SphereGeometry(0.114, 40, 20), pink, 0, 0.848, 0).scale.y = 0.55
  piece(item, new CylinderGeometry(0.12, 0.036, 0.246, 8), wood, 0, -0.703, 0)
  piece(item, new CylinderGeometry(0.037, 0.009, 0.088, 16), black, 0, -0.87, 0)
  return item
}
// A row of optical acrylic prisms. The bevels are geometry. The coloured
// perimeter, band of light and glints simulate internal studio reflections.
function crystal(dimensions, lo, hi) {
  const rgb = (v) => new Vector3(v >> 16, (v >> 8) & 255, v & 255).divideScalar(255)
  return new ShaderMaterial({
    uniforms: {
      dims: { value: new Vector3(...dimensions) },
      low: { value: rgb(lo) },
      high: { value: rgb(hi) },
    },
    vertexShader,
    fragmentShader: `
    varying vec3 n;
    varying vec3 point;
    uniform vec3 dims;
    uniform vec3 low;
    uniform vec3 high;
    void main(){
      vec3 N=normalize(n),R=reflect(vec3(0.,0.,-1.),N);
      vec3 p=point/dims;
      vec3 d=dims*.5-abs(point);
      float nearEdge=min(min(max(d.x,d.z),max(d.x,d.y)),max(d.y,d.z));
      float side=pow(1.-clamp(N.z,0.,1.),1.8);
      float k=.56+.33*p.y-.22*p.x+.17*sin(8.*p.y+4.*p.x+R.x)
          +.28*smoothstep(.35,.47,p.y)-.23*smoothstep(.12,.48,N.x);
      float sweep=point.y-.52*point.x+.21*R.x+.09*R.y;
      vec3 c=mix(low,high,clamp(k,0.,1.));
      c=mix(c,low*.66, .72*(1.-smoothstep(.04,.115,nearEdge)));
      c+=vec3(.11,.06,.24)*smoothstep(.24,.43,abs(p.x));
      c+=vec3(.24,.20,.21)*smoothstep(.23,.48,p.y);
      c+=vec3(.3,.17,.48)*exp(-45.*abs(nearEdge-.046));
      c+=vec3(.1,.23,.37)*exp(-42.*abs(d.y-.064))*(1.-smoothstep(-.4,.4,p.y));
      float v=.08+.21*exp(-abs(sweep+.2)*7.)+.22*smoothstep(-.14,-.132,sweep)*(1.-smoothstep(-.1,.04,sweep));
      c+=vec3(.71,.74,.98)*v;
      c=mix(c,low*.52,.6*smoothstep(.16,.71,side));
      float spec=.9*pow(max(0.,dot(R,normalize(vec3(-.84,.77,.3)))),15.)
        +.72*pow(max(0.,dot(R,normalize(vec3(.44,.8,.42)))),36.)
        +.93*(1.-smoothstep(.018,.105,abs(R.x+.96)))
        +.81*(1.-smoothstep(.02,.083,abs(R.y-.86)))
        +.77*(1.-smoothstep(.013,.085,abs(R.x-.87)))*smoothstep(.03,.54,R.z)
        +.44*(1.-smoothstep(.02,.2,abs(R.y+.87)))
        +.36*pow(max(0.,dot(R,normalize(vec3(-.36,.1,-.82)))),9.);
      c=mix(c,vec3(1.,.98,1.),clamp(spec+.84*pow(side,3.),0.,1.));
      gl_FragColor=vec4(c,1.);
    }`,
  })
}
function bevelShape(parent, shape, depth, r, material) {
  const geo = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments: 8,
    curveSegments: 26,
  })
  geo.translate(0, 0, -depth / 2)
  return piece(parent, geo, material)
}
function growth() {
  const item = new Group(),
    stack = new Group()
  item.add(stack)
  const columns = [0.56, 0.928, 1.356].map((h, i) => {
    const dims = [0.386, h, 0.412]
    const prism = piece(
      stack,
      new RoundedBoxGeometry(...dims, 8, 0.072),
      crystal(dims, [0x3204be, 0x5107cb, 0x3e03b2][i], [0x9861fd, 0xc390ff, 0xa36eff][i]),
      -0.54 + i * 0.483,
      0,
      0,
    )
    return { prism, h }
  })
  // A single tapering ribbon. Its tip and tail curve off the plane of the bars.
  const path = new Shape()
  path.moveTo(-0.9, -0.255)
  path.bezierCurveTo(-0.57, -0.291, 0.07, -0.231, 0.485, 0.308)
  path.lineTo(0.315, 0.359)
  path.quadraticCurveTo(0.271, 0.373, 0.322, 0.399)
  path.lineTo(0.889, 0.699)
  path.quadraticCurveTo(0.942, 0.727, 0.937, 0.66)
  path.lineTo(0.873, 0.037)
  path.quadraticCurveTo(0.868, -0.008, 0.828, 0.021)
  path.lineTo(0.681, 0.15)
  path.bezierCurveTo(0.254, -0.377, -0.34, -0.468, -0.907, -0.316)
  path.quadraticCurveTo(-0.975, -0.278, -0.9, -0.255)
  const ribbon = bevelShape(item, path, 0.1, 0.03, resin(0xda1802, 0xff7921))
  const solid = ribbon.geometry
  ribbon.geometry = new TessellateModifier(0.076, 8).modify(solid)
  solid.dispose()
  const { position: pos, normal } = ribbon.geometry.attributes
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    pos.setZ(i, pos.getZ(i) + 0.451 - 0.23 * x * x)
    normal.setX(i, normal.getX(i) + 0.46 * x * normal.getZ(i))
  }
  ribbon.geometry.normalizeNormals()
  const wave = (u) => (u <= 0 || u >= 1 ? 0 : Math.sin(u * PI) ** 2)
  item.userData.play = (t, u) => {
    item.rotation.set(
      0.26 + 0.065 * Math.sin(t * 0.92),
      -0.24 + 0.135 * Math.sin(t * 0.65),
      0.075 + 0.058 * Math.cos(t * 0.75),
      'ZXY',
    )
    item.position.set(-0.018 + 0.018 * Math.sin(0.82 * t), 0.055 + 0.039 * Math.cos(t * 0.9), 0)
    stack.rotation.y = -0.14
    columns.forEach(({ prism, h }, i) => {
      const bounce = wave((u - i * 0.095) / 0.645)
      prism.scale.y = 1 + 0.048 * Math.sin(1.43 * t - i * 1.14) + 0.153 * bounce
      prism.position.y = -0.685 + h * prism.scale.y * 0.5
    })
    ribbon.position.set(
      0.03 * Math.sin(t * 1.4) + 0.094 * wave(u),
      0.043 * Math.sin(t * 1.4) + 0.155 * wave(u),
      0.056,
    )
    ribbon.rotation.z = 0.046 * Math.cos(t * 1.4) + 0.08 * wave(u)
  }
  return item
}
function ruble() {
  const item = new Group(),
    path = new Shape()
  path.moveTo(-0.348, 0.71)
  path.lineTo(0.085, 0.71)
  path.bezierCurveTo(0.835, 0.71, 0.83, -0.162, 0.09, -0.162)
  path.lineTo(-0.163, -0.162)
  path.lineTo(-0.163, -0.315)
  path.lineTo(0.277, -0.315)
  path.quadraticCurveTo(0.31, -0.315, 0.31, -0.345)
  path.lineTo(0.31, -0.394)
  path.quadraticCurveTo(0.31, -0.43, 0.272, -0.43)
  path.lineTo(-0.163, -0.43)
  path.lineTo(-0.163, -0.67)
  path.quadraticCurveTo(-0.163, -0.706, -0.198, -0.706)
  path.lineTo(-0.35, -0.706)
  path.quadraticCurveTo(-0.386, -0.706, -0.386, -0.67)
  path.lineTo(-0.386, -0.43)
  path.lineTo(-0.54, -0.43)
  path.quadraticCurveTo(-0.57, -0.43, -0.57, -0.4)
  path.lineTo(-0.57, -0.345)
  path.quadraticCurveTo(-0.57, -0.315, -0.54, -0.315)
  path.lineTo(-0.386, -0.315)
  path.lineTo(-0.386, -0.162)
  path.lineTo(-0.54, -0.162)
  path.quadraticCurveTo(-0.57, -0.162, -0.57, -0.129)
  path.lineTo(-0.57, -0.056)
  path.quadraticCurveTo(-0.57, -0.024, -0.535, -0.024)
  path.lineTo(-0.386, -0.024)
  path.lineTo(-0.386, 0.674)
  path.quadraticCurveTo(-0.386, 0.71, -0.348, 0.71)
  const counter = new Path()
  counter.moveTo(-0.163, 0.546)
  counter.lineTo(-0.163, -0.024)
  counter.lineTo(0.067, -0.024)
  counter.bezierCurveTo(0.528, -0.024, 0.526, 0.546, 0.067, 0.546)
  counter.lineTo(-0.163, 0.546)
  path.holes.push(counter)
  const sign = bevelShape(item, path, 0.23, 0.044, resin(0x67a600, 0xe6ff35))
  const shell = sign.geometry
  shell.deleteAttribute('normal')
  shell.deleteAttribute('uv')
  sign.geometry = mergeVertices(shell)
  shell.dispose()
  sign.geometry.computeVertexNormals()
  item.userData.play = (t, u) => {
    item.rotation.y += u ? 2 * PI * u * u * (3 - 2 * u) : 0
    item.position.y += 0.21 * Math.sin(u * PI) ** 2
  }
  return item
}
// The wand pivots at the grip. Its rounded tip uses the same geometry as the small glints.
function gem() {
  const glint = star()
  glint.children[0].material = paint(0xcb94ff, 0.94, 0.13)
  return glint
}
function wand() {
  const item = new Group(),
    stick = new Group()
  const lilac = paint(0xb27bff, 0.96, 0.08),
    deep = paint(0x692be8, 0.8, 0.09)
  const gold = paint(0xffbb27, 0.9, 0.22)
  item.add(stick)
  const cap = star()
  cap.position.y = 0.59
  cap.scale.set(0.49, 0.54, 0.48)
  stick.add(cap)
  rod(stick, [0, -0.8, 0], [0, 0.32, 0], 0.085, lilac, 48)
  rod(stick, [0, -0.78, 0], [0, -0.31, 0], 0.092, deep, 48)
  for (const height of [-0.815, -0.35, 0.2, 0.27]) {
    piece(stick, new TorusGeometry(0.085, 0.021, 20, 44), gold, 0, height, 0).rotation.x = PI / 2
  }
  piece(stick, new SphereGeometry(0.091, 36, 24), deep, 0, -0.813, 0)
  const points = []
  for (let i = 0; i < 101; i++) {
    const a = (2 * PI * i) / 40
    points.push(new Vector3(0.085 * Math.cos(a), -0.33 + (0.52 * i) / 100, 0.085 * Math.sin(a)))
  }
  pathTube(stick, points, 0.014, chrome)
  return item
}
const ivory = paint(0xfff9e9, 0.85)
const violet = paint(0x8651f6, 0.87)
const butter = paint(0xffd028, 0.94)
function hull(parent, profile, material) {
  return piece(
    parent,
    new LatheGeometry(
      profile.map(([r, y]) => new Vector2(r, y)),
      64,
    ),
    material,
  )
}
function bulb(parent, material, pos, scale) {
  const part = piece(parent, new SphereGeometry(1, 40, 28), material, ...pos)
  part.scale.set(...scale)
  return part
}
// Soft candy resin. The two colour stops follow the body in object space.
// Broad studio cards, thin strip lights and a warm bounce at grazing angles.
function resin(low, high) {
  function rgb(value) {
    return new Vector3(value >> 16, (value >> 8) & 255, value & 255).divideScalar(255)
  }
  return new ShaderMaterial({
    uniforms: { low: { value: rgb(low) }, high: { value: rgb(high) } },
    vertexShader: `
    varying vec3 n;
    varying vec3 p;
    varying float shade;
    attribute float occlusion;
    #ifdef PULSING
    uniform float span;
    #endif
    void main(){
      n=normalMatrix*normal;
      p=position;
      #ifdef PULSING
      p.y+=sign(position.y)*span;
      #endif
      shade=occlusion;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
    varying vec3 n;
    varying vec3 p;
    varying float shade;
    uniform vec3 low;
    uniform vec3 high;
    float card(vec3 R, vec3 aim, vec2 size, float feather){
      vec3 z=normalize(aim);
      vec3 x=normalize(cross(vec3(0.,1.,0.),z));
      vec3 y=cross(z,x);
      vec2 uv=vec2(dot(R,x),dot(R,y))/max(.05,dot(R,z));
      vec2 q=abs(uv)-size;
      return (1.-smoothstep(.0,feather,length(max(q,.0))))*step(.01,dot(R,z));
    }
    void main(){
      vec3 N=normalize(n);
      vec3 R=reflect(vec3(0.,0.,-1.),N);
      float rim=1.-clamp(N.z,0.,1.);
      float l=dot(N,normalize(vec3(-.44,.78,.62)));
      float v=.47+.43*l+.17*p.y+.07*sin(p.x*3.+p.z*2.);
      vec3 c=mix(low,high,smoothstep(.04,1.,v));
      c*=.72+.3*smoothstep(-.62,.24,l);
      c+=vec3(.18,.16,.28)*pow(max(0.,dot(N,normalize(vec3(.65,-.84,.07)))),5.);
      c+=vec3(.31,.18,.04)*pow(max(0.,dot(N,normalize(vec3(-.6,-.89,.08)))),6.);
      c+=vec3(.13,.14,.21)*smoothstep(.26,.64,rim);
      c=mix(c,low*.58,smoothstep(.60,.88,rim)*.64);
      c=mix(c,vec3(.94,.88,1.),smoothstep(.82,.99,rim)*.86);
      c*=1.-.55*shade;
      vec3 D=normalize(R+vec3(p.x*.16,p.y*.08,p.z*.14));
      float s=.64*card(D,vec3(-.61,.69,.32),vec2(.51,.095),.084)
          +.36*card(D,vec3(-.63,.69,.32),vec2(.48,.047),.041)
          +.80*card(D,vec3(.91,.42,-.19),vec2(.059,.57),.085)
          +.76*card(D,vec3(-.1,.64,-.78),vec2(.87,.098),.11)
          +.39*card(D,vec3(-.91,.1,-.2),vec2(.04,.44),.06)
          +.39*card(D,vec3(.07,-.94,.07),vec2(.52,.037),.09)
          +.45*pow(max(0.,dot(D,normalize(vec3(-.25,.67,.59)))),13.)
          +.85*pow(max(0.,dot(D,normalize(vec3(-.28,.57,.72)))),150.)
          +.34*pow(max(0.,dot(D,normalize(vec3(.33,.22,-.7)))),6.);
      gl_FragColor=vec4(mix(c,vec3(1.,.992,1.),min(1.,s)*(1.-shade*.68)),1.);
    }`,
  })
}
const grape = resin(0x5309d9, 0xc292ff),
  citron = resin(0x86b000, 0xf2ff42)
const apricot = resin(0xd42105, 0xff9836),
  opal = resin(0x7557c7, 0xfce6ff)
function drop(parent, r, mat, x = 0, y = 0, z = 0) {
  return piece(parent, new SphereGeometry(r, 44, 32), mat, x, y, z)
}
// Bake the soft contact shadow from neighbouring turns of the same tube.
function sculpt(parent, fn, r, mat) {
  const curve = new CatmullRomCurve3(
    Array.from({ length: 120 }, (_, i) => new Vector3(...fn((i * 2 * PI) / 120))),
    true,
  )
  const tube = new TubeGeometry(curve, 204, r, 36, true)
  const { position, normal } = tube.attributes,
    ao = new Float32Array(position.count)
  const centers = curve.getSpacedPoints(72).slice(0, -1)
  const p = new Vector3(),
    n = new Vector3(),
    ray = new Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    n.fromBufferAttribute(normal, i)
    for (const c of centers) {
      ray.subVectors(c, p)
      const length = ray.length(),
        weight = ray.dot(n) / length
      if (weight > 0) ao[i] = Math.max(ao[i], weight * Math.pow(r / length, 1.52))
    }
  }
  tube.setAttribute('occlusion', new Float32BufferAttribute(ao, 1))
  return piece(parent, tube, mat)
}
function trio() {
  const item = new Group()
  const knot = sculpt(
    item,
    (a) => [
      0.257 * (Math.sin(a) + 2 * Math.sin(2 * a)),
      0.257 * (2 * Math.cos(2 * a) - Math.cos(a)),
      0.221 * Math.sin(3 * a),
    ],
    0.137,
    grape,
  )
  const bead = drop(item, 0.111, citron),
    spark = drop(item, 0.058, apricot)
  item.userData.play = (t, u) => {
    const a = 0.65 + t * 0.46
    knot.rotation.z = -t * 0.22 + 0.55 * Math.sin(u * PI) ** 2
    bead.position.set(0.935 * Math.cos(a), 0.895 * Math.sin(a), 0.44 * Math.cos(2 * a))
    spark.position.set(
      0.89 * Math.cos(a - 0.29),
      0.935 * Math.sin(a - 0.29),
      0.38 * Math.cos(2 * a - 0.58),
    )
  }
  return item
}
function endless() {
  const item = new Group()
  const band = sculpt(
    item,
    (a) => [0.758 * Math.cos(a), 0.411 * Math.sin(a * 2), 0.213 * Math.sin(a)],
    0.155,
    citron,
  )
  const bead = drop(item, 0.094, apricot),
    second = drop(item, 0.075, opal)
  item.userData.play = (t, u) => {
    const a = t * 0.95 + 0.25
    band.rotation.x = 0.22 * Math.sin(t * 0.77) + 0.45 * Math.sin(PI * u) ** 2
    bead.position.set(-0.42 + 0.135 * Math.sin(a), 0.765 + 0.058 * Math.cos(a), 0.43 * Math.sin(a))
    second.position.set(
      0.48 + 0.1 * Math.sin(a + 0.8),
      -0.76 + 0.054 * Math.cos(a),
      -0.53 * Math.sin(a),
    )
  }
  return item
}
function orbit() {
  const item = new Group(),
    ring = new Group(),
    inner = new Group()
  item.add(ring, inner)
  drop(item, 0.378, apricot)
  piece(ring, new TorusGeometry(0.754, 0.087, 32, 144), grape)
  const ball = drop(ring, 0.154, citron)
  piece(inner, new TorusGeometry(0.585, 0.039, 24, 128), opal)
  const moon = drop(inner, 0.078, grape)
  item.userData.play = (t) => {
    ring.rotation.set(1 + 0.15 * Math.cos(t), 0.1, 0.46, 'ZXY')
    inner.rotation.set(-0.72, 0.87, 0.82 + t * 0.38, 'ZXY')
    const a = t * 1.03 + 0.4
    ball.position.set(0.754 * Math.cos(a), 0.754 * Math.sin(a), 0)
    moon.position.set(0.585 * Math.sin(a), 0.585 * Math.cos(a), 0)
  }
  return item
}
function bond() {
  const item = new Group()
  const rings = [grape, apricot].map((mat, i) => {
    const link = sculpt(item, (a) => [0.478 * Math.cos(a), 0.362 * Math.sin(a), 0], 0.123, mat)
    link.position.x = i ? 0.348 : -0.348
    return link
  })
  item.userData.play = (t) => {
    const a = 0.22 * Math.sin(t * 1.19)
    rings[0].rotation.x = 0.74 + a
    rings[1].rotation.x = -0.83 + a
    rings[0].position.x = -0.344 + 0.032 * Math.sin(t * 1.45)
    rings[1].position.x = -rings[0].position.x
  }
  return item
}
function pulse() {
  const item = new Group()
  const bars = [apricot, grape, citron, grape, apricot].map((mat, i) => {
    const coat = mat.clone()
    coat.defines = { PULSING: 1 }
    coat.uniforms.span = { value: 0 }
    return piece(item, new CapsuleGeometry(0.145, 0.02, 16, 44), coat, 0.353 * (i - 2))
  })
  const beat = drop(item, 0.094, citron),
    small = drop(item, 0.071, opal)
  item.userData.play = (t, u) => {
    bars.forEach(({ material }, i) => {
      const h =
        0.11 +
        0.216 * (2 - Math.abs(2 - i)) +
        0.09 * Math.cos(2.6 * t - i * 1.8) +
        0.11 * Math.sin(PI * u) ** 2
      material.uniforms.span.value = h
    })
    beat.position.set(-0.71, 0.47 + 0.092 * Math.cos(t * 2.6), 0.024)
    small.position.set(0.71, -0.49 - 0.075 * Math.sin(t * 2), 0.024)
  }
  return item
}
// A moving school bell. The clapper swings on a separate pivot inside the shell.
function schoolBell() {
  const item = new Group(),
    body = new Group(),
    clapper = new Group()
  const gold = paint(0xffb20a, 0.96, 0.08),
    brass = paint(0xff8a00, 0.84, 0.12),
    inner = paint(0xb44511, 0.4)
  item.add(body)
  body.add(clapper)
  clapper.position.y = 0.12
  rod(clapper, [0, -0.05, 0], [0, -0.63, 0], 0.066, inner)
  bulb(clapper, violet, [0, -0.69, 0], [0.191, 0.191, 0.191])
  piece(body, new TorusGeometry(0.141, 0.071, 20, 44), violet, 0, 0.598, 0)
  hull(
    body,
    [
      [0.645, -0.481],
      [0.637, -0.428],
      [0.608, -0.359],
      [0.535, -0.268],
      [0.499, -0.18],
      [0.482, -0.075],
      [0.475, 0.118],
      [0.452, 0.232],
      [0.4, 0.344],
      [0.336, 0.42],
      [0.25, 0.481],
      [0.153, 0.52],
      [0.081, 0.535],
      [0, 0.538],
    ],
    gold,
  )
  hull(
    body,
    [
      [0.618, -0.392],
      [0.602, -0.354],
      [0.58, -0.32],
    ],
    brass,
  )
  piece(body, new TorusGeometry(0.579, 0.087, 26, 64), butter, 0, -0.454, 0).rotation.x = PI / 2
  piece(body, new CylinderGeometry(0.56, 0.56, 0.05, 60), inner, 0, -0.447, 0)
  const badge = new Group()
  body.add(badge)
  badge.position.set(0.416, 0.295, 0.29)
  badge.rotation.set(0.16, 0.29, -0.22)
  bulb(badge, paint(0xff374e, 0.78), [0, 0, 0], [0.274, 0.274, 0.144])
  piece(badge, new RoundedBoxGeometry(0.088, 0.185, 0.054, 4, 0.027), ivory, 0, 0.061, 0.142)
  bulb(badge, ivory, [0, -0.116, 0.136], [0.047, 0.047, 0.03])
  item.userData.play = (t, ring) => {
    const swing = ring ? Math.sin(ring * PI * 7) * Math.sin(PI * ring) : 0
    body.rotation.z = 0.063 * Math.cos(t * 2.7) + 0.33 * swing
    clapper.rotation.z = 0.23 * Math.cos(t * 2.7 - 0.85) - 0.62 * swing
    badge.scale.setScalar(1 + Math.abs(swing) * 0.2)
  }
  return item
}
// The key pivots around its shaft, independently of the tag hanging next to it.
function roomKey() {
  const item = new Group(),
    gold = paint(0xffbb17, 0.94, 0.045),
    stripe = paint(0xfb7700, 0.87)
  piece(item, new TorusGeometry(0.282, 0.136, 32, 72), gold, 0, 0.49, 0)
  const band = (r, y, w, material) => {
    piece(item, new TorusGeometry(r, w, 24, 52), material, 0, y, 0).rotation.x = PI / 2
  }
  rod(item, [0, -0.8, 0], [0, 0.12, 0], 0.115, gold, 48)
  bulb(item, gold, [0, -0.8, 0], [0.115, 0.115, 0.115])
  band(0.126, 0.04, 0.055, gold)
  band(0.119, -0.027, 0.023, stripe)
  band(0.122, -0.077, 0.042, gold)
  for (const [w, y] of [
    [0.321, -0.73],
    [0.252, -0.48],
  ]) {
    piece(item, new RoundedBoxGeometry(w, 0.171, 0.194, 7, 0.069), gold, w * 0.5, y, 0)
  }
  item.userData.play = (t, turn) => {
    item.rotation.y += turn ? 2 * PI * (turn * turn * (3 - 2 * turn)) : 0
  }
  return item
}
// A curved, varnished hook and a loose dot that bounces when an answer opens.
function questionMark(material, side) {
  const item = new Group()
  const points = [
    [-0.39, 0.38],
    [-0.335, 0.537],
    [-0.18, 0.667],
    [0.04, 0.699],
    [0.261, 0.628],
    [0.38, 0.47],
    [0.392, 0.296],
    [0.318, 0.165],
    [0.145, 0.052],
    [0.023, -0.059],
    [0, -0.18],
  ].map(([x, y]) => new Vector3(x, y, 0))
  const radius = 0.18
  piece(item, new TubeGeometry(new CatmullRomCurve3(points), 96, radius, 36, false), material)
  for (const p of [points[0], points.at(-1)])
    piece(item, new SphereGeometry(radius, 36, 22), material, p.x, p.y, 0)
  const dot = piece(item, new SphereGeometry(0.205, 36, 26), material, 0, -0.714, 0)
  item.userData.play = (t, phase) => {
    const u = Math.min(1, phase * (side === 1 ? 1.6 : 1.35)),
      bounce = Math.sin(PI * u) ** 2
    item.rotation.y += side * 0.55 * Math.sin(2 * PI * u) * bounce
    item.rotation.z += side * 0.22 * bounce
    item.position.y += 0.105 * bounce
    dot.position.y =
      -0.714 -
      0.15 * Math.sin(PI * Math.min(1, phase * 2)) ** 2 +
      0.089 * Math.sin(PI * Math.max(0, phase * 2 - 1)) ** 2
  }
  return item
}
const irisQuestion = () => questionMark(paint(0x9861ff, 0.94), 1)
const limeQuestion = () => questionMark(lime, 1)
const emberQuestion = () => questionMark(sunset, -1)
const lilacQuestion = () => questionMark(paint(0xc69bff, 0.96), -1)
const models = {
  irisQuestion,
  limeQuestion,
  emberQuestion,
  lilacQuestion,
  roomKey,
  schoolBell,
  trio,
  endless,
  orbit,
  bond,
  pulse,
  gem,
  wand,
  growth,
  ruble,
  flower,
  spring,
  star,
  loop,
  alarm,
  reminder,
  paperclip,
  pencil,
}
const media = matchMedia('(prefers-reduced-motion: reduce)')
function init(canvas, area) {
  if (!canvas || !area) return
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
  if (!gl) return
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 6000)
  camera.position.z = 3000
  const scene = new Scene()
  let phase = 0
  const actors = Array.from(area.querySelectorAll('.prop'), (el) => {
    let mesh = el.hidden ? null : models[el.dataset.model]()
    const rot = el.dataset.rotation.split(' ').map(Number)
    const group = new Group()
    if (mesh) group.add(mesh)
    scene.add(group)
    return { el, group, mesh, rot, offset: el.dataset.phase === 'zero' ? 0 : phase++ * 2.7 }
  })
  const stop = area.closest('.flow-stop')
  let intersecting = false,
    visible = false,
    req = 0,
    last = 0,
    arrival = -Infinity
  let pixelSize = ''
  function refreshVisibility() {
    visible = intersecting && (!stop || getComputedStyle(stop).visibility !== 'hidden')
    if (visible) update()
  }
  function resized() {
    const rect = canvas.getBoundingClientRect()
    const { width: w, height: h } = rect
    if (!w || !h) return
    camera.left = -w / 2
    camera.right = w / 2
    camera.top = h / 2
    camera.bottom = -h / 2
    camera.updateProjectionMatrix()
    actors.forEach((actor) => {
      const b = actor.el.getBoundingClientRect()
      actor.group.position.set(
        b.x - rect.x - w / 2 + b.width * 0.5,
        h / 2 - b.y + rect.y - b.height * 0.5,
        0,
      )
      actor.group.scale.setScalar(b.width / 2)
      actor.group.visible = b.width > 0
      if (actor.group.visible && !actor.mesh) {
        actor.mesh = models[actor.el.dataset.model]()
        actor.group.add(actor.mesh)
      }
    })
    if (visible) draw(performance.now())
  }
  function draw(now) {
    // Size and shade the canvas only when its section is actually on screen.
    const w = 2 * camera.right,
      h = 2 * camera.top
    const ratio = Math.min(1950 / w, 2100 / h, devicePixelRatio, 1.65)
    const key = w + '-' + h + '-' + ratio
    if (pixelSize !== key) {
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
      pixelSize = key
    }
    const t = media.matches ? 0 : now * 0.001
    actors.forEach(({ mesh, rot, group, el, offset }) => {
      if (!group.visible) return
      const s = t * 0.86 + offset
      const clock = el.dataset.model === 'alarm'
      const flight =
        el.classList.contains('comet') && !media.matches
          ? Math.pow(1 - Math.min(1, Math.max(0, (now - arrival) / 1380)), 3)
          : 0
      mesh.position.x = Math.sin(s) * 0.062 - 3.5 * flight
      mesh.position.y = Math.cos(s * 1.39) * 0.09 + 3.1 * flight
      mesh.rotation.set(
        rot[0] + Math.cos(s) * 0.16,
        rot[1] + Math.sin(0.9 * s) * (clock ? 0.12 : 0.23),
        rot[2] +
          Math.cos(s * 0.94) * (clock ? 0.09 : 0.18) +
          (el.dataset.model === 'flower' ? t * 0.1 : 0) +
          flight * 3,
        'ZXY',
      )
      const cast = (now - arrival) / 1060
      if (!media.matches && cast >= 0 && cast < 1 && el.dataset.model === 'wand') {
        const strike = Math.sin(PI * cast) ** 2
        mesh.rotation.z += 0.56 * strike - 0.17 * Math.sin(2 * PI * cast)
        mesh.position.y -= 0.14 * strike
        mesh.position.x -= 0.27 * strike
      }
      if (el.dataset.model === 'gem') {
        const burst = !media.matches && cast >= 0 && cast < 1 ? Math.sin(PI * cast) ** 2 : 0
        mesh.scale.setScalar(1 + burst * 0.42)
        mesh.rotation.z += burst * 0.85
      }
      mesh.userData.play?.(t, !media.matches && cast > 0 && cast < 1 ? cast : 0)
    })
    renderer.render(scene, camera)
    if (!gl.isContextLost()) area.classList.add('rendered')
  }
  function tick(now) {
    req = 0
    if (!visible || document.hidden || gl.isContextLost()) return
    if (media.matches || now - last > 31) {
      draw(now)
      last = now
    }
    if (!media.matches) req = requestAnimationFrame(tick)
  }
  function update() {
    if (!req) req = requestAnimationFrame(tick)
  }
  canvas.addEventListener('webglcontextlost', () => area.classList.remove('rendered'))
  canvas.addEventListener('webglcontextrestored', resized)
  media.addEventListener('change', refreshVisibility)
  document.addEventListener('visibilitychange', update)
  new ResizeObserver(resized).observe(canvas)
  window.addEventListener('redraw', resized)
  area.addEventListener('align-art', resized)
  for (const name of ['enterbook', 'deposit', 'cast', 'launch', 'ring', 'unlock', 'answer'])
    area.addEventListener(name, () => {
      arrival = performance.now()
      update()
    })
  if (stop)
    new MutationObserver(refreshVisibility).observe(stop, {
      attributes: true,
      attributeFilter: ['class'],
    })
  new IntersectionObserver(([entry]) => {
    intersecting = entry.isIntersecting
    refreshVisibility()
  }).observe(area)
  resized()
  update()
}
init(document.querySelector('#stage'), document.querySelector('.poster'))

// Keep the original illustrations visible until the section approaches the viewport.
const nearby = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      nearby.unobserve(target)
      init(target.querySelector('canvas'), target)
    }
  },
  { rootMargin: '75% 0px' },
)
for (const area of document.querySelectorAll(
  '.schedule, .homework, .finance, .assistant, .pricing, .tour, .signup, .faq',
)) {
  nearby.observe(area)
}

// A direct link may have opened the collection while the 3D module was loading.
const gallery = document.querySelector('#objects')
const showObjects = () => init(document.querySelector('#showcase-stage'), gallery)
if (gallery.open) showObjects()
else window.addEventListener('show-objects', showObjects, { once: true })
