/* Apex Circuit — game loop, controls, cameras, sound and race interface. */
(function(){
'use strict';
const {TEAMS,DRIVERS,TRACKS,buildTrack,Race,telemetry,clamp,mix,mod,shortest}=ApexCore;
const G=ApexRender, $=id=>document.getElementById(id);
const stage=$('stage'), dialog=$('dialog'), content=$('dialog-content');
const keys=new Set(), pointers=new Map();
const bindKeys={KeyW:'throttle',ArrowUp:'throttle',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'handbrake',KeyB:'boost',ShiftLeft:'boost',ShiftRight:'boost'};
const session=readPrefs();
const cameraNames=['CHASE CAM','COCKPIT','TRACKSIDE','CAR INSPECTION'];
let track, race, scenery, lamps, cameraIndex=0, active=false, modal='', muted=session.muted??false;
let camera=null, resetCam=true, renderer, wheelMeshes, carMeshes=new Map(), shadow, puff;
let cameraYaw=0,cameraSteer=0,cameraBoost=0;
let glass,steering;
const wheelGears=new Map();
const helmets=new Map();
const distant=new Map();
let horizon,insideCar,insideDriver;
let particles=[], smokeClock=0, finishAt=0, prepared=false, renderDetail='balanced';
let assist=session.assist??true;
let dirtyHUD=0,sound, last=0,accumulator=0, now=0;
function readPrefs(){
  try {return JSON.parse(localStorage.getItem('apex-circuit-v1'))||{};}
  catch {return {};}
}
function storePrefs(){
  try{localStorage.setItem('apex-circuit-v1',JSON.stringify({muted,detail:renderDetail,assist,driver:+$('team').value,circuit:+$('circuit').value,laps:+$('laps').value,difficulty:+$('difficulty').value}));}
  catch {/* The game remains usable when browser storage is unavailable. */}
}
function setOptions(select,list){
  list.forEach((label,i)=>select.add(new Option(label,String(i))));
}
setOptions($('team'),DRIVERS.map((d,i)=>d[0]+'  ·  '+TEAMS[Math.floor(i/2)][0]));
setOptions($('circuit'),TRACKS.map(t=>t.name));
for(const [id,value] of Object.entries({team:session.driver??(session.team||0)*2,circuit:session.circuit,laps:session.laps,difficulty:session.difficulty})){
  if([...$(id).options].some(option=>option.value===String(value))) $(id).value=String(value);
}
if(['low','balanced','high'].includes(session.detail))renderDetail=session.detail;
$('rpm-bars').replaceChildren(...Array.from({length:15},()=>document.createElement('i')));
function formatTime(t){
  if(!Number.isFinite(t))return '—';
  const ms=Math.floor(t*1000), mins=Math.floor(ms/60000),se=Math.floor(ms/1000)%60;
  return `${String(mins).padStart(2,'0')}:${String(se).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;
}
function setMode(mode){
  stage.dataset.mode=mode;
  $('header-status').textContent=mode==='menu'?'RACE CONTROL':mode==='results'?'CLASSIFICATION':'GRAND PRIX IN PROGRESS';
  $('footer-status').textContent=mode==='menu'?'SYSTEMS READY':mode==='results'?'RACE COMPLETE':'SESSION LIVE';
}
function drawMap(){
  const c=$('circuit-map'), ctx=c.getContext('2d'), nodes=track.ring;
  const xs=nodes.map(v=>v.x),zs=nodes.map(v=>v.z),left=Math.min(...xs),top=Math.min(...zs);
  const w=Math.max(...xs)-left,h=Math.max(...zs)-top,scale=Math.min((c.width-52)/h,(c.height-26)/w);
  const point=(p)=>[(c.width-h*scale)/2+(p.z-top)*scale,(c.height-w*scale)/2+(p.x-left)*scale];
  ctx.clearRect(0,0,c.width,c.height);
  ctx.strokeStyle='#293442';ctx.lineWidth=1;
  for(let i=6;i<c.width;i+=24){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,c.height);ctx.stroke();}
  for(let i=6;i<c.height;i+=24){ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(c.width,i);ctx.stroke();}
  ctx.beginPath();nodes.forEach((p,i)=>i?ctx.lineTo(...point(p)):ctx.moveTo(...point(p)));
  ctx.closePath();ctx.lineWidth=10;ctx.lineJoin='round';ctx.strokeStyle='#485567';ctx.stroke();
  ctx.lineWidth=4.5;ctx.strokeStyle='#dce4ec';ctx.stroke();
  const [x,y]=point(track.at(0));
  ctx.beginPath();ctx.fillStyle='#ff4755';ctx.arc(x,y,7,0,2*Math.PI);ctx.fill();
  ctx.lineWidth=2;ctx.strokeStyle='#ffd4d7';ctx.stroke();
}
function loadTrack(){
  const index=+$('circuit').value;
  track=buildTrack(index);
  $('sky').className='sky '+['','sierra','northbank'][index%3];
  $('circuit-id').textContent=String(index+1).padStart(2,'0');
  $('circuit-region').textContent=track.spec.region;
  $('circuit-name').textContent=track.spec.name;
  $('circuit-type').textContent=track.spec.type;
  $('circuit-length').textContent=(track.length/1000).toFixed(2)+' KM';
  drawMap();
  if(scenery)renderer.dispose(scenery);
  scenery=renderer.upload(G.environment(track,index,renderDetail));
}
function driverCard(id){
  const teamIndex=Math.floor(id/2);
  const team=TEAMS[teamIndex], driver=DRIVERS[id];
  const photo=driver[5]===undefined
    ? '<span class="driver-portrait monogram" style="--helmet:#'+driver[3]+'">'+driver[1]+'</span>'
    : '<span class="driver-portrait" data-portrait="'+driver[5]+'"></span>';
  return photo+'<span class="driver-info"><b>'+driver[0]+'</b><small>'+team[0]+' · #'+driver[2]+'</small></span><span class="badge">'+ApexBrand.svg(team[5])+'</span>';
}
function selectTeam(){
  $('lineup').innerHTML=[0,1,2,3].map(i=>'<button data-team="'+i+'" aria-pressed="'+(i*2===+$('team').value)+'" style="--paint:#'+TEAMS[i][2]+'">'+driverCard(i*2)+'</button>').join('');
}
function podium(order){
  const steps=[1,0,2].map(rank=>{
    const c=order[rank];
    return '<div class="step place'+rank+'">'+driverCard(c.driver)+'<strong>'+(rank+1)+'</strong></div>';
  });
  const spray=Array.from({length:36},(_,i)=>'<i style="--dx:'+((i%2?1:-1)*(35+i*3))+'px;--dy:'+(-42-i%9*9)+'px;--delay:'+(-i*.071)+'s"></i>').join('');
  return '<div class="ceremony"><div class="bottle"><span></span>'+spray+'</div>'+steps.join('')+'</div>';
}
let autoGas=false;
function setAutoGas(value){
  autoGas=value;
  $('auto-gas').setAttribute('aria-pressed',String(value));
}
const broadcast=ApexHUD.create($);
function newRace(){
  setAutoGas(false);
  race=new Race(track,{driver:+$('team').value,difficulty:+$('difficulty').value,assist});
  broadcast.bind(race,track);
  for(const c of race.cars){
    if(carMeshes.has(c.driver))continue;
    distant.set(c.driver,renderer.upload(G.distantCar(TEAMS[c.team],DRIVERS[c.driver])));
    helmets.set(c.driver,renderer.upload(G.helmetModel(DRIVERS[c.driver])));
    carMeshes.set(c.driver,renderer.upload(G.carModel(TEAMS[c.team],DRIVERS[c.driver])));
  }
  if(insideDriver!==race.player.driver){
    if(insideCar)renderer.dispose(insideCar);
    insideDriver=race.player.driver;
    insideCar=renderer.upload(G.carModel(TEAMS[race.player.team],DRIVERS[insideDriver],true));
  }
  resetCam=true;dirtyHUD=0;particles=[];finishAt=0;$('finish-banner').hidden=true;
  $('lap-total').textContent=' / '+String(race.laps).padStart(2,'0');
  updateHUD();
}
$('line-mode').addEventListener('click',()=>{assist=!assist;race.assist=assist;broadcast.sync();storePrefs();});
// LAN session. The host resolves contacts and timing for the entire grid.
let online=null;
function send(packet){
  return fetch('/race',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(packet),keepalive:packet.op==='leave',signal:AbortSignal.timeout(9000)}).then(r=>r.json());
}
function disconnect(){
  const link=online;online=null;
  if(link?.id)send({op:'leave',id:link.id}).catch(()=>{});
  $('restart').hidden=false;
}
function lobby(message){
  modal='lobby';clearInput();
  content.innerHTML='<h2>Friends race</h2>'+message+'<div class="dialog-buttons"><button data-action="home">BACK TO PADDOCK</button></div>';
  if(!dialog.open)dialog.showModal();
}
$('friends').addEventListener('click',()=>{
  if(!prepared)return;
  if(!document.body.dataset.lan){
    lobby('<p>For 2–3 drivers on one Wi-Fi network, run the multiplayer host on one computer. Open the address it displays on each device.</p><p>Extract the source package, install Node.js and run <b>node multiplayer.cjs</b> in the extracted folder.</p><p><a href="https://github.com/rameshputta1/apex-circuit/archive/refs/heads/main.zip">Download the host package</a></p>');
    return;
  }
  enableAudio();lobby('<p>Joining the grid…</p>');
  online={op:'join',id:null,joined:false};
  exchange(online);
});
async function exchange(link){
  if(link!==online)return;
  const op=link.op;link.op='sync';
  const packet={op,id:link.id,course:+$('circuit').value,level:+$('difficulty').value,driver:+$('team').value,keys:modal?{}:input(),assist,strategy:race.strategy,reset:link.reset};
  link.reset=false;
  try{
    const reply=await send(packet);
    if(online!==link){if(reply.id&&!link.id)send({op:'leave',id:reply.id}).catch(()=>{});return;}
    if(reply.error)throw Error(reply.error);
    link.id=reply.id;
    if(!reply.cars){
      const label=reply.drivers.join('-')+reply.host;
      if(link.label!==label){
        link.label=label;
        const names=reply.drivers.map((id,i)=>'<p>P'+(i+1)+' &nbsp; '+DRIVERS[id][0]+(id===reply.driver?' · YOU':'')+'</p>').join('');
        const join=reply.host?'<p>Share this address on your Wi-Fi</p><b>'+reply.links.join('<br>')+'</b>':'<p>Waiting for the host to start.</p>';
        const go=reply.host&&reply.drivers.length>1?'<button id="launch-grid" class="primary">START TOGETHER</button>':'';
        lobby('<p>'+TRACKS[reply.course].name+' · '+reply.drivers.length+' / 3 drivers</p>'+names+join+go);
        if(go)$('launch-grid').onclick=()=>{link.op='go'};
      }
    }else{
      if(!link.joined){
        $('team').value=String(reply.driver);selectTeam();
        if(+$('circuit').value!==reply.course){$('circuit').value=String(reply.course);loadTrack()}
        start(true);link.joined=true;$('restart').hidden=true;
        race.player=race.cars[reply.index];
        race.cars.forEach((c,i)=>{Object.assign(c,reply.cars[i]);c.main=c===race.player});
        race.interval=c=>c.gapTime;resetCam=true;
      }
      link.state=reply;
      race.time=reply.time;race.count=reply.count;race.tyres=reply.tyres;race.bestLap=reply.best??Infinity;
      race.finishTime=reply.cars[reply.index].finish;
      race.phase=reply.done?'finished':reply.count>0?'countdown':'race';
      if(race.finishTime!==null&&!reply.done)$('finish-banner').hidden=false;
    }
    if(!reply.done)setTimeout(()=>exchange(link),link.joined?22:300);
  }catch(err){
    if(link!==online)return;
    disconnect();paddock();lobby('<p id="net-error"></p>');$('net-error').textContent=err.message;
  }
}
function networkFrame(dt){
  const snapshot=online.state;
  if(!snapshot)return;
  const blend=1-Math.exp(-dt*31);
  for(const car of race.cars){
    const next=snapshot.cars[car.index];
    const x=mix(car.x,next.x,blend),z=mix(car.z,next.z,blend);
    const yaw=car.yaw+shortest(next.yaw,car.yaw)*blend;
    Object.assign(car,next,{x,z,yaw});
  }
}
window.addEventListener('pagehide',disconnect);

function paddock(){
  disconnect();
  closeDialog();active=false;cameraIndex=0;$('cam-name').textContent=cameraNames[0];
  setMode('menu');newRace();
}
function start(shared=false){
  if(online&&shared!==true){if(modal==="results")paddock();return;}
  if(!prepared)return;
  closeDialog();if(!active&&cameraIndex===0){cameraIndex=1;$('cam-name').textContent=cameraNames[1];}active=true;if(cameraIndex===3){cameraIndex=0;$('cam-name').textContent=cameraNames[0];}setMode('race');newRace();race.start();enableAudio();clearInput();
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
}
function cycleCamera(){
  cameraIndex=(cameraIndex+1)%(active?3:cameraNames.length);resetCam=true;
  $('cam-name').textContent=cameraNames[cameraIndex];
}
function clearInput(){keys.clear();pointers.clear();document.querySelectorAll('.touch-controls .active, #boost.active').forEach(n=>n.classList.remove('active'));}
function input(){
  const held=new Set([...keys].map(k=>bindKeys[k]).concat([...pointers.values()]));
  if(autoGas||[...pointers.values()].includes('boost'))held.add('throttle');
  if(held.has('brake')||held.has('handbrake'))held.delete('throttle');
  return {throttle:+held.has('throttle'),brake:+held.has('brake'),turn:+held.has('right')-(+held.has('left')),handbrake:held.has('handbrake'),boost:held.has('boost')};
}
function closeDialog(){
  if(dialog.open)dialog.close();
  modal='';accumulator=0;clearInput();
}
function showDialog(kind){
  modal=kind;clearInput();
  if(kind==='help'){
    content.innerHTML=`<h2>Controls</h2>
      <p class="mobile-guide">Hold GAS and slide between steering arrows. Tap AUTO to keep accelerating. BRAKE overrides AUTO and reverses when held at rest. Hold BOOST for extra power. Tap DRIFT while steering to slide.</p><ul class="guide">
        <li><span>Accelerate</span><span><kbd>W</kbd> <kbd>↑</kbd></span></li>
        <li><span>Brake / hold to reverse</span><span><kbd>S</kbd> <kbd>↓</kbd></span></li>
        <li><span>Steer</span><span><kbd>A</kbd> <kbd>D</kbd> <kbd>←</kbd> <kbd>→</kbd></span></li>
        <li><span>Hold boost with throttle</span><span><kbd>B</kbd> or <kbd>SHIFT</kbd></span></li>
        <li><span>Handbrake</span><kbd>SPACE</kbd></li>
        <li><span>Change camera</span><kbd>C</kbd></li>
        <li><span>Pause / restart</span><span><kbd>ESC</kbd> <kbd>R</kbd></span></li>
        <li><span>Recover to centre of track</span><kbd>BACKSPACE</kbd></li>
      </ul>
      <p>Follow a rival for a slipstream. Amber arrows mean a car is alongside. Hold Boost to pass, then lift off or brake to recharge.</p>
      <div class="settings-line"><label for="detail">GRAPHICS QUALITY</label><div class="select-wrap"><select id="detail"><option value="low">Low</option><option value="balanced">Balanced</option><option value="high">High</option></select><span class="chevron"></span></div></div>
      <div class="settings-line"><label for="assist">STEERING ASSIST</label><input id="assist" class="assist-toggle" type="checkbox"></div>
      <div class="dialog-buttons"><button class="highlight" data-action="close">DONE</button></div>`;
    $('detail').value=renderDetail;
    $('assist').checked=assist;
    $('assist').addEventListener('change',()=>{assist=$('assist').checked;if(race)race.assist=assist;broadcast.sync();storePrefs();});
    $('detail').addEventListener('change',()=>{renderDetail=$('detail').value;storePrefs();if(prepared)loadTrack();});
  }else if(kind==='pause'){
    content.innerHTML=`<h2>Race paused</h2><p>${track.spec.name} · Lap ${race.player.lap} of ${race.laps}</p>
      <div class="dialog-buttons"><button class="highlight" data-action="close">RESUME RACE</button><button data-action="restart">RESTART</button><button data-action="home">RETURN TO PADDOCK</button></div>`;
  }else if(kind==='results'){
    setMode('results');
    const order=race.order;
    const results=order.map((c,i)=>`<li class="${c.main?'you':''}"><b>${i+1}</b><span>${DRIVERS[c.driver][0]}${c.main?' · You':''}</span><span>${c.finish===null?'On track':formatTime(c.finish)}</span></li>`).join('');
    content.innerHTML=`<h2>Winner · ${DRIVERS[order[0].driver][0].split(" ").at(-1)}</h2>${podium(order)}<p>${track.spec.name} · ${race.laps} ${race.laps===1?'lap':'laps'}</p>
      <div class="result-meta"><div><small>POSITION</small><strong>${order.indexOf(race.player)+1} / ${order.length}</strong></div><div><small>TOTAL TIME</small><strong>${formatTime(race.finishTime)}</strong></div><div><small>BEST LAP</small><strong>${formatTime(race.bestLap)}</strong></div></div>
      <ol class="results" aria-label="Race standings">${results}</ol>
      <div class="dialog-buttons"><button class="highlight" data-action="restart">RACE AGAIN</button><button data-action="home">RETURN TO PADDOCK</button></div>`;
  }
  if(online&&kind==='pause')content.innerHTML='<h2>Friends race</h2><p>The race continues while this menu is open.</p><div class="dialog-buttons"><button data-action="close">RESUME</button><button data-action="home">LEAVE RACE</button></div>';
  if(online&&kind==='results')content.innerHTML=content.innerHTML.replace('<button class="highlight" data-action="restart">RACE AGAIN</button>','');
  if(!dialog.open)dialog.showModal();
}
function updateHUD(){
  const order=race.order,p=race.player,rank=order.indexOf(p)+1;
  const t=telemetry(p.speed);
  $('position').textContent=String(rank).padStart(2,'0');
  $('lap').textContent=String(p.lap).padStart(2,'0');
  $('speed').textContent=String(Math.round(t.kmh)).padStart(3,'0');
  $('runoff').hidden=!(active&&race.phase==='race'&&Math.abs(p.lateral)>track.spec.width/2+.35);
  $('gear').textContent=t.gear;
  const charge=Math.round(p.energy*100)+'%';
  $('charge-bar').style.width=charge;
  $('charge-text').textContent=charge;
  $('boost').dataset.state=p.deploying?'power':p.charging?'regen':p.energy<=0?'empty':'ready';
  $('boost-label').textContent=p.charging?'REGEN':p.energy<=0&&!p.deploying?'EMPTY':'BOOST';
  $('boost').setAttribute('aria-pressed',String(p.deploying));
  const brakingZone=assist&&p.speed>26&&p.speed>track.plan(p.s+Math.min(34,p.speed*.46)).limit+1.5;
  $('grip').textContent=p.drift>.18?'DRIFT':p.pressure>.08&&p.speed>0?'BRAKE '+Math.round(p.pressure*100)+'%':brakingZone?'BRAKE FOR TURN':p.tow>.32?'SLIPSTREAM':'';
  $('grip').classList.toggle('advice',brakingZone&&p.pressure<=.08);
  $('grip').style.setProperty('--pressure',(p.pressure||0)*100+'%');
  $('timer').textContent=formatTime(race.finishTime??race.time);
  const rpm=Math.round((3500+t.rpm*11500)/100)*100;
  $('rpm-number').textContent=String(rpm);
  [...$('rpm-bars').children].forEach((b,i)=>b.classList.toggle('active',i/15<t.rpm));
  const wave=race.phase==='countdown'||(race.phase==='race'&&race.time<1.2);
  $('sequence').hidden=!wave;
  if(wave){
    const green=race.phase==='race', lit=Math.min(5,Math.floor(Math.max(0,5.6-race.count))+1);
    const row=$('sequence').firstElementChild;
    row.classList.toggle('go',green);
    [...row.children].forEach((n,i)=>n.classList.toggle('lit',!green&&i<lit));
    $('sequence-label').textContent=green?'GO!':'LIGHTS OUT IN '+Math.ceil(race.count);
  }
  broadcast.render(order);
  const lead=order[0];
  const first=clamp(rank-3,0,order.length-5);
  const visible=order.slice(first,first+5);
  const alongside=order.filter(c=>c!==p&&c.finish===null&&Math.abs(race.gap(c.s-p.s))<4.9&&Math.abs(c.lateral-p.lateral)<5.8);
  $('near-left').hidden=!alongside.some(c=>c.lateral<p.lateral);
  $('near-right').hidden=!alongside.some(c=>c.lateral>p.lateral);
  $('live-order').innerHTML=visible.map(c=>{
    const delta=race.interval(c);
    const gap=c===lead?'LEADER':c.finish!==null&&lead.finish!==null?'+'+(c.finish-lead.finish).toFixed(1):delta===null?'—':'+'+delta.toFixed(2);
    return `<li class="${c.main?'you':''}"><b>${order.indexOf(c)+1}</b><i style="--team-color:#${TEAMS[c.team][2]}"></i><span>${DRIVERS[c.driver][1]}${c.human?' · P'+c.human:''}</span><small>${gap}</small></li>`;
  }).join('');
}
// A stereo stadium bed: clustered calls with rising pitches, applause and distant whistles.
// Build once per audio context, then follow the race clock with a single gain control.
function stadiumAudio(ctx){
  const rate=22050, frames=rate*5;
  const buffer=ctx.createBuffer(2,frames,rate);
  const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
  const random=Math.random;
  for(let k=0;k<155;k++){
    const offset=Math.floor(random()*frames), duration=.6+random()*1.75;
    const pan=random(),pitch=170+random()*310;
    const hz=pitch*2*Math.PI/rate, amplitude=.011+random()*.018;
    const phase0=random()*6.28;
    let phase=phase0;
    for(let i=0;i<duration*rate;i++){
      const t=i/(duration*rate);
      phase+=hz*(1+.31*Math.sin(t*Math.PI)+.017*Math.sin(phase0+i*.0015));
      const voice=Math.sin(phase)+.52*Math.sin(phase*2)+.19*Math.sin(phase*3);
      const sample=voice*amplitude*Math.sin(t*Math.PI);
      const index=(offset+i)%frames;
      left[index]+=sample*(1-pan);
      right[index]+=sample*pan;
    }
  }
  for(const channel of [left,right]){
    let previous=0;
    for(let i=0;i<frames;i++){
      const noise=random()-.5;
      previous=previous*.78+noise*.22;
      channel[i]+=previous*.69;
    }
    for(let j=0;j<560;j++){
      const first=Math.floor(random()*frames);
      const amp=.055+.13*random();
      for(let i=0;i<1180;i++){
        const tail=Math.exp(-i/254);
        channel[(first+i)%frames]+=(random()-.5)*amp*tail;
      }
    }
    for(let j=0;j<4;j++){
      const first=Math.floor(random()*frames);
      const freq=1580+random()*702;
      let phase=0;
      for(let i=0;i<12800;i++){
        phase+=2*Math.PI/rate*(freq+123*Math.sin(i*.00044)+34*Math.sin(i*.008));
        channel[(first+i)%frames]+=.023*Math.sin(phase)*Math.sin(Math.PI*i/12800);
      }
    }
  }
  const cheer=ctx.createBufferSource(),volume=ctx.createGain();
  cheer.buffer=buffer;
  cheer.loop=true;
  volume.gain.value=0;
  cheer.connect(volume).connect(ctx.destination);
  cheer.start();
  return volume;
}
function crowdLevel(){
  if(race.phase==='countdown')return .22+.20*(1-race.count/5.6);
  if(race.phase!=='race')return 0;
  const launch=.82*Math.exp(-Math.max(race.time-.9,0)/1.65);
  const distance=mod(race.player.s+race.track.length/2,race.track.length)-race.track.length/2;
  return launch+.105*clamp((210-Math.abs(distance-50))/84,0,1);
}

function enableAudio(){
  if(muted)return;
  try{
    if(!sound){
      const ctx=new AudioContext(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=690;filter.Q.value=.6;
      gain.gain.value=.0001;
      const osc=ctx.createOscillator(), harmonic=ctx.createOscillator(),control=ctx.createGain();
      osc.type='sawtooth';harmonic.type='triangle';control.gain.value=.45;
      osc.connect(filter);harmonic.connect(control).connect(filter);filter.connect(gain).connect(ctx.destination);
      osc.start();harmonic.start();
      sound={ctx,gain,filter,osc,harmonic};
      sound.stands=stadiumAudio(ctx);
    }
    if(sound.ctx.state==='suspended')sound.ctx.resume().catch(()=>{});
  }catch{/* Audio is optional on browsers that block Web Audio. */}
}
function audioFrame(){
  if(!sound)return;
  const {ctx,gain,filter,osc,harmonic}=sound,p=race.player;
  const rpm=telemetry(p.speed).rpm, running=active&&!modal&&!muted;
  const hz=43+rpm*94+(p.deploying?11:0);
  sound.stands?.gain.setTargetAtTime(running?crowdLevel():0,ctx.currentTime,running?.13:.024);
  gain.gain.setTargetAtTime(running?(.021+Math.abs(p.speed)*.00027):.0001,ctx.currentTime,.095);
  osc.frequency.setTargetAtTime(hz,ctx.currentTime,.055);
  harmonic.frequency.setTargetAtTime(hz*2.006,ctx.currentTime,.062);
  filter.frequency.setTargetAtTime(500+rpm*1250,ctx.currentTime,.09);
}
function audioState(){
  $('audio').setAttribute('aria-pressed',muted?'true':'false');
  $('audio').setAttribute('aria-label',muted?'Unmute audio':'Mute audio');
}
function updateCamera(dt) {
  const p=race.player, mobile=stage.clientWidth<=650, menu=!active;
  const ground=track.heightAt(p.x,p.z);
  const aspect=stage.clientWidth/stage.clientHeight;
  const tx=-Math.sin(p.yaw),tz=-Math.cos(p.yaw);
  const body=(forward,side,y)=>[p.x+tx*forward-tz*side,ground+y,p.z+tz*forward+tx*side];
  let eye,target,fov,shift=0;
  const speed=clamp(p.speed/85,0,1);
  const chase=active&&cameraIndex===0;
  const follow=(value,next,rate)=>resetCam?next:mix(value,next,1-Math.exp(-dt*rate));
  cameraSteer=follow(cameraSteer,p.steer*speed,5);
  cameraBoost=follow(cameraBoost,p.deploying?1:0,4);
  if(cameraIndex===1){
    // Look through the apex while keeping the steering wheel below the horizon.
    const pitch=roadPitch(p);
    const preview=track.at(p.s+21,p.lateral);
    const bend=clamp((preview.x-p.x)*-tz+(preview.z-p.z)*tx,-4,4);
    const kerb=Math.abs(Math.abs(p.lateral)-track.spec.width/2)<.95;
    const vibration=(kerb?.012:.0016)*Math.sin(p.spin*1.9)*speed;
    eye=body(-.14+.033*(p.pressure||0),clamp(p.slide*.006,-.034,.034),1.235+vibration-.012*(p.pressure||0));
    target=body(17,.42*bend+cameraSteer*.77,17*Math.tan(pitch)-1.1);
    fov=1.09+.068*speed+(aspect<1?.15:0);
  }else if(cameraIndex===2){
    const spacing=menu?85:102, segment=Math.floor(p.s/spacing);
    const anchor=track.at(segment*spacing+42,(mod(segment,2)===0?1:-1)*(track.spec.width/2+7));
    eye=[anchor.x,track.heightAt(anchor.x,anchor.z)+5.1,anchor.z];
    target=body(.4,0,.62);
    fov=clamp(17/Math.max(1,Math.hypot(eye[0]-p.x,eye[2]-p.z)),.31,.87);
  }else if(cameraIndex===3){
    const az=now*.00034;
    const orbit=Math.max(5.3,(mobile?4.7:12)/aspect);
    eye=body(Math.sin(az)*orbit,Math.cos(az)*orbit,orbit*.31+.35*Math.sin(az*2));
    target=body(0,0,mobile?-1.12:.52);
    fov=mobile?1.12:.79;
    shift=mobile?0:-clamp(363/stage.clientWidth,.22,.42);
  }else if(menu){
    const az=.77+.12*Math.sin(now*.00036);
    const distance=mobile?Math.max(7.4,4.38/aspect):clamp(11.4/aspect,5.87,9.8);
    eye=body(distance*Math.cos(az),distance*Math.sin(az),mobile?2.85:distance*.345);
    target=body(.31,0,mobile?-2.12:.83);
    fov=mobile?1.21:.78;
    shift=mobile?0:-clamp(363/stage.clientWidth,.22,.42);
  }else{
    // Damp yaw in car space. Smoothing world coordinates makes the car shrink on straights.
    const delay=resetCam?0:shortest(cameraYaw,p.yaw)*Math.exp(-dt*10);
    cameraYaw=p.yaw+delay;
    const lag=6.66+speed*.44;
    eye=[p.x+Math.sin(cameraYaw)*lag,ground+2.87,p.z+Math.cos(cameraYaw)*lag];
    eye[1]=Math.max(eye[1],track.heightAt(eye[0],eye[2])+2.13);
    const ahead=track.at(p.s+21,p.lateral);
    const curveBias=clamp((ahead.x-p.x)*-tz+(ahead.z-p.z)*tx,-3,3);
    target=body(10,.5*curveBias+cameraSteer*.63,-.02);
    target[1]+=track.heightAt(target[0],target[2])-ground;
    fov=.82+.095*speed+(mobile?.15:0);
  }
  if(!chase)cameraYaw=p.yaw;
  if(chase&&race.phase==='countdown'){
    // Start behind the wing, then rise to driving height before lights out.
    const t=clamp((race.count-1.2)/4.4,0,1);
    const lift=t*t*(3-2*t);
    const close=body(-5.20,1.47,1.55);
    const focus=body(.85,0,.64);
    eye=eye.map((v,i)=>mix(v,close[i],lift));
    target=target.map((v,i)=>mix(v,focus[i],lift));
  }
  camera={eye,target,fov:fov+cameraBoost*.058,shift,cheer:crowdLevel(),clock:now*.001};
  resetCam=false;
}
function roadPitch(c){
  const tx=-Math.sin(c.yaw),tz=-Math.cos(c.yaw);
  return Math.atan2(track.heightAt(c.x+tx*1.5,c.z+tz*1.5)-track.heightAt(c.x-tx*1.5,c.z-tz*1.5),3);
}
function rollMatrix(angle){
  const c=Math.cos(angle),s=Math.sin(angle);
  return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]);
}
function updateSmoke(dt, controls) {
  smokeClock-=dt;
  const c=race.player, trackEdge=track.spec.width/2;
  const dust=Math.abs(c.lateral)>trackEdge+.7;
  if(smokeClock<=0&&Math.abs(c.speed)>7&&(controls.handbrake||dust||(controls.brake&&Math.abs(c.steer)>.47))){
    const tx=-Math.sin(c.yaw),tz=-Math.cos(c.yaw);
    for(const side of [-1,1])particles.push({x:c.x-tx*1.4-tz*side*.86,z:c.z-tz*1.4+tx*side*.86,
      dx:-tx*1.1-side*.2,dz:-tz*1.1,age:0,life:.65+Math.random()*.37});
    smokeClock=.054;
  }
  particles=particles.filter(p=>{p.age+=dt;p.x+=p.dx*dt;p.z+=p.dz*dt;return p.age<p.life;});
}
function renderScene(){
  const nearby=race.cars.filter(c=>{
    if(c.main)return true;
    if(!active)return false;
    const dx=c.x-camera.eye[0],dz=c.z-camera.eye[2];
    if(dx*dx+dz*dz>290*290)return false;
    return dx*(camera.target[0]-camera.eye[0])+dz*(camera.target[2]-camera.eye[2])>-35;
  });
  const poses=nearby.map(c=>{
    const height=track.heightAt(c.x,c.z);
    return [c,height,G.transform(c.x,height+.018,c.z,c.yaw,roadPitch(c))];
  });
  if(renderer.beginShadow?.(camera,renderDetail)){
    renderer.draw(scenery);
    for(const [c,,pose] of poses)drawCar(c,pose,true);
  }
  renderer.begin(camera,track.spec.sky,renderDetail);
  if(renderer.horizon)renderer.draw(horizon,G.transform(...camera.eye));
  renderer.draw(scenery);
  if(race.phase==='countdown'||(race.phase==='race'&&race.time<.7)){
    const glow=race.phase==='race'?lamps.go:lamps.on;
    const count=race.phase==='race'?5:Math.min(5,Math.floor(5.6-race.count)+1);
    const p=track.at(23);
    for(let i=0;i<count;i++) renderer.draw(glow,G.transform(p.x+(i-2)*.73,0,p.z+23));
  }
  renderer.blend(true);
  for(const [c,y] of poses){
    renderer.draw(shadow,G.transform(c.x-.17,y+.038,c.z-.22,c.yaw,0,1.21,1,2.63),.23);
    renderer.draw(shadow,G.transform(c.x,y+.046,c.z,c.yaw,0,1.05,1,2.36),.41);
  }
  renderer.blend(false);
  for(const [c,,pose] of poses)drawCar(c,pose,false);
  renderer.blend(true);
  for(const [c,,pose] of poses){
    if(!c.main&&Math.hypot(c.x-camera.eye[0],c.z-camera.eye[2])>42)continue;
    renderer.draw(glass,pose,c.main&&cameraIndex===1?.10:.34);
  }
  renderer.blend(false);
  if(particles.length){
    renderer.blend(true);
    for(const p of particles){
      const t=p.age/p.life,r=.25+t*.88;
      renderer.draw(puff,G.transform(p.x,track.heightAt(p.x,p.z)+.22+t*.55,p.z,t*2.3,0,r,r,r),.23*(1-t));
    }
    renderer.blend(false);
  }
}
function drawCar(c,pose,depth){
  const distance=Math.hypot(c.x-camera.eye[0],c.z-camera.eye[2]);
  if(!c.main&&(depth||distance>(renderDetail==='low'?24:42))){
    if(!depth||distance<83)renderer.draw(distant.get(c.driver),pose);
    return;
  }
  const roll=-c.steer*clamp(c.speed/60,0,1)*.022;
  const chassis=G.mul(pose,G.mul(G.transform(0,0,0,0,-(c.pressure||0)*.009),rollMatrix(roll)));
  const inside=c.main&&cameraIndex===1&&!depth;
  renderer.draw(inside?insideCar:carMeshes.get(c.driver),chassis);
  if(!c.main||cameraIndex!==1||depth)renderer.draw(helmets.get(c.driver),chassis);
  const lock=1.18/(1+Math.abs(c.speed)/47);
  const column=G.mul(G.transform(0,.801,-.402,0,-.24),rollMatrix(-c.steer*lock));
  const steeringPose=G.mul(chassis,column);
  renderer.draw(steering,steeringPose);
  if(!depth&&c.main&&cameraIndex===1){
    renderer.draw(wheelGears.get(telemetry(c.speed).gear),steeringPose);
  }
  for(const side of [-1,1])for(const axle of [-1,1]){
    const z=axle===-1?-1.52:1.35;
    const wheel=G.transform(side*.819,axle===-1?.357:.369,z,axle===-1?-c.steer*.29/(1+Math.abs(c.speed)/45):0,-c.spin);
    renderer.draw(wheelMeshes[axle===-1?0:1],G.mul(pose,wheel));
  }
  if(c.braking&&!depth)renderer.draw(lamps.brake,pose);
}
function frame(ts){
  now=ts;
  const dt=Math.min((ts-(last||ts))/1000,.12);last=ts;
  if(online&&active&&modal&&race.phase==="finished"&&modal!=="results")closeDialog();
  if(active&&!modal){
    if(online)networkFrame(dt);else accumulator+=dt;
    const controls=input();
    while(accumulator>=1/120){race.step(1/120,controls);accumulator-=1/120;}
    updateSmoke(dt,controls);
    if(race.phase==='finished'){
      if(!finishAt){finishAt=now;$('finish-banner').hidden=false;}
      if(now-finishAt>2400){
        for(let tick=0;tick<36000&&race.cars.some(c=>c.finish===null);tick++)race.step(1/60);
        $('finish-banner').hidden=true;showDialog('results');}
    }
  }
  if(active&&now-dirtyHUD>60){updateHUD();dirtyHUD=now;}
  updateCamera(dt);renderScene();audioFrame();
  requestAnimationFrame(frame);
}
$('start').addEventListener('click',start);
$('home').addEventListener('click',()=>{if(prepared)paddock();});
$('pause').addEventListener('click',()=>showDialog('pause'));
$('restart').addEventListener('click',start);
$('open-help').addEventListener('click',()=>showDialog('help'));
$('camera').addEventListener('click',cycleCamera);
$('lineup').addEventListener('click',event=>{
  const choice=event.target.closest('[data-team]');
  if(!choice)return;
  $('team').value=String(Number(choice.dataset.team)*2);
  selectTeam();storePrefs();if(prepared)newRace();
});
$('team').addEventListener('change',()=>{selectTeam();storePrefs();if(prepared)newRace();});
$('circuit').addEventListener('change',()=>{storePrefs();if(prepared){loadTrack();newRace();}});
for(const id of ['difficulty'])$(id).addEventListener('change',()=>{storePrefs();if(prepared)newRace();});
$('audio').addEventListener('click',()=>{muted=!muted;audioState();storePrefs();enableAudio();});
if(!document.fullscreenEnabled)$('fullscreen').hidden=true;
$('fullscreen').addEventListener('click',async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{/* Fullscreen can be disabled by the browser or embedding page. */}
});
dialog.addEventListener('cancel',event=>{event.preventDefault();if(modal==='results'||modal==='lobby')paddock();else closeDialog();});
dialog.addEventListener('click',event=>{
  const action=event.target.closest('[data-action]')?.dataset.action;
  if(action==='close')closeDialog();
  if(action==='restart')start();
  if(action==='home')paddock();
});
window.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey)return;
  if(modal)return;
  if(!active&&(event.target.matches('select,button')&&event.code!=='KeyC'))return;
  if(event.code in bindKeys && active){event.preventDefault();keys.add(event.code);return;}
  if(event.repeat||!prepared)return;
  if(event.code==='KeyC'){event.preventDefault();cycleCamera();}
  if(active&&event.code==='Escape'&&race.phase!=='finished'){event.preventDefault();showDialog('pause');}
  if(active&&event.code==='KeyR'){event.preventDefault();start();}
  if(active&&event.code==='Backspace'&&race.phase==='race'){event.preventDefault();if(online)online.reset=true;else race.resetPlayer();resetCam=true;}
});
window.addEventListener('keyup',event=>keys.delete(event.code));
window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clearInput();if(active&&!modal&&race.phase!=='finished')showDialog('pause');}
});
$('auto-gas').addEventListener('click',()=>{if(active&&!modal)setAutoGas(!autoGas);});
const touchButtons=[...$('touch').querySelectorAll('button[data-input]'),$('boost')];
function syncTouches(){
  const pressed=new Set(pointers.values());
  for(const b of touchButtons)b.classList.toggle('active',pressed.has(b.dataset.input));
}
for(const button of touchButtons){
  button.addEventListener('pointerdown',event=>{
    if(!active||modal)return;
    event.preventDefault();button.setPointerCapture(event.pointerId);pointers.set(event.pointerId,button.dataset.input);syncTouches();
  });
  const steering=['left','right'].includes(button.dataset.input);
  const pedal=['brake','throttle'].includes(button.dataset.input);
  if(steering||pedal)button.addEventListener('pointermove',event=>{
    if(!pointers.has(event.pointerId))return;
    const box=button.parentElement.getBoundingClientRect();
    const left=event.clientX<box.left+box.width/2;
    const next=steering?(left?'left':'right'):(left?'brake':'throttle');
    if(next!==pointers.get(event.pointerId)){pointers.set(event.pointerId,next);syncTouches();}
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,event=>{
    pointers.delete(event.pointerId);syncTouches();
  });
}
$('view').addEventListener('webglcontextlost',event=>{
  event.preventDefault();if(active&&race.phase!=='finished'&&!modal)showDialog('pause');
});
$('view').addEventListener('webglcontextrestored',()=>location.reload());
selectTeam();audioState();
try{
  renderer=new G.Renderer($('view'));
  renderer.loadHorizon?.();
  horizon=renderer.upload(G.horizonMesh());
  wheelMeshes=[renderer.upload(G.wheelModel()),renderer.upload(G.wheelModel(true))];
  steering=renderer.upload(G.steeringWheel());
  glass=renderer.upload(G.windscreen());
  for(const gear of ['N','R',1,2,3,4,5,6,7,8]){
    const digits=new G.Mesh();
    G.sign(digits,String(gear),[0,.009,.035],[1,0,0],[0,1,0],.0068,'AEF4FB');
    wheelGears.set(gear,renderer.upload(digits));
  }
  shadow=renderer.upload(G.shadowModel());puff=renderer.upload(G.puffModel());
  const brake=new G.Mesh();brake.mat=3;for(let j=0;j<4;j++)brake.box(0,.308+j*.032,2.15,.101,.021,.008,'FF3943');
  for(const side of [-1,1])brake.box(side*.735,.901,2.237,.027,.118,.014,'FF3943');
  const light=(color)=>{
    const m=new G.Mesh();m.mat=3;
    for(const y of [7.33,7.71])m.tube([0,y,-22.57],[0,y,-22.51],.128,color,14);
    return renderer.upload(m);
  };
  lamps={brake:renderer.upload(brake),on:light('FF3243'),go:light('35EEA1')};
  loadTrack();newRace();prepared=true;requestAnimationFrame(frame);
  ApexBrand.prepare().then(canvas=>{
    if(canvas) renderer.setLivery(canvas);
  }).catch(console.warn);
}catch(error){
  console.error(error);$('render-error').textContent=error.message;$('render-error').hidden=false;$('start').disabled=true;
}
})();


