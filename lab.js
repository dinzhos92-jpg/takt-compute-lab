(() => {
  const el = id => document.getElementById(id);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const params = new URLSearchParams(location.search);
  const fmt = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 });
  const seconds = ms => fmt.format(ms / 1000) + ' с';
  const clamp = (number, min, max) => Math.max(min, Math.min(max, number));
  const notes = {
    steady: 'Однакова кількість запитів щосекунди.',
    burst: 'Від 20-ї до 35-ї секунди потік зростає утричі.',
    waves: 'Кожні 20 секунд — п’ятисекундний сплеск.'
  };
  let profile = Object.hasOwn(notes, params.get('profile')) ? params.get('profile') : 'burst';
  let comparing = params.get('compare') === '1';
  let a, b, time = 0, frame = 0, bounds, displayedSecond = -1;
  const graph = el('graph');
  const ctx = graph.getContext('2d');
  const bankLeds = {a: [], b: []};
  for (const key of ['a','b']) {
    for (let i=0; i<8; i++) bankLeds[key].push(el('lanes-'+key).appendChild(document.createElement('i')));
  }
  for (const [id, key] of [['nodes','nodes'],['nodes-b','b'],['rate','rate'],['time','t']]) {
    const input = el(id);
    const value = Number(params.get(key));
    if (params.has(key) && Number.isInteger(value) && value >= +input.min && value <= +input.max) input.value=String(value);
  }
  time = Number(el('time').value);
  const config = id => ({ nodes: +el(id).value, rate: +el('rate').value, profile });
  function pause() {
    if (frame) cancelAnimationFrame(frame);
    frame=0;
    el('play').classList.remove('playing');
    el('play').setAttribute('aria-label', time >= 60 ? 'Повторити хід досліду' : 'Відтворити хід досліду');
    el('instrument').classList.remove('running');
  }
  function draw() {
    if (!ctx || !a) return;
    const rect=graph.getBoundingClientRect(), w=rect.width, h=rect.height;
    if (w<1 || h<1) return;
    const dpr=Math.min(devicePixelRatio||1,2);
    if (graph.width!==Math.round(w*dpr)||graph.height!==Math.round(h*dpr)) {
      graph.width=Math.round(w*dpr); graph.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
    const pad={l:32,r:10,t:12,b:23}, dx=w-pad.l-pad.r, dy=h-pad.t-pad.b;
    bounds={left:pad.l,width:dx};
    const limit=Math.max(4,Math.ceil(Math.max(a.peak,comparing?b.peak:0)/4)*4);
    const x=t=>pad.l+dx*t/60, y=n=>pad.t+dy*(1-n/limit);
    ctx.fillStyle='#ff6b4c10';
    const bands=profile==='burst'?[[20,35]]:profile==='waves'?[[0,5],[20,25],[40,45]]:[];
    for(const [start,end] of bands) ctx.fillRect(x(start),pad.t,x(end)-x(start),dy);
    ctx.font='10px ui-monospace, monospace';ctx.textAlign='right';ctx.textBaseline='middle';ctx.lineWidth=1;
    for(let i=0;i<=4;i++) {
      const n=limit*i/4;
      ctx.strokeStyle='#ffffff19'; ctx.beginPath();ctx.moveTo(pad.l,y(n));ctx.lineTo(x(60),y(n));ctx.stroke();
      ctx.fillStyle='#b2bdba';ctx.fillText(n,pad.l-7,y(n));
    }
    ctx.textAlign='center';ctx.textBaseline='bottom';
    for(const t of [0,15,30,45,60]) ctx.fillText(t+'с',x(t),h);
    function trace(run,color,dashes) {
      ctx.lineJoin='round';ctx.lineWidth=2.3;ctx.strokeStyle=color;ctx.setLineDash(dashes);
      ctx.beginPath();ctx.moveTo(x(0),y(0));
      let previous=0;
      for(const point of run.trace) {
        const px=x(point.ms/1000);
        ctx.lineTo(px,y(previous));ctx.lineTo(px,y(point.queue));previous=point.queue;
      }
      ctx.stroke();ctx.setLineDash([]);
    }
    trace(a,comparing?'#aab7b5':'#c7e1dc',comparing?[5,4]:[]);
    if (comparing) trace(b,'#ff795c',[]);
    ctx.strokeStyle='#f4eee577';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x(time),pad.t);ctx.lineTo(x(time),y(0));ctx.stroke();
    for(const [run,color] of (comparing?[[a,'#d9e4e2'],[b,'#ff795c']]:[[a,'#d9e4e2']])) {
      let lo=0,hi=run.trace.length-1;
      while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(run.trace[mid].ms<=time*1000)lo=mid;else hi=mid-1;}
      const n=run.trace[lo].queue;
      ctx.beginPath();ctx.arc(x(time),y(n),4.1,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#1b2222';ctx.stroke();
    }
  }
  function updateTime() {
    const t=Math.floor(time);
    if(t===displayedSecond) { draw(); return; }
    displayedSecond=t;
    el('time').value=t; el('tt').textContent=t+' с'; el('clock').textContent=t===60?'01:00':'00:'+String(t).padStart(2,'0');
    for(const [key,run,id] of [['a',a,'nodes'],['b',b,'nodes-b']]) {
      const state=run.series[t], nodes=+el(id).value;
      bankLeds[key].forEach((led,i)=>{led.hidden=i>=nodes;led.classList.toggle('busy',Boolean(state.mask & (1<<i)));});
      el('lanes-'+key).setAttribute('aria-label','Зайнято '+state.busy+' з '+nodes+' вузлів');
      el('queue-'+key).textContent='У черзі: '+state.queue;
    }
    draw();
  }
  function playback() {
    pause();if(time>=60)time=0;
    const start=performance.now(),from=time;
    el('play').classList.add('playing');el('instrument').classList.add('running');el('play').setAttribute('aria-label','Пауза досліду');
    const tick=now=>{
      time=Math.min(60,from+(now-start)*.008);
      updateTime();
      if(time<60) frame=requestAnimationFrame(tick); else pause();
    };
    frame=requestAnimationFrame(tick);
  }
  function refresh() {
    displayedSecond=-1;
    a=TaktModel.simulate(config('nodes'));b=TaktModel.simulate(config('nodes-b'));
    el('nn').textContent=el('nodes').value; el('nb').textContent=el('nodes-b').value;el('rr').textContent=el('rate').value+' /с';
    el('profile-note').textContent=notes[profile];
    for(const btn of all('[data-profile]')) btn.setAttribute('aria-pressed',String(btn.dataset.profile===profile));
    for(const btn of all('[data-step]')) {
      const field=el(btn.dataset.step);
      btn.disabled=+btn.dataset.delta<0 ? +field.value<=+field.min : +field.value>=+field.max;
    }
    el('scope-result').hidden=!comparing;el('comparison').hidden=!comparing;el('legend-b').hidden=!comparing;el('bank-b').hidden=!comparing;
    el('mode').textContent=comparing?'Порівняння A / B':'Перегляд A';
    el('legend-a').textContent='A · '+el('nodes').value+' вузл.';el('legend-b-text').textContent='B · '+el('nodes-b').value+' вузл.';
    el('run-label').textContent=comparing?'Повторити дослід':'Порівняти A і B';
    if(comparing) {
      const pct=Math.round(Math.abs(1-b.p95/a.p95)*100);
      const diff=seconds(Math.abs(a.p95-b.p95));
      el('result-a').classList.toggle('winner',a.p95<b.p95);
      el('result-b').classList.toggle('winner',b.p95<a.p95);
      el('scope-result').textContent='P95  ·  A '+seconds(a.p95)+'   /   B '+seconds(b.p95);
      el('compare-title').textContent=a.p95===b.p95?'Однаковий час відповіді':(b.p95<a.p95?'B швидше на ':'A швидше на ')+diff;
      el('compare-detail').textContent=a.p95===b.p95?'Обидва кластери мають однаковий P95 на потоці з '+a.jobs+' запитів.':'P95 у B на '+pct+'% '+(b.p95<a.p95?'нижчий':'вищий')+', ніж у A. Обидва отримали '+a.jobs+' запитів.';
      for(const [key,run,id] of [['a',a,'nodes'],['b',b,'nodes-b']]) {
        el('cfg-'+key).textContent=key.toUpperCase()+' / '+el(id).value+' вузл.';
        el('p95-'+key).textContent=seconds(run.p95);el('peak-'+key).textContent=run.peak;
      }
      el('run-status').textContent='Готово · A '+seconds(a.p95)+'  /  B '+seconds(b.p95)+' за P95.';
    }
    updateTime();
  }
  function launch() {
    pause();comparing=true;time=reduced.matches?30:0;refresh();
    if(!reduced.matches) playback();
    const target=el('instrument');
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'});
  }
  el('pin').addEventListener('click',launch);
  el('launch').addEventListener('click',event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();try { history.replaceState(null,'','#lab'); } catch { /* Local previews may have an opaque origin. */ } launch();});
  el('unpin').addEventListener('click',()=>{
    pause();comparing=false;time=0;refresh();
    el('run-status').textContent='Порівняння завершено. Налаштування A і B збережено.';
    el('pin').focus();
  });
  for(const btn of all('[data-profile]')) btn.addEventListener('click',()=>{profile=btn.dataset.profile;refresh();});
  for(const id of ['rate','nodes','nodes-b']) el(id).addEventListener('input',refresh);
  for(const btn of all('[data-step]')) btn.addEventListener('click',()=>{
    const field=el(btn.dataset.step);field.value=clamp(+field.value + Number(btn.dataset.delta),+field.min,+field.max);refresh();
  });
  el('time').addEventListener('input',()=>{pause();time=+el('time').value;updateTime();});
  graph.addEventListener('pointerdown',event=>{
    if(!bounds)return;
    pause();time=clamp(Math.round(60*(event.clientX-graph.getBoundingClientRect().left-bounds.left)/bounds.width),0,60);updateTime();
  });
  el('play').addEventListener('click',()=>frame?pause():playback());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  reduced.addEventListener('change',()=>{if(reduced.matches)pause();});
  el('share').addEventListener('click',async()=>{
    const url=new URL('https://dinzhos92-jpg.github.io/takt-compute-lab/');
    url.search=new URLSearchParams({...config('nodes'),b:el('nodes-b').value,compare:comparing?'1':'0',t:Math.floor(time)});url.hash='lab';
    const status=el('share-status');try {await navigator.clipboard.writeText(url.href);status.textContent='Посилання на сценарій скопійовано.';el('share').textContent='Скопійовано ✓';}
    catch {const input=document.createElement('input');input.value=url.href;input.readOnly=true;input.setAttribute('aria-label','Посилання на сценарій');status.replaceChildren('Посилання на сценарій ',input);input.focus();input.select();}
  });
  el('export').addEventListener('click',()=>{
    const rows=['variant,profile,nodes,requests_per_second,second,waiting,busy,completed'];
    for(const [key,run,id] of (comparing?[['A',a,'nodes'],['B',b,'nodes-b']]:[['A',a,'nodes']])) {
      for(const s of run.series) rows.push([key,profile,el(id).value,el('rate').value,s.second,s.queue,s.busy,s.done].join(','));
    }
    const url=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='TAKT-'+profile+(comparing?'-AB':'-A')+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
    el('share-status').textContent='CSV підготовлено · '+(rows.length-1)+' рядків даних.';el('export').textContent='CSV готовий ✓';
  });
  for (const id of ['nodes','nodes-b','rate','time']) el(id).addEventListener('input',resetFeedback);
  function resetFeedback(){el('share').textContent='Скопіювати сценарій';el('export').textContent='Завантажити CSV ↓';el('share-status').replaceChildren();}
  for (const btn of all('[data-step],[data-profile],#pin,#unpin')) btn.addEventListener('click',resetFeedback);
  const film=el('film-dialog'),movie=el('movie'),method=el('method-dialog');
  const chapters = all('[data-chapter]');
  let pendingChapter=null;
  function paintFilm(t, ended=false) {
    const active=chapters.filter(btn=>Number(btn.dataset.chapter)<=t).at(-1);
    for(const button of chapters) {
      if(button===active)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');
    }
    el('film-next').hidden=!ended;
    el('film-time').textContent='0:'+String(Math.floor(t)).padStart(2,'0')+' / 0:12';
  }
  function seekFilm(t) {
    pendingChapter=t;paintFilm(t);
    if(movie.readyState>=1){movie.currentTime=t;pendingChapter=null;}
  }
  movie.addEventListener('loadedmetadata',()=>{
    if(film.open && pendingChapter!==null){movie.currentTime=pendingChapter;pendingChapter=null;}
  });
  function updateFilm() {paintFilm(pendingChapter ?? movie.currentTime ?? 0,movie.ended);}
  function playFilm() {
    movie.play().catch(()=>{ if(film.open) el('film-error').textContent='Натисніть відтворення у плеєрі.'; });
  }
  el('film').addEventListener('click',()=>{
    film.showModal();el('film-error').textContent='';seekFilm(0);playFilm();
  });
  movie.addEventListener('timeupdate',updateFilm);
  movie.addEventListener('seeking',updateFilm);
  movie.addEventListener('seeked',updateFilm);
  movie.addEventListener('ended',updateFilm);
  el('inspect-assembled').addEventListener('click',()=>{
    film.close(); document.dispatchEvent(new Event('takt:inspect'));
    const viewer=el('model');viewer.focus({preventScroll:true});
    viewer.scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'});
  });
  for(const button of chapters) button.addEventListener('click',()=>{seekFilm(Number(button.dataset.chapter));playFilm();});
  movie.addEventListener('error',()=>{el('film-error').classList.remove('sr');el('film-error').textContent='Відео не вдалося завантажити. Закрийте плеєр і відкрийте його повторно.';});
  film.addEventListener('close',()=>movie.pause());
  for(const btn of all('[data-method]'))btn.addEventListener('click',()=>method.showModal());
  for(const dialog of all('dialog')) {
    dialog.querySelector('.close').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();});
  }
  new ResizeObserver(draw).observe(graph);refresh();
})();
