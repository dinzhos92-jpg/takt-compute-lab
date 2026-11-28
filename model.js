const TaktModel = (() => {
  const durations=[680,900,1220,780,1020];
  const names={steady:'Рівний',burst:'Сплеск',waves:'Хвилі'};
  function arrivalsPerSecond(profile,rate,second){
    if(profile==='burst'&&second>=20&&second<35)return rate*3;
    if(profile==='waves')return rate*(second%20<5?3:1);
    return rate;
  }
  function simulate({profile,rate,nodes}){
    const available=Array(nodes).fill(0),jobs=[],changes=[];
    let occupied=0;
    for(let sec=0;sec<60;sec++){
      const n=arrivalsPerSecond(profile,rate,sec);
      for(let k=0;k<n;k++){
        const arrival=sec*1000+Math.floor((k+.5)*1000/n);
        const lane=available.indexOf(Math.min(...available));
        const start=Math.max(arrival,available[lane]);
        const end=start+durations[jobs.length%durations.length];
        available[lane]=end;
        jobs.push({arrival,start,end,lane});
        if(start>arrival){changes.push([arrival,1],[start,-1]);}
        occupied+=Math.max(0,Math.min(60000,end)-Math.min(60000,start));
      }
    }
    changes.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    let count=0,peak=0;for(const [,d] of changes){count+=d;peak=Math.max(peak,count);}
    const ordered=jobs.map(j=>j.end-j.arrival).sort((a,b)=>a-b);
    const series=Array.from({length:61},(_,second)=>{
      const time=second*1000;let queue=0,busy=0,done=0;
      for(const job of jobs){if(job.arrival>time)break;if(job.start>time)queue++;else if(job.end>time)busy++;else done++;}
      return {second,queue,busy,done};
    });
    return {jobs:jobs.length,p95:ordered[Math.ceil(.95*ordered.length)-1],peak,util:occupied/(60000*nodes)*100,series};
  }
  return {simulate,names};
})();
