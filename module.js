// The film and the interactive model share the same six assemblies and materials.
(() => {
  let canvas = document.getElementById('model');
  const viewport = canvas.parentElement;
  const range = document.getElementById('explode');
  const amount = document.getElementById('amount');
  const toggle = document.getElementById('assembly-toggle');
  const orbit = document.getElementById('orbit');
  const tag = viewport.querySelector('.part-label');
  const marker = viewport.querySelector('.part-point');
  const leader = viewport.querySelector('.part-leader');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const parts = {
    4: {name:'Радіатор', description:'Тепло переходить від чипа до основи радіатора. Ребра збільшують площу теплообміну.', anchor:[-.9,.38,.59]},
    3: {name:'Притискна рамка', description:'Червона рамка утримує тепловий вузол над платою. Після складання кріплення фіксує деталі разом.', anchor:[-.78,.15,1.07]},
    2: {name:'Обчислювальна плата', description:'У центрі плати — прискорювач під металевою кришкою. Навколо розміщені мікросхеми та лінії живлення.', anchor:[-.15,.276,.2]},
    1: {name:'Контактний блок', description:'Під платою розміщена матриця контактів. Вона з’єднує обчислювальний вузол з основою модуля.', anchor:[-.67,.285,.84]}
  };
  const assembled = [0,.292,.600,.851,1.02,1.25];
  const opened = [0,.75,1.56,2.38,3.23,3.84];
  const num = (n,min,max)=>Math.max(min,Math.min(max,n));
  let yaw=.63, targetYaw=yaw, tilt=.52, spread=.69, targetSpread=spread, part=4;
  let spinning=false, dragging=null, width=0,height=0,scale=0,mid=0;
  let renderer, frame=0, previous=0, onScreen=true, labelWidth=80, painted=false;
  const model = TaktGeometry.groups.map(shapes => shapes.map(shape => {
    const [kind,material,x,z,...v]=shape;
    if(kind===0) return {kind,material,x,z,w:v[0],d:v[1],y:v[2],h:v[3],radius:v[4],bevel:v[5],angle:0,sides:0};
    if(kind===1) return {kind,material,x,z,w:v[0]*2,d:v[0]*2,radius:v[0],y:v[1],h:v[2],sides:v[3],bevel:v[4],angle:0};
    const [xx,zz,y,d]=v, dx=xx-x, dz=zz-z;
    return {kind,material,x:(x+xx)/2,z:(z+zz)/2,w:Math.hypot(dx,dz),d,y,h:.0005,radius:0,bevel:0,angle:Math.atan2(dz,dx),sides:0};
  }));
  function offset(layer) {return assembled[layer]+(opened[layer]-assembled[layer])*spread;}
  function camera() {
    const cs=Math.cos(yaw),sn=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
    return {R:[cs,0,-sn],U:[-st*sn,ct,-st*cs],E:[ct*sn,st,ct*cs]};
  }
  function project(x,y,z,cam) {
    y-=mid;
    return [width*.51+(x*cam.R[0]+z*cam.R[2])*scale,
            height*.50-(x*cam.U[0]+y*cam.U[1]+z*cam.U[2])*scale,
            x*cam.E[0]+y*cam.E[1]+z*cam.E[2]];
  }
  // One shared bevel mesh per outline, then instance each solid in its assembly.
  function outlineMesh(sides) {
    const rim=[];
    if(sides) {
      for(let i=0;i<sides;i++){const a=i*2*Math.PI/sides;rim.push([0,0,Math.cos(a),Math.sin(a)]);}
    } else {
      for(let q=0;q<4;q++) for(let k=0;k<=5;k++){
        const a=(q+k/5)*Math.PI/2;
        rim.push([q===0||q===3?1:-1,q<=1?1:-1,Math.cos(a),Math.sin(a)]);
      }
    }
    const vertices=[],ny=[-.82,-.25,.25,.82];
    const point=(i,l,n)=>[...rim[i%rim.length],l,n];
    const center=(l,n)=>[0,0,0,0,l,n];
    function tri(a,b,c){vertices.push(...a,...b,...c);}
    for(let i=0;i<rim.length;i++){
      for(let k=0;k<3;k++){
        const a=point(i,k,ny[k]),b=point(i+1,k,ny[k]),c=point(i+1,k+1,ny[k+1]),d=point(i,k+1,ny[k+1]);
        tri(a,b,c);tri(a,c,d);
      }
      tri(center(3,1),point(i,3,1),point(i+1,3,1));
      tri(center(0,-1),point(i+1,0,-1),point(i,0,-1));
    }
    return new Float32Array(vertices);
  }
  function makeGL(gl){
    const vs=`#version 300 es
    precision highp float;
    layout(location=0) in vec4 outline; layout(location=1) in vec2 profile;
    layout(location=2) in vec4 place; layout(location=3) in vec4 dimensions;
    layout(location=4) in vec4 coating; layout(location=5) in vec2 finish;
    uniform vec3 R,U,E; uniform vec2 scaleXY; uniform float level,mid;
    out vec3 norm; out vec3 color; out vec2 surface;
    void main(){
      float bevel=min(finish.y,dimensions.z*.45);
      float k=profile.x;
      float rise=k<.5?0.:k<1.5?bevel:k<2.5?dimensions.z-bevel:dimensions.z;
      float inset=(k<.5||k>2.5)?bevel:0.;
      float rad=min(dimensions.w,min(dimensions.x,dimensions.y)*.5);
      vec2 local=outline.xy*(dimensions.xy*.5-rad)+outline.zw*(rad-inset);
      float c=cos(place.w),s=sin(place.w);mat2 turn=mat2(c,s,-s,c);
      vec2 xz=turn*local+place.xz;
      vec3 p=vec3(xz.x,place.y+level+rise-mid,xz.y);
      vec2 side=turn*outline.zw*sqrt(max(0.,1.-profile.y*profile.y));
      norm=vec3(side.x,profile.y,side.y);color=coating.rgb;surface=vec2(coating.a,finish.x);
      gl_Position=vec4(dot(p,R)*scaleXY.x+.02,dot(p,U)*scaleXY.y,-dot(p,E)/12.,1.);
    }`;
    const fs=`#version 300 es
    precision highp float;
    in vec3 norm; in vec3 color; in vec2 surface; uniform vec3 E; uniform float exposure;
    out vec4 pixel;
    void main(){
      vec3 n=normalize(norm),l=normalize(vec3(-.58,1.24,.72));vec3 r=reflect(-E,n);
      float metal=surface.x,rough=surface.y, facing=max(dot(n,E),0.);
      float sky=.26+.35*clamp((r.y+.58)*.78,0.,1.);
      float strip=1.3*exp(-pow((r.x+.69)/(.12+rough*.23),2.))*smoothstep(-.82,.18,r.y);
      float sweep=.65*exp(-pow((r.x+.30*r.z-.14)/(.27+rough*.25),2.))*smoothstep(-.6,.18,r.y);
      float rim=.74*exp(-pow((r.z+.80)/(.13+rough*.33),2.));
      float spec=pow(max(dot(n,normalize(E+l)),0.),32./(rough+.35));
      float diff=(.38+.11*max(n.y,0.)+.75*max(dot(n,l),0.))*(1.-metal*.42);
      vec3 c=color*(diff+metal*(sky+strip+sweep+rim));
      c+=vec3(.52,.59,.64)*(.02+.16*pow(1.-facing,4.))+vec3(.85,.87,.82)*spec*.24;
      pixel=vec4(clamp(c*exposure,vec3(0.),vec3(1.)),1.);
    }`;
    function shader(type,source) {
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));return s;
    }
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]])gl.attachShader(program,shader(type,src));
    gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const uniforms=Object.fromEntries(['R','U','E','scaleXY','level','mid','exposure'].map(k=>[k,gl.getUniformLocation(program,k)]));
    const shapes=new Map(),batches=[];
    function buffer(data){const a=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,a);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);return a;}
    function attrib(id,n,stride,off,divisor){gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,n,gl.FLOAT,false,stride*4,off*4);gl.vertexAttribDivisor(id,divisor);}
    model.forEach((solids,layer)=>{
      const sets=new Map();
      for(const p of solids) {
        if(!sets.has(p.sides))sets.set(p.sides,[]);
        const [r,g,b,metal,rough]=TaktGeometry.materials[p.material];
        sets.get(p.sides).push(p.x,p.y,p.z,p.angle,p.w,p.d,p.h,p.radius,r,g,b,metal,rough,p.bevel);
      }
      for(const [sides,values] of sets){
        const vao=gl.createVertexArray();gl.bindVertexArray(vao);
        if(!shapes.has(sides)){const data=outlineMesh(sides);shapes.set(sides,[buffer(data),data.length/6]);}
        const [shared,count]=shapes.get(sides);gl.bindBuffer(gl.ARRAY_BUFFER,shared);attrib(0,4,6,0,0);attrib(1,2,6,4,0);
        buffer(new Float32Array(values));attrib(2,4,14,0,1);attrib(3,4,14,4,1);attrib(4,4,14,8,1);attrib(5,2,14,12,1);
        batches.push({vao,count,instances:values.length/14,layer});
      }
    });
    gl.bindVertexArray(null);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
    return cam=>{
      gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);
      for(const k of ['R','U','E'])gl.uniform3fv(uniforms[k],cam[k]);
      gl.uniform2f(uniforms.scaleXY,2*scale/width,2*scale/height);gl.uniform1f(uniforms.mid,mid);
      for(const batch of batches){
        const active=batch.layer===part || (part===4&&batch.layer===5);
        gl.uniform1f(uniforms.exposure,active?1.16:.9);
        gl.uniform1f(uniforms.level,offset(batch.layer));gl.bindVertexArray(batch.vao);
        gl.drawArraysInstanced(gl.TRIANGLES,0,batch.count,batch.instances);
      }
      gl.bindVertexArray(null);
    };
  }
  function makeFallback(ctx) {
    // In reduced graphics mode keep the same primary silhouettes and 3-D camera.
    const visible=model.map((arr,group)=>arr.filter((p,i)=>Math.max(p.w,p.d)>.075||(group===1&&i%6===0)));
    return cam=>{
      ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);ctx.clearRect(0,0,width,height);
      const faces=[];
      for(const [layer,shapes] of visible.entries()) for(const p of shapes){
        const floor=p.y+offset(layer),top=floor+p.h;
        const halfW=p.w/2,halfD=p.d/2,r=Math.min(p.radius,halfW,halfD);
        const corners=p.sides?Array.from({length:8},(_,i)=>[r*Math.cos(i*Math.PI/4),r*Math.sin(i*Math.PI/4)]):
          [[-halfW+r,-halfD],[halfW-r,-halfD],[halfW,-halfD+r],[halfW,halfD-r],[halfW-r,halfD],[-halfW+r,halfD],[-halfW,halfD-r],[-halfW,-halfD+r]];
        const cos=Math.cos(p.angle),sin=Math.sin(p.angle);
        const ring=y=>corners.map(([x,z])=>project(p.x+x*cos-z*sin,y,p.z+x*sin+z*cos,cam));
        const a=ring(floor),b=ring(top),rgb=TaktGeometry.materials[p.material];
        function face(points,light){faces.push({points,z:points.reduce((tot,v)=>tot+v[2],0)/points.length,color:'rgb('+rgb.slice(0,3).map(n=>Math.min(255,Math.round((n*light+.025)*255))).join(',')+')'});}
        for(let i=0;i<a.length;i++){
          const j=(i+1)%a.length;
          face([a[i],a[j],b[j],b[i]],.52+.46*Math.abs(Math.sin((i+.4)/a.length*Math.PI*2+yaw)));
        }
        face(b,layer===part?1.4:1.12);
      }
      faces.sort((a,b)=>a.z-b.z);
      for(const f of faces){ctx.beginPath();f.points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=f.color;ctx.fill();}
    };
  }
  function prepare() {
    if(renderer)return;
    let gl;
    try {gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});if(gl&&gl.createVertexArray)renderer=makeGL(gl);}catch{}
    if(renderer){canvas.dataset.renderer='webgl';return;}
    if(gl && gl.createVertexArray){const copy=canvas.cloneNode(false);canvas.replaceWith(copy);canvas=copy;bindCanvas();}
    const ctx=canvas.getContext('2d');
    if(ctx){renderer=makeFallback(ctx);canvas.dataset.renderer='technical';}
  }
  function draw() {
    if(!width||!height||!renderer)return;
    scale=Math.min(width/4.9,height/(3.36+2.38*spread));mid=.70+1.27*spread;
    const cam=camera();renderer(cam);painted=true;
    const [x,y,z]=parts[part].anchor;
    const point=project(x,y+offset(part),z,cam);
    const tagX=13,tagY=num(point[1]-39,3,height-27),startX=tagX+labelWidth,startY=tagY+12;
    const dx=point[0]-startX,dy=point[1]-startY;
    tag.style.transform='translate('+tagX+'px,'+tagY+'px)';
    marker.style.transform='translate('+(point[0]-4)+'px,'+(point[1]-4)+'px)';
    leader.style.width=Math.hypot(dx,dy)+'px';leader.style.transform='translate('+startX+'px,'+startY+'px) rotate('+Math.atan2(dy,dx)+'rad)';
    const hide=spread<.18&&part!==4;
    for(const thing of [tag,marker,leader])thing.hidden=hide;
  }
  function tick(now){
    frame=0;if(document.hidden || (!onScreen && painted))return;
    prepare(); const dt=previous?Math.min(60,now-previous):16;previous=now;
    if(spinning&&!dragging)targetYaw+=dt*.00022;
    const blend=motion.matches?1:1-Math.exp(-dt/105);
    yaw+=(targetYaw-yaw)*blend;spread+=(targetSpread-spread)*blend;
    if(Math.abs(targetSpread-spread)<.001)spread=targetSpread;
    if(Math.abs(targetYaw-yaw)<.0008)yaw=targetYaw;
    draw();
    if(onScreen && (spinning||yaw!==targetYaw||spread!==targetSpread))frame=requestAnimationFrame(tick);else previous=0;
  }
  function wake(){if(!frame && (onScreen||!painted) && !document.hidden)frame=requestAnimationFrame(tick);}
  function resize() {
    const r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
    width=r.width;height=r.height;
    const backingWidth=Math.max(1,Math.round(width*dpr)),backingHeight=Math.max(1,Math.round(height*dpr));
    if(canvas.width!==backingWidth || canvas.height!==backingHeight){
      canvas.width=backingWidth;canvas.height=backingHeight;painted=false;
    }
    labelWidth=tag.getBoundingClientRect().width;wake();
  }
  function spin(on){spinning=on;orbit.setAttribute('aria-pressed',String(on));orbit.textContent=on?'Зупинити обертання':'Автообертання';wake();}
  function openTo(value){
    targetSpread=num(value,0,1);const pct=Math.round(targetSpread*100);
    range.value=pct;amount.textContent=pct+'%';
    const closed=pct<40;
    toggle.textContent=closed?'↗  Розібрати':'↘  Зібрати';
    document.getElementById('assembly-state').textContent=pct===0?'Модуль зібрано':pct===100?'Відкритий розріз':'Модуль у розрізі';
    wake();
  }
  function choose(layer,open){
    part=layer;
    for(const btn of document.querySelectorAll('[data-part]'))btn.setAttribute('aria-pressed',String(+btn.dataset.part===part));
    tag.textContent=parts[part].name;document.getElementById('partdesc').textContent=parts[part].description;
    document.getElementById('partdesc').dataset.part=part;labelWidth=tag.getBoundingClientRect().width;
    if(open){spin(false);openTo(1);}
    wake();
  }
  function bindCanvas(){
    canvas.addEventListener('pointerdown',e=>{if(!e.isPrimary)return;dragging={id:e.pointerId,x:e.clientX,yaw:targetYaw};spin(false);canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{if(dragging&&dragging.id===e.pointerId){targetYaw=dragging.yaw+(e.clientX-dragging.x)*.011;wake();}});
    for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{dragging=null;});
    canvas.addEventListener('keydown',e=>{if(!['ArrowRight','ArrowLeft'].includes(e.key))return;e.preventDefault();spin(false);targetYaw+=e.key==='ArrowRight'?.24:-.24;wake();});
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(frame)cancelAnimationFrame(frame);frame=0;renderer=null;});
    canvas.addEventListener('webglcontextrestored',()=>{renderer=null;painted=false;wake();});
  }
  bindCanvas();
  for(const btn of document.querySelectorAll('[data-part]'))btn.addEventListener('click',()=>choose(+btn.dataset.part,true));
  toggle.addEventListener('click',()=>{spin(false);openTo(targetSpread<.4?1:0);});
  orbit.addEventListener('click',()=>spin(!spinning));
  range.addEventListener('input',()=>openTo(+range.value/100));
  document.addEventListener('takt:inspect',()=>{spin(false);targetYaw=.63;choose(4,false);openTo(0);});
  document.getElementById('test-module').addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();document.getElementById('launch').click();});
  new IntersectionObserver(entries=>{onScreen=entries[0].isIntersecting;if(onScreen)wake();},{rootMargin:'100px'}).observe(viewport);
  new ResizeObserver(resize).observe(viewport);
  document.addEventListener('visibilitychange',wake);motion.addEventListener('change',()=>{if(motion.matches)spin(false);});
  choose(4,false);openTo(.69);resize();
})();
