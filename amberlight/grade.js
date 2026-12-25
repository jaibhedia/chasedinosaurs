import * as T from 'three';
export function makeGrade(engine, canvas, scene) {
  const hdr = new T.WebGLRenderTarget(10, 10, {
    type: T.HalfFloatType,
    samples: 0,
    depthTexture: new T.DepthTexture(10, 10),
  });
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const grade = new T.ShaderMaterial({
    uniforms: {
      frameTex: { value: hdr.texture },
      zTex: { value: hdr.depthTexture },
      pixel: { value: new T.Vector2() },
      focus: { value: 9 },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 coord;
    uniform sampler2D frameTex,zTex;
    uniform vec2 pixel;
    uniform float focus;
    float depth(vec2 q){return .03*185./max(.03,185.-texture2D(zTex,q).r*(185.-.03));}
    float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float hit(float d){return smoothstep(.012,.15,d)*(1.-smoothstep(.27,1.2,d));}
    void main(){
      vec2 uv=coord;
      float z=depth(uv),seed=hash(gl_FragCoord.xy);
      vec2 aspect=vec2(pixel.x/pixel.y,1.);
      vec2 radial=(uv-vec2(.168,focus>12.?1.58:1.076))/aspect;
      vec3 raw=texture2D(frameTex,uv).rgb;
      vec3 glow=vec3(0.),soft=raw;
      float shade=0.;
      float blurRadius=focus<8.?smoothstep(8.9,21.,z)*.0033:smoothstep(20.,42.,z)*.0013;
      for(int i=0;i<5;i++){
        float t=(float(i)+.5)/5.;
        float a=2.399963*float(i)+seed*6.28;
        vec2 axis=vec2(sin(a),cos(a))*aspect;
        vec2 off=axis*(.028+.31*t*t)/max(z,2.);
        float d=z-depth(uv+off),e=z-depth(uv-off);
        shade+=(hit(d)*smoothstep(-.65,.19,d+e)+hit(e)*smoothstep(-.65,.19,d+e))/10.;
        vec3 l=texture2D(frameTex,uv+axis*(.001+.026*t*t)).rgb;
        glow+=max(l-vec3(.73),0.)/5.;
        soft+=texture2D(frameTex,uv+axis*sqrt(t)*blurRadius).rgb;
      }
      vec3 color=mix(raw,soft/6.,smoothstep(.0,.0012,blurRadius));
      color*=1.-min(.45,shade*.86);
      float dist=length(radial);
      float angle=atan(radial.y,radial.x);
      float shafts=.79+.044*sin(53.*angle)+.018*sin(133.*angle)+.062*sin(19.*angle);
      float mist=smoothstep(15.,40.,z);
      vec3 amber=vec3(1.,.535,.194);
      color=mix(color,vec3(.155,.307,.459),.29*mist);
      color+=amber*(.77*exp(-dist*3.97)+2.12*exp(-dist*11.))*shafts*smoothstep(8.,30.,z);
      color+=vec3(.051,.082,.115)*mist;
      color+=glow*.235;
      float vignette=dot(uv-.5,uv-.5);
      color*=1.08-.67*vignette;
      color=max(vec3(0.),color*vec3(1.036,1.,1.045)-vec3(.008,.005,.002));
      // Soft shoulder retains lamp and snow detail in the highlights.
      color=(color*(2.15*color+.18))/(color*(2.11*color+.77)+.174);
      color=mix(vec3(dot(color,vec3(.2126,.7152,.0722))),color,1.076);
      color+=vec3(.002,.006,.015);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(seed-.5)*.008;
    }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), grade);
  function finish(c) {
    const w = canvas.width,
      h = canvas.height;
    hdr.setSize(w, h);
    grade.uniforms.pixel.value.set(1 / w, 1 / h);
    grade.uniforms.focus.value = 10;
    engine.setRenderTarget(hdr);
    engine.render(scene, c);
    engine.setRenderTarget(null);
    engine.render(quad, lens);
  }

  return finish;
}
