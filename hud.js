/* Broadcast instruments. Track temperatures and session conditions are simulated. */
(function(global){
 const modes=['BALANCED','ATTACK','HARVEST'];
 const conditions=['☀  CLEAR  24°C','☀  CLEAR  29°C','☁  CLOUDY  18°C','☁  CLOUDY  16°C','☀  CLEAR  27°C','☀  CLEAR  22°C'];
 function create($){
   let race,track,project,path;
   const map=$('radar'),ctx=map.getContext('2d');
   const bars=['FL','FR','RL','RR'].map(label=>{
     const node=document.createElement('span');
     node.dataset.wheel=label;
     return node;
   });
   $('tyre-grid').replaceChildren(...bars);
   $('tower').addEventListener('click',()=>{
     const list=$('live-order');
     list.hidden=!list.hidden;
     $('tower').setAttribute('aria-expanded',String(!list.hidden));
   });
   $('ers-mode').addEventListener('click',()=>{
     race.strategy=(race.strategy+1)%modes.length;
     sync();
   });
   function sync(){
     $('ers-mode').textContent='ERS · '+modes[race.strategy];
     $('ers-mode').dataset.mode=race.strategy;
     $('line-mode').setAttribute('aria-pressed',String(race.assist));
     $('line-mode').textContent=race.assist?'ASSIST ON':'ASSIST OFF';
   }
   function bind(r,t){
     race=r;track=t;sync();
     $('weather').textContent=conditions[ApexCore.TRACKS.indexOf(t.spec)];
     const xs=t.ring.map(v=>v.x),zs=t.ring.map(v=>v.z);
     const x=Math.min(...xs),z=Math.min(...zs),w=Math.max(...zs)-z,h=Math.max(...xs)-x;
     const scale=Math.min(382/w,207/h);
     project=p=>[210+(p.z-z-w/2)*scale,120+(p.x-x-h/2)*scale];
     path=t.ring.filter((_,i)=>i%3===0).map(project);
   }
   function render(order){
     bars.forEach((bar,i)=>{
       const t=race.tyres[i];
       bar.textContent=Math.round(t.life)+'%  '+Math.round(t.heat)+'°';
       bar.style.setProperty('--life',t.life+'%');
       bar.style.setProperty('--state',t.heat>110?'#ff7253':t.heat<76?'#76cfff':'#58e1ac');
     });
     ctx.clearRect(0,0,420,240);ctx.lineJoin='round';ctx.beginPath();
     path.forEach((pt,i)=>i?ctx.lineTo(...pt):ctx.moveTo(...pt));ctx.closePath();
     for(const [color,width] of [['#07111ee6',18],['#e4e9f6',8]]){
       ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
     }
     const [x,y]=project(track.at(0));ctx.fillStyle='#ff4154';ctx.fillRect(x-4,y-14,8,28);
     function marker(c){
       const pt=project(c);
       ctx.beginPath();ctx.arc(...pt,c.main?12:7,0,Math.PI*2);
       ctx.fillStyle=c.main?'#ff3148':'#'+ApexCore.TEAMS[c.team][2];
       ctx.fill();ctx.strokeStyle=c.main?'white':'#ced7e2';ctx.lineWidth=c.main?4:2;ctx.stroke();
     }
     order.forEach(c=>{if(!c.main)marker(c)});
     marker(race.player);
   }
   return {bind,render,sync};
 }
 global.ApexHUD={create};
})(globalThis);
