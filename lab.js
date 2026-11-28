(() => {
  const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const nodeInput=$('#nodes'),rateInput=$('#rate'),timeInput=$('#time'),graph=$('#graph');
  const fmt=new Intl.NumberFormat('uk-UA',{maximumFractionDigits:2});
  const sec=ms=>fmt.format(ms/1000)+' с';
  const profileNotes={steady:'Щосекунди надходить однакова кількість запитів.',burst:'Від 20-ї до 35-ї секунди потік зростає утричі.',waves:'Кожні 20 секунд потік зростає утричі на 5 секунд.'};
  const qs=new URLSearchParams(location.search);
  let profile=Object.hasOwn(profileNotes,qs.get('profile'))?qs.get('profile'):'burst';
  const bounded=(value,min,max,backup)=>{const n=Number(value);return value!==null&&Number.isInteger(n)&&n>=min&&n<=max?n:backup;};
  nodeInput.value=String(bounded(qs.get('nodes'),1,8,2));rateInput.value=String(bounded(qs.get('rate'),1,12,2));
  timeInput.value=String(bounded(qs.get('t'),0,60,30));
  let result,baseline=null,timer=0,graphBounds;
  function settings(){return {nodes:Number(nodeInput.value),rate:Number(rateInput.value),profile};}
  function stop(){if(timer)clearInterval(timer);timer=0;$('#play').textContent='▶';$('#play').setAttribute('aria-label','Відтворити хід симуляції');}
  function drawGraph(){
    const ctx=graph.getContext('2d');if(!ctx||!result)return;
    const rect=graph.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height),dpi=Math.min(devicePixelRatio||1,2);
    graph.width=Math.round(w*dpi);graph.height=Math.round(h*dpi);ctx.setTransform(dpi,0,0,dpi,0,0);
    const left=32,right=12,top=13,bottom=23,plotW=Math.max(1,w-left-right),plotH=Math.max(1,h-top-bottom);
    graphBounds={left,plotW};
    const maxQ=Math.max(result.peak,baseline?.data.peak||0,4);
    const perLine=Math.ceil(maxQ/4),limit=perLine*4;
    const x=t=>left+plotW*t/60,y=n=>top+plotH*(1-n/limit);
    ctx.font='10px monospace';ctx.fillStyle='#535b60';ctx.textAlign='right';ctx.textBaseline='middle';
    for(let i=0;i<=4;i++){const n=perLine*i;ctx.strokeStyle='#e0e3e4';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,y(n));ctx.lineTo(w-right,y(n));ctx.stroke();ctx.fillText(String(n),left-6,y(n));}
    ctx.textAlign='center';ctx.textBaseline='bottom';
    for(const t of [0,15,30,45,60]){ctx.fillText(String(t)+'с',x(t),h);}
    function trace(data,col,fill,dash){
      ctx.beginPath();data.series.forEach((d,i)=>{if(!i)ctx.moveTo(x(i),y(d.queue));else ctx.lineTo(x(i),y(d.queue));});
      if(fill){ctx.lineTo(x(60),y(0));ctx.lineTo(x(0),y(0));ctx.closePath();ctx.fillStyle=fill;ctx.fill();return;}
      ctx.strokeStyle=col;ctx.lineWidth=dash?1.8:2.6;ctx.setLineDash(dash?[5,4]:[]);ctx.stroke();ctx.setLineDash([]);
    }
    const gradient=ctx.createLinearGradient(0,top,0,top+plotH);gradient.addColorStop(0,'rgba(225,63,51,.25)');gradient.addColorStop(1,'rgba(225,63,51,.015)');
    trace(result,null,gradient,false);if(baseline)trace(baseline.data,'#424b54',null,true);trace(result,'#c33730',null,false);
    const t=Number(timeInput.value),point=result.series[t];ctx.strokeStyle='#687078';ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(x(t),top);ctx.lineTo(x(t),y(0));ctx.stroke();ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(x(t),y(point.queue),4.6,0,2*Math.PI);ctx.fillStyle='#be322e';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=1.5;ctx.stroke();
  }
  function updateTime(){const t=Number(timeInput.value),s=result.series[t];$('#tt').textContent=t+' с';$('#instant').textContent='У черзі: '+s.queue+'   ·   Зайняті вузли: '+s.busy+'/'+nodeInput.value+'   ·   Готово: '+s.done;drawGraph();}
  function compare(){const el=$('#comparison');el.hidden=!baseline;if(!baseline)return;
    const prev=baseline.data.p95,current=result.p95;const message=prev===current?'P95 без змін':current<prev?'P95 зменшився':'P95 збільшився';
    $('#compare-title').textContent=message+'  ·  '+sec(prev)+' → '+sec(current);
    $('#compare-detail').textContent='A: '+baseline.config.nodes+' вузл. (пунктир)  /  B: '+nodeInput.value+' вузл. (червона лінія). Однаковий потік: '+result.jobs+' запитів.';
  }
  function recalc(){stop();const config=settings();
    if(baseline&&(baseline.config.rate!==config.rate||baseline.config.profile!==config.profile)){baseline=null;$('#share-status').textContent='Потік змінився. Зафіксуйте новий варіант A для коректного порівняння.';}else $('#share-status').textContent='';
    result=TaktModel.simulate(config);$('#nn').textContent=config.nodes;$('#rr').textContent=config.rate+' /с';
    $('#profile-note').textContent=profileNotes[profile];for(const p of all('[data-profile]'))p.setAttribute('aria-pressed',String(p.dataset.profile===profile));
    $('#p95').textContent=sec(result.p95);$('#peak').textContent=String(result.peak);$('#util').textContent=Math.round(result.util)+'%';compare();updateTime();
  }
  nodeInput.addEventListener('input',recalc);rateInput.addEventListener('input',recalc);
  for(const p of all('[data-profile]'))p.addEventListener('click',()=>{profile=p.dataset.profile;recalc();});
  $('#pin').addEventListener('click',()=>{baseline={config:settings(),data:result};compare();drawGraph();$('#share-status').textContent='Варіант A зафіксовано. Змініть кількість вузлів.';});
  $('#unpin').addEventListener('click',()=>{baseline=null;$('#share-status').textContent='';compare();drawGraph();$('#pin').focus();});
  timeInput.addEventListener('input',()=>{stop();updateTime();});
  graph.addEventListener('pointerdown',e=>{if(!graphBounds)return;stop();const pos=e.clientX-graph.getBoundingClientRect().x;timeInput.value=String(Math.max(0,Math.min(60,Math.round((pos-graphBounds.left)*60/graphBounds.plotW))));updateTime();});
  $('#play').addEventListener('click',()=>{
    if(timer){stop();return;}if(Number(timeInput.value)>=60)timeInput.value='0';
    $('#play').textContent='Ⅱ';$('#play').setAttribute('aria-label','Пауза симуляції');updateTime();
    timer=setInterval(()=>{timeInput.value=String(Number(timeInput.value)+1);updateTime();if(Number(timeInput.value)===60)stop();},155);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  $('#share').addEventListener('click',async()=>{
    const url=new URL('https://dinzhos92-jpg.github.io/takt-compute-lab/');const c=settings();
    for(const [k,v] of Object.entries({...c,t:timeInput.value}))url.searchParams.set(k,String(v));url.hash='lab';
    const msg=$('#share-status');
    try{await navigator.clipboard.writeText(url.href);msg.textContent='Посилання на цей сценарій скопійовано.';}
    catch{const input=document.createElement('input');input.value=url.href;input.readOnly=true;input.setAttribute('aria-label','Посилання на сценарій');msg.replaceChildren('Скопіюйте посилання:',input);input.select();}
  });
  $('#export').addEventListener('click',()=>{
    const c=settings();const rows=['profile,nodes,requests_per_second,second,waiting,busy,completed'];
    for(const s of result.series)rows.push([c.profile,c.nodes,c.rate,s.second,s.queue,s.busy,s.done].join(','));
    const url=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='TAKT-'+c.profile+'-'+c.nodes+'-nodes.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);$('#share-status').textContent='CSV підготовлено. 61 вимір від 0 до 60 секунд.';
  });
  const film=$('#film-dialog'),movie=$('#movie'),method=$('#method-dialog');
  $('#film').addEventListener('click',()=>{film.showModal();movie.play().catch(()=>{});});
  film.addEventListener('close',()=>movie.pause());
  for(const btn of all('[data-method]'))btn.addEventListener('click',()=>method.showModal());
  for(const d of all('dialog')){d.querySelector('.close').addEventListener('click',()=>d.close());d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();});}
  new ResizeObserver(drawGraph).observe(graph);recalc();
})();
