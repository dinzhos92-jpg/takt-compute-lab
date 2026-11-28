(() => {
  const canvas=document.querySelector('#model'),ctx=canvas.getContext('2d');
  if(!ctx)return;
  const explode=document.querySelector('#explode'),toggle=document.querySelector('#orbit');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let angle=-0.53,spinning=!reduced.matches,selected=0,drag=null,onscreen=true;
  let frame=0,last=0,width=1,height=1,scale=1,faces=[];
  const desc=['Ребра збільшують площу поверхні, через яку відводиться тепло.','Прискорювач виконує обчислення моделі. У симуляторі один вузол обробляє один запит за раз.','Плата з’єднує компоненти й забезпечує обмін даними та живлення.'];
  function project(x,y,z){
    const c=Math.cos(angle),s=Math.sin(angle),d=z*c-x*s;
    return [width/2+(x*c+z*s)*scale,height*.55+(d*.45-y*.89)*scale,d*.89+y*.45];
  }
  function face(vertices,color,stroke){
    const points=vertices.map(p=>project(...p));
    faces.push({points,depth:points.reduce((a,p)=>a+p[2],0)/points.length,color,stroke});
  }
  function plate(x,z,w,d,y,h,cut,colors){
    const a=w/2,b=d/2,k=Math.min(cut,a,b);
    const outline=[[-a+k,-b],[a-k,-b],[a,-b+k],[a,b-k],[a-k,b],[-a+k,b],[-a,b-k],[-a,-b+k]];
    const ring=alt=>outline.map(([u,v])=>[x+u,alt,z+v]);
    const bot=ring(y),top=ring(y+h);
    for(let i=0;i<8;i++){
      const j=(i+1)%8,dx=top[j][0]-top[i][0],dz=top[j][2]-top[i][2];
      const n=Math.hypot(dx,dz)||1;
      const light=.48+.45*Math.max(0,(-dz*.68-dx*.73)/n);
      const col=colors.side.map(v=>Math.round(v*light));
      face([bot[i],bot[j],top[j],top[i]],'rgb('+col.join(',')+')');
    }
    face(top,colors.top,colors.edge);
  }
  function draw(){
    ctx.clearRect(0,0,width,height);
    scale=Math.min(width/165,height/135);
    const g=Number(explode.value)*.35;
    const base=-31-g*.75,pcb=-18-g*.20,die=-6+g*.36,roof=9+g*.95;
    faces=[];
    const steel={side:[164,176,184],top:'#aeb6bc',edge:'#c3cbd2'},dark={side:[70,77,85],top:'#43494e',edge:'#666c70'},board={side:[113,118,125],top:'#565e63',edge:selected===2?'#ff7c6f':'#88a0a0'};
    const red={side:[220,64,60],top:'#db4b43',edge:'#f8897e'};
    plate(0,0,88,73,base,6,5,steel);
    for(let i=0;i<9;i++)for(let j=0;j<7;j++)plate(-32+i*8,-23+j*7.5,1.5,1.5,base+6,4,0,{top:'#d6bb88',side:[181,151,95]});
    plate(0,0,82,69,pcb,4,3,board);
    for(let i=0;i<7;i++){
      plate(-28+i*7,-22,1,10,pcb+4,.15,.15,steel);
      plate(-25+i*7,22,1,11,pcb+4,.15,.15,steel);
    }
    for(let x of [-28,28])for(let z of [-12,0,12])plate(x,z,8,8,pcb+4,1.5,1,dark);
    plate(0,0,39,33,die,3,1.9,selected===1?red:steel);
    plate(0,0,30,24,die+3,.6,1,{top:'#d4d7d7',side:[150,157,157],edge:'#edf0f0'});
    plate(0,0,82,66,roof,4.3,3.2,selected===0?red:dark);
    for(let i=0;i<23;i++)plate(-38+i*3.45,0,1.55,63,roof+4.3,6,0.55,{top:'#b7bdc1',side:[98,106,110],edge:null});
    const shadow=ctx.createRadialGradient(width*.5,height*.78,2,width*.5,height*.78,width*.3);shadow.addColorStop(0,'rgba(5,7,9,.45)');shadow.addColorStop(1,'rgba(5,7,9,0)');ctx.fillStyle=shadow;ctx.save();ctx.translate(0,height*.60);ctx.scale(1,.25);ctx.fillRect(0,-height*3,width,height*7);ctx.restore();
    faces.sort((a,b)=>a.depth-b.depth);
    for(const f of faces){ctx.beginPath();f.points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=f.color;ctx.fill();if(f.stroke){ctx.strokeStyle=f.stroke;ctx.lineWidth=.48;ctx.stroke();}}
  }
  function tick(now){frame=0;const delta=last?Math.min(50,now-last):0;last=now;if(spinning&&!drag)angle+=delta*.000115;draw();if(spinning&&onscreen&&!document.hidden&&!drag)frame=requestAnimationFrame(tick);}
  function wake(){if(!frame&&onscreen&&!document.hidden){last=0;frame=requestAnimationFrame(tick);}}
  function resize(){const r=canvas.getBoundingClientRect(),p=Math.min(devicePixelRatio||1,2);width=Math.max(1,r.width);height=Math.max(1,r.height);canvas.width=Math.round(width*p);canvas.height=Math.round(height*p);ctx.setTransform(p,0,0,p,0,0);draw();wake();}
  function setSpin(on){spinning=on;toggle.setAttribute('aria-pressed',String(on));toggle.textContent=on?'Пауза обертання':'Обертати модель';wake();}
  toggle.addEventListener('click',()=>setSpin(!spinning));
  explode.addEventListener('input',()=>{document.querySelector('#amount').textContent=explode.value+'%';draw();});
  canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,a:angle};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(drag){angle=drag.a+(e.clientX-drag.x)*.011;draw();}});
  function end(){drag=null;wake();}
  canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
  canvas.addEventListener('keydown',e=>{if(!['ArrowRight','ArrowLeft'].includes(e.key))return;e.preventDefault();setSpin(false);angle+=e.key==='ArrowRight'?.18:-.18;draw();});
  document.querySelectorAll('[data-part]').forEach(btn=>btn.addEventListener('click',()=>{selected=Number(btn.dataset.part);for(const item of document.querySelectorAll('[data-part]'))item.setAttribute('aria-pressed',String(item===btn));document.querySelector('#partdesc').textContent=desc[selected];draw();}));
  reduced.addEventListener('change',()=>setSpin(!reduced.matches));
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(entries=>{onscreen=entries[0].isIntersecting;if(onscreen)wake();}).observe(canvas);
  document.addEventListener('visibilitychange',wake);setSpin(spinning);resize();
})();
