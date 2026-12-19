/* TheCyberIndex — "Space" theme background.
   A WebGL fragment shader paints realistic deep space with no image files:
   a layered starfield (colour temperatures, twinkle, diffraction spikes), drifting
   domain-warped nebula gas in patches, a Milky Way band with dust lanes, slowly
   turning spiral/elliptical galaxies, supernovas with light echoes, and shooting stars.
   Pure client-side, works offline. TCISpace.start()/stop() turn it on with the Space
   theme. If WebGL is unavailable it falls back to a quiet static gradient. */
(function () {
  'use strict';

  var FRAG = `
precision highp float;
uniform vec2 uRes;uniform float uTime;uniform vec4 uRect;uniform float uCorner;uniform float uShow;uniform float uDim;
uniform vec4 uL[4];uniform float uLK[4];uniform float uLR[4];
uniform vec3 uRip[4];
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
  return mix(mix(h12(i),h12(i+vec2(1,0)),u.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p;a*=.5;}return v;}
float fbm3(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<3;i++){v+=a*noise(p);p=m*p;a*=.5;}return v;}
float sdRR(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec3 starCol(float t){return mix(mix(vec3(1.,.62,.38),vec3(1.,.93,.84),smoothstep(0.,.5,t)),vec3(.68,.8,1.),smoothstep(.5,1.,t));}

/* one layer of stars on a jittered grid */
vec3 stars(vec2 uv,float sc,float dens,float bright,float t){
  vec2 g=uv*sc,id=floor(g),f=fract(g)-.5;
  if(h12(id)>dens)return vec3(0.);
  vec2 o=(h22(id)-.5)*.75,d=f-o;float r2=dot(d,d);
  float mag=pow(h12(id+7.1),4.);
  float tw=.8+.2*sin(t*(1.3+3.*h12(id+3.3))+h12(id)*60.);
  vec3 c=starCol(h12(id+11.7));
  float core=exp(-r2*(900.-700.*mag))*(.25+3.*mag);
  float halo=exp(-r2*60.)*mag*.25;
  float spk=0.;if(mag>.45){spk=(exp(-abs(d.x)*140.)*exp(-abs(d.y)*9.)+exp(-abs(d.y)*140.)*exp(-abs(d.x)*9.))*(mag-.45)*1.3;}
  return c*(core+halo+spk)*tw*bright;
}
vec3 nebula(vec2 p,float t){
  vec2 q=vec2(fbm(p*1.1+vec2(0.,t*.006)),fbm(p*1.1+vec2(5.2,1.3)-t*.005));
  vec2 r=vec2(fbm(p*1.4+3.2*q+vec2(1.7,9.2)),fbm(p*1.4+3.2*q+vec2(8.3,2.8)));
  float n=fbm(p*1.05+2.4*r);
  vec3 c=vec3(.0015,.002,.006);
  c+=vec3(.12,.04,.22)*smoothstep(.45,.9,n);
  c+=vec3(.02,.14,.20)*smoothstep(.3,.9,length(q))*.9;
  c+=vec3(.42,.07,.12)*pow(smoothstep(.45,.95,r.x),2.)*.9;
  c+=vec3(.25,.18,.32)*pow(smoothstep(.6,1.,n),3.);
  float dust=smoothstep(.48,.78,fbm(p*2.6+r*1.8));
  float mask=smoothstep(.42,.78,fbm(p*.55+vec2(7.3,2.1)));
  return c*(1.-dust*.75)*(.18+1.6*mask*mask);
}
vec3 milkyway(vec2 p,float t){
  vec2 n=normalize(vec2(.38,1.));float d=dot(p,n)-.08+.06*sin(dot(p,vec2(1.,-.38))*1.6);
  float band=exp(-d*d*9.);
  float dens=fbm(p*vec2(2.2,4.)+vec2(t*.002,0.));
  float lanes=smoothstep(.42,.7,fbm(p*vec2(3.5,9.)+vec2(3.,1.)))*exp(-d*d*40.);
  vec3 c=mix(vec3(.05,.045,.06),vec3(.16,.13,.10),dens)*band*(.3+1.1*dens*dens);
  c*=1.-lanes*.85;
  c+=stars(p+vec2(13.1,7.7),260.,.55,.35,t)*band;
  return c;
}
vec3 galaxy(vec2 p,vec2 c,float size,float incl,float rot,float arms,vec3 tint,float t){
  vec2 d=p-c;float l=length(d);if(l>size*4.)return vec3(0.);
  float a0=rot+t*.004;d=mat2(cos(a0),-sin(a0),sin(a0),cos(a0))*d;d.y/=incl;
  float r=length(d)/size,a=atan(d.y,d.x);
  float bulge=exp(-r*r*14.);
  float disk=exp(-r*2.6);
  float arm=arms>0.?pow(.5+.5*cos(arms*(a-log(r+.04)*2.4)),2.5):1.;
  float clump=.55+.45*noise(d/size*9.);
  vec3 col=tint*disk*mix(.15,1.,arm)*clump*.75+vec3(1.,.88,.7)*bulge*1.1;
  col+=vec3(.9,.45,.6)*disk*arm*step(.75,noise(d/size*14.+11.))*.35;
  return col;
}
vec3 galaxies(vec2 p,float t,float A){
  vec3 c=vec3(0.);
  c+=galaxy(p,vec2(-.60*A,.28),.095,.42,.8,2.,vec3(.75,.82,1.),t);
  c+=galaxy(p,vec2(.58*A,-.27),.075,.85,2.1,2.,vec3(.85,.86,1.),t);
  c+=galaxy(p,vec2(.42*A,.36),.032,.30,-.4,0.,vec3(1.,.85,.7),t);
  c+=galaxy(p,vec2(-.30*A,-.38),.040,.65,1.4,3.,vec3(.8,.85,1.),t);
  c+=galaxy(p,vec2(-.80*A,-.08),.014,.5,.3,2.,vec3(.9,.9,1.),t);
  c+=galaxy(p,vec2(.86*A,.10),.012,.9,2.7,0.,vec3(1.,.9,.8),t);
  c+=galaxy(p,vec2(.12*A,.44),.010,.4,1.,2.,vec3(.85,.9,1.),t);
  vec2 g=p*14.,id=floor(g),f=fract(g)-.5;
  if(h12(id+91.)<.22){vec2 o=(h22(id+5.)-.5)*.6;vec2 d=f-o;float a=h12(id)*6.28;d=mat2(cos(a),-sin(a),sin(a),cos(a))*d;d.y/=.35+.6*h12(id+2.);
    c+=mix(vec3(1.,.8,.6),vec3(.7,.8,1.),h12(id+4.))*exp(-dot(d,d)*900.)*.5;}
  return c;
}
vec3 supernovae(vec2 p,float t,float A){
  vec3 col=vec3(0.);
  for(int k=0;k<2;k++){
    float fk=float(k),per=13.+fk*9.,tt=t+fk*5.3,slot=floor(tt/per),lt=tt-slot*per;
    if(h12(vec2(slot,fk*13.1))<.3)continue;
    vec2 c=(h22(vec2(slot*1.7,fk+4.))-.5)*vec2(1.7*A,.9);
    vec2 d=p-c;float r2=dot(d,d),r=sqrt(r2);
    float env=smoothstep(0.,.35,lt)*exp(-lt*.42);
    vec3 tint=mix(vec3(.75,.85,1.),vec3(1.,.8,.6),h12(vec2(slot,fk)));
    col+=tint*env*(exp(-r2*9000.)*4.+exp(-r*55.)*.6);
    col+=tint*env*(exp(-abs(d.x)*400.)*exp(-abs(d.y)*14.)+exp(-abs(d.y)*400.)*exp(-abs(d.x)*14.))*1.2;
    float shell=lt*.012;col+=vec3(.6,.75,1.)*exp(-pow((r-shell)*260.,2.))*exp(-lt*.3)*.35*smoothstep(.2,.8,lt);
  }
  return col;
}
vec3 meteors(vec2 p,float t,float A){
  vec3 col=vec3(0.);
  for(int k=0;k<3;k++){
    float fk=float(k),per=5.+fk*2.7,tt=t+fk*2.1,s=floor(tt/per),lt=tt-s*per;
    if(h12(vec2(s,fk*7.))<.35||lt>1.2)continue;
    vec2 a=(h22(vec2(s,fk+1.))-.5)*vec2(A,1.)*1.2+vec2(0.,.2);
    float ang=-.35-h12(vec2(s,fk+9.))*.7+(h12(vec2(s,fk+3.))<.5?0.:3.14159);
    vec2 dir=vec2(cos(ang),sin(ang)),head=a+dir*lt*.75,pa=p-head;
    float along=dot(pa,-dir),perp=length(pa+dir*along),len=.26;
    float fade=smoothstep(0.,.1,lt)*smoothstep(1.2,.7,lt);
    if(along>0.&&along<len)col+=vec3(.75,.85,1.)*exp(-perp*perp*4.e5)*pow(1.-along/len,1.5)*fade*1.6;
    col+=vec3(1.)*exp(-dot(pa,pa)*8.e4)*fade*1.2;
  }
  return col;
}
vec3 field(vec2 p,float t,float A){
  vec3 c=nebula(p*1.3,t);
  c+=milkyway(p,t);
  c+=galaxies(p,t,A);
  c+=stars(p,90.,.10,1.,t);
  c+=stars(p+17.3,170.,.13,.7,t);
  c+=stars(p+41.9,340.,.20,.42,t);
  return c;
}
void main(){
  vec2 fc=gl_FragCoord.xy,res=uRes;float A=res.x/res.y;
  vec2 p=(fc-.5*res)/res.y;
  float t=uTime;
  // the black-hole frame: event horizon, photon ring, accretion light, lensing
  vec2 rc=((uRect.xy+uRect.zw)*.5-.5*res)/res.y,rb=(uRect.zw-uRect.xy)*.5/res.y;float cr=uCorner/res.y;
  float hz=.020*uShow;
  float d=sdRR(p-rc,rb,cr);
  float e=.0015;vec2 n=normalize(vec2(sdRR(p-rc+vec2(e,0.),rb,cr)-sdRR(p-rc-vec2(e,0.),rb,cr),sdRR(p-rc+vec2(0.,e),rb,cr)-sdRR(p-rc-vec2(0.,e),rb,cr))+1e-6);
  float dd=max(d-hz,0.);
  float lens=uShow*.0028/(dd+.018);
  vec2 ps=p-n*lens;
  float mag=0.;
  for(int i=0;i<4;i++){if(uLK[i]<=0.)continue;
    vec2 lc=((uL[i].xy+uL[i].zw)*.5-.5*res)/res.y,lb=(uL[i].zw-uL[i].xy)*.5/res.y;float lr=uLR[i]/res.y;
    float ld=sdRR(p-lc,lb,lr);
    vec2 ln=normalize(vec2(sdRR(p-lc+vec2(e,0.),lb,lr)-sdRR(p-lc-vec2(e,0.),lb,lr),sdRR(p-lc+vec2(0.,e),lb,lr)-sdRR(p-lc-vec2(0.,e),lb,lr))+1e-6);
    float k=uLK[i],R=.075*k,ldd=max(ld,0.);
    float sh=R*R/(ldd+R)*1.25;
    ps-=ln*sh;
    ps+=vec2(-ln.y,ln.x)*sh*.35*sin(ldd*40.);
    mag+=k*(1.4*exp(-ldd/R*2.2)+.35*exp(-ldd/R*.6));}
  for(int i=0;i<4;i++){float age=uRip[i].z;if(age<=0.||age>7.)continue;
    vec2 rp=(uRip[i].xy-.5*res)/res.y,dv=p-rp;float rr=length(dv),front=age*.26;
    float tight=14./(1.+age*.55);
    float w=exp(-pow((rr-front)*tight,2.))*exp(-age*.5)*smoothstep(0.,.2,age);
    ps+=dv/(rr+1e-4)*sin((rr-front)*tight*3.)*w*.011;}
  vec3 col=field(ps,t,A);
  col+=supernovae(ps,t,A);
  col*=1.+mag;
  col+=meteors(p,t,A);
  vec2 rel=p-rc;float ang=atan(rel.y,rel.x);
  float flow=fbm3(vec2(ang*2.2-t*.35,dd*55.)+vec2(0.,t*.05));
  float dop=1.+.75*cos(ang-2.6);
  float disk=exp(-dd*42.)*(.2+1.1*flow*flow)*dop;
  col+=mix(vec3(1.,.45,.15),vec3(1.,.85,.6),flow)*disk*.55*uShow;
  float ring=exp(-pow((d-hz)*900.,2.))*1.6+exp(-pow((d-hz)*260.,2.))*.35;
  col+=vec3(1.,.9,.75)*ring*dop*.8*uShow;
  col*=smoothstep(hz*.92,hz,d)*step(0.,d)+0.;
  col*=uDim;
  // finish: tone map, gentle vignette, film grain
  col=1.-exp(-col*1.1);
  col=pow(col,vec3(.92));
  float vig=1.-.35*pow(length((fc/res-.5)*vec2(1.,.8)),2.2);
  col*=vig;
  col+=(h12(fc+fract(t)*91.)-.5)*.012;
  gl_FragColor=vec4(col,1.);
}`;
  var VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

  function createField(canvas, opt) {
    opt = opt || {};
    var maxScale = Math.min(opt.maxScale || 1.5, window.devicePixelRatio || 1), minScale = opt.minScale || .5;
    var gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    var sh = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    var prog, U = {};
    try { prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); }
    catch (e) { console.warn('Space:', e); return null; }
    var PAR = gl.getExtension('KHR_parallel_shader_compile'), live = 0; // 0 compiling, 1 ready, -1 failed
    function setup() {
      gl.useProgram(prog); var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['uRes', 'uTime', 'uRect', 'uCorner', 'uShow', 'uDim'].forEach(function (k) { U[k] = gl.getUniformLocation(prog, k); });
      U.uL = gl.getUniformLocation(prog, 'uL[0]'); U.uLK = gl.getUniformLocation(prog, 'uLK[0]');
      U.uLR = gl.getUniformLocation(prog, 'uLR[0]'); U.uRip = gl.getUniformLocation(prog, 'uRip[0]');
    }
    function ready() {
      if (live) return live > 0;
      if (PAR && !gl.getProgramParameter(prog, PAR.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { live = -1; console.warn('Space:', gl.getProgramInfoLog(prog)); return false; }
      setup(); live = 1; return true;
    }
    var scale = maxScale, lastT = 0, acc = 0, frames = 0;
    var resize = function () { canvas.width = Math.max(1, Math.round(innerWidth * scale)); canvas.height = Math.max(1, Math.round(innerHeight * scale)); };
    resize();
    function draw(t) {
      if (!ready()) return;
      var now = performance.now(); if (lastT) { var dt = (now - lastT) / 1000; if (dt < .5) { acc += dt; frames++; } } lastT = now;
      if (acc > 1.5) { var avg = acc / frames;
        if (avg > .026 && scale > minScale) { scale = Math.max(minScale, scale - .15); resize(); }
        else if (avg < .012 && scale < maxScale) { scale = Math.min(maxScale, scale + .1); resize(); }
        acc = 0; frames = 0; }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.uRes, canvas.width, canvas.height); gl.uniform1f(U.uTime, t);
      // no black hole, no lensing, no ripples — the pure deep field
      gl.uniform4f(U.uRect, -9999, -9999, -9998, -9998);
      gl.uniform1f(U.uCorner, 0); gl.uniform1f(U.uShow, 0); gl.uniform1f(U.uDim, 1);
      gl.uniform4fv(U.uL, new Float32Array(16)); gl.uniform1fv(U.uLK, new Float32Array(4));
      gl.uniform1fv(U.uLR, new Float32Array(4)); gl.uniform3fv(U.uRip, new Float32Array(12));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return { draw: draw, resize: resize, gl: gl, isReady: ready };
  }

  var cv = null, field = null, raf = 0, t0 = 0, running = false, resizeTimer = 0, fallback = false;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function makeCanvas() {
    cv = document.getElementById('spaceSky');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.id = 'spaceSky';
      cv.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(cv, document.body.firstChild);
    }
    return cv;
  }

  function gradientFallback() {
    // WebGL unavailable: quiet static deep-space gradient so the theme still reads as space.
    fallback = true;
    var c = makeCanvas();
    c.style.background =
      'radial-gradient(1200px 800px at 70% 20%, rgba(40,30,80,.5), transparent 60%),' +
      'radial-gradient(900px 700px at 20% 80%, rgba(10,50,70,.45), transparent 60%),' +
      'radial-gradient(1400px 1000px at 50% 50%, #080b1e, #04060f 70%, #02030a)';
  }

  function tick() {
    if (!running) return;
    if (!t0) t0 = performance.now();
    field.draw((performance.now() - t0) / 1000);
    // reduced-motion: render a single frame then hold still
    if (reduce) { running = false; return; }
    raf = requestAnimationFrame(tick);
  }

  function onResize() {
    if (!field) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { field.resize(); if (reduce && !raf) { /* repaint one frame */ running = true; tick(); } }, 150);
  }

  function start() {
    if (running || fallback) { if (cv) cv.style.display = ''; if (running) return; }
    var c = makeCanvas();
    c.style.display = '';
    if (!field) {
      field = createField(c, { maxScale: 1.5 });
      if (!field) { gradientFallback(); window.addEventListener('resize', onResize); return; }
      window.addEventListener('resize', onResize);
    }
    running = true; t0 = 0;
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (cv) cv.style.display = 'none';
  }

  window.TCISpace = { start: start, stop: stop };
})();
