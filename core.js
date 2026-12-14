/* Apex Circuit — track geometry and fixed-step race simulation. */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const mod = (x, m) => ((x % m) + m) % m;
  const mix = (a, b, t) => a + (b - a) * t;
  const shortest = (a, b) => mod(a - b + Math.PI, TAU) - Math.PI;
  const TEAMS = [
    ['Scuderia Ferrari','FERRARI','BD091D','F7F5EC','Rosso corsa', 'ferrari'],
    ['Red Bull Racing','RED BULL','172341','EF243F','Matte midnight blue', 'redbull'],
    ['McLaren','MCLAREN','F57614','262B35','Papaya and carbon', 'mclaren'],
    ['Mercedes-AMG','MERCEDES','9AA5AB','10CABB','Silver and PETRONAS teal', 'mercedes'],
    ['Aston Martin','ASTON MARTIN','086252','D4F74B','British racing green'],
    ['Alpine','ALPINE','1C3896','F58BB3','French racing blue'],
    ['Williams','WILLIAMS','173B79','62C5FC','Grove blue'],
    ['Haas','HAAS','E2DFDB','D52239','White, red and carbon'],
    ['Audi','AUDI','B9BBC0','E3432C','Satin silver'],
    ['Racing Bulls','RACING BULLS','E3E5E9','194DCB','Pearl white']
  ];
  const DRIVERS = [
    ['Lewis Hamilton','HAM',44,'E5DA28','B7192E',0],
    ['Charles Leclerc','LEC',16,'AC1425','F1E5DB'],
    ['Max Verstappen','VER',3,'EBECEE','D72639',1],
    ['Isack Hadjar','HAD',6,'E6D22D','A72C39'],
    ['Lando Norris','NOR',1,'BCEB27','232D31',2],
    ['Oscar Piastri','PIA',81,'E48B15','152433'],
    ['Kimi Antonelli','ANT',12,'E3EBE9','25875E',3],
    ['George Russell','RUS',63,'376ED1','262A34'],
    ['Fernando Alonso','ALO',14,'F1DB3A','4675B2'],
    ['Lance Stroll','STR',18,'183C37','C8E536'],
    ['Pierre Gasly','GAS',10,'518DE0','D43C8C'],
    ['Franco Colapinto','COL',43,'E1E3EC','3779BC'],
    ['Carlos Sainz','SAI',55,'E4C83F','A92637'],
    ['Alexander Albon','ALB',23,'517BBE','E4AB31'],
    ['Esteban Ocon','OCO',31,'E8DDD4','C63851'],
    ['Oliver Bearman','BEA',87,'C6213D','292836'],
    ['Nico Hülkenberg','HUL',27,'D6E43B','292C45'],
    ['Gabriel Bortoleto','BOR',5,'248B53','E7D24C'],
    ['Liam Lawson','LAW',30,'E4D8DD','343B68'],
    ['Arvid Lindblad','LIN',41,'DC7F49','B23958']
  ];
  const TRACKS = [
    {name:'Vallière Grand Prix', short:'Vallière', region:'FRANCE', type:'Grand prix circuit', width:18.8, sky:'B9D4EB',
      points:[[0,190],[0,90],[0,-20],[0,-140],[0,-263],[75,-345],[209,-333],[286,-245],[263,-148],[190,-91],[220,-6],[344,17],[381,119],[296,228],[144,260],[38,257]]},
    {name:'Sierra Autódromo', short:'Sierra', region:'SPAIN', type:'Technical circuit', width:17.8, sky:'E1C4A9',
      points:[[0,190],[0,90],[0,-20],[0,-140],[18,-242],[92,-289],[173,-230],[138,-127],[208,-71],[336,-126],[427,-29],[391,78],[280,121],[208,225],[110,279],[35,259]]},
    {name:'Northbank Ring', short:'Northbank', region:'GREAT BRITAIN', type:'High-speed circuit', width:19.8, sky:'A9C0D8',
      points:[[0,190],[0,90],[0,-20],[0,-140],[0,-273],[78,-391],[234,-413],[343,-334],[325,-215],[332,-104],[453,-6],[434,143],[294,261],[154,292],[42,264]]}
  ];
  TRACKS.push(
    {name:'Ardennes GP',short:'Ardennes',region:'BELGIUM',type:'Forest circuit',width:18.5,sky:'B6CAD9',
      points:[[0,190],[0,90],[0,-20],[0,-165],[2,-265],[55,-318],[102,-272],[110,-105],[154,-45],[221,-87],[209,-195],[187,-382],[273,-524],[429,-594],[517,-534],[478,-425],[558,-333],[671,-234],[642,-98],[515,-34],[444,-130],[404,-264],[321,-245],[303,-133],[367,84],[545,163],[636,276],[544,367],[353,319],[210,215],[154,266],[52,274]]},
    {name:'Riviera Sprint',short:'Riviera',region:'ITALY',type:'High-speed circuit',width:19.2,sky:'EED2B0',
      points:[[0,190],[0,90],[0,-20],[0,-150],[0,-340],[91,-433],[247,-408],[330,-458],[469,-455],[584,-304],[481,-221],[259,-228],[178,-131],[225,-48],[420,9],[558,144],[465,269],[268,308],[134,239],[50,267]]},
    {name:'Kansai Park',short:'Kansai',region:'JAPAN',type:'Technical circuit',width:18,sky:'C3D6EC',
      points:[[0,190],[0,90],[0,-20],[0,-140],[0,-272],[72,-357],[180,-291],[151,-159],[222,-87],[314,-172],[319,-331],[432,-407],[554,-289],[504,-121],[394,-27],[483,85],[584,169],[493,288],[333,227],[246,108],[176,166],[138,279],[40,264]]}
  );
  function buildTrack(index = 0) {
    const spec = TRACKS[index];
    const p = spec.points, raw = [];
    let length = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[mod(i-1,p.length)], b = p[i], c = p[(i+1)%p.length], d = p[(i+2)%p.length];
      for (let j = 0; j < 100; j++) {
        const t = j / 100;
        const v = k => .5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t);
        const x = v(0), z = v(1), last = raw.at(-1);
        if (last) length += Math.hypot(x-last.x,z-last.z);
        raw.push({x,z,s:length});
      }
    }
    length += Math.hypot(raw.at(-1).x-raw[0].x,raw.at(-1).z-raw[0].z);
    raw.push({...raw[0],s:length});
    const n = Math.ceil(length/2), ds = length/n, ring = [];
    let cursor = 1;
    for (let i = 0; i < n; i++) {
      const s = i*ds;
      while(raw[cursor].s < s) cursor++;
      const a = raw[cursor-1], b = raw[cursor], t = (s-a.s)/(b.s-a.s);
      ring.push({x:mix(a.x,b.x,t),z:mix(a.z,b.z,t)});
    }
    for (let i = 0; i < n; i++) {
      const a=ring[mod(i-1,n)], b=ring[(i+1)%n], p=ring[i], k=Math.hypot(b.x-a.x,b.z-a.z);
      p.tx=(b.x-a.x)/k; p.tz=(b.z-a.z)/k; p.yaw=Math.atan2(-p.tx,-p.tz);
    }
    const origin = ring.reduce((best, p, i) => Math.abs(p.z-21)+Math.abs(p.x)*4 < best.score ? {i,score:Math.abs(p.z-21)+Math.abs(p.x)*4} : best,{i:0,score:Infinity}).i*ds;
    function at(s, lateral=0) {
      const q=mod(s+origin,length)/ds, i=Math.floor(q), t=q-i, a=ring[i], b=ring[(i+1)%n];
      const yaw=a.yaw+shortest(b.yaw,a.yaw)*t, tx=-Math.sin(yaw), tz=-Math.cos(yaw);
      return {x:mix(a.x,b.x,t)-tz*lateral,z:mix(a.z,b.z,t)+tx*lateral, tx,tz,yaw};
    }
    function heightAt(x,z) {
      const fade=clamp((x-58)/132,0,1);
      const east=fade*fade*(3-2*fade);
      const wave=.45+.30*Math.sin(x*.0104+z*.0069)+.22*Math.sin(z*.012-x*.003);
      return east*wave*[11,17,8,30,9,19][index];
    }
    function nearest(x,z,around) {
      const pivot=Math.round((around+origin)/ds), radius=12;
      let best=Infinity, result;
      for (let j=pivot-radius;j<=pivot+radius;j++) {
        const a=ring[mod(j,n)], b=ring[mod(j+1,n)];
        const dx=b.x-a.x, dz=b.z-a.z, t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
        const ex=x-a.x-dx*t, ez=z-a.z-dz*t, err=ex*ex+ez*ez;
        if (err<best) {
          best=err; result={s:(j+t)*ds-origin,off:ex*(-dz/ds)+ez*(dx/ds)};
        }
      }
      return result;
    }
    function bend(s, distance=20) { return shortest(at(s+distance).yaw,at(s).yaw)/distance; }
    // Smooth the corner profile over a car's braking and turn-in distance.
    // The speed pass runs backwards so a tight apex also slows the approach.
    const profile=ring.map((_,i)=>{
      const s=i*ds;
      const curve=bend(s-12,24);
      const entry=bend(s+30,32);
      const exit=bend(s-55,32);
      return {
        curve,
        lane:clamp(210*(entry+exit)-430*curve,-5.4,5.4),
        limit:clamp(Math.sqrt(25/Math.max(.001,Math.abs(curve))),24,89)
      };
    });
    for(let i=n*2-1;i>=0;i--){
      const current=profile[i%n], next=profile[(i+1)%n];
      current.limit=Math.min(current.limit,Math.sqrt(next.limit**2+2*24*ds));
    }
    function plan(s){
      const t=mod(s,length)/ds, i=Math.floor(t);
      const a=profile[i%n],b=profile[(i+1)%n];
      return {lane:mix(a.lane,b.lane,t-i),limit:mix(a.limit,b.limit,t-i),curve:mix(a.curve,b.curve,t-i)};
    }
    return {spec,ring,length,ds,at,nearest,bend,heightAt,plan};
  }
  const gears = [0,28,43,57,68,78,88,98,108];
  function telemetry(speed) {
    const v=Math.abs(speed);
    if (speed<-.25) return {gear:'R',rpm:clamp(.24+v/15,.24,1),kmh:v*3.6};
    if (v<.4) return {gear:'N',rpm:.17,kmh:0};
    const gear=clamp(gears.findIndex(x=>x>v),1,8);
    return {gear,rpm:clamp(.47+(v-gears[gear-1])/(gears[gear]-gears[gear-1])*.51,.21,1),kmh:v*3.6};
  }
  class Race {
    constructor(track, options={}) {
      this.track=track; this.laps=3; this.difficulty=options.difficulty??1; this.time=0;
      this.assist=options.assist??true; this.phase='grid'; this.count=0; this.finishTime=null; this.bestLap=Infinity; this.lastLapTime=null;
      const playerDriver=options.driver??(options.team??0)*2;
      const size=DRIVERS.length, start=9;
      const lineup=DRIVERS.map((_,i)=>i).filter(i=>i!==playerDriver);
      lineup.sort((a,b)=>(a%2-b%2)||(a-b));
      this.cars=Array.from({length:size},(_,i)=>{
        const main=i===start, s=-12-i*8, lateral=(i%2===0?-1:1)*3.35;
        const driver=main?playerDriver:lineup[i-(i>start?1:0)];
        return {...track.at(s,lateral),s,lateral,speed:0,steer:0,spin:0,slide:0,index:i,yawRate:0,laneSpeed:0,pass:null,tow:0,
          main,team:Math.floor(driver/2),driver, finish:null,lap:1,crossed:false,lapStart:0,impactCooldown:0,braking:false,energy:1,deploying:false,charging:false};
      });
      this.player=this.cars[start];
      this.strategy=0;
      this.tyres=Array.from({length:4},()=>({heat:78,life:100}));
      // Record the first time a car reaches each metre for live gaps.
      this.splits=new Float32Array(Math.ceil(this.laps*track.length)+1);
      this.front=0;
    }
    start() { if(this.phase==='grid'){this.phase='countdown';this.count=5.6;} }
    get order() {
      return [...this.cars].sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish:a.finish!==null?-1:b.finish!==null?1:b.s-a.s);
    }
    interval(car){
      const i=Math.floor(car.s);
      if(i<0||!this.splits[0])return null;
      const crossing=i>=this.front?this.splits[this.front]:mix(this.splits[i],this.splits[i+1],car.s-i);
      return Math.max(0,(car.finish??this.time)-crossing);
    }
    resetPlayer() {
      const car=this.player, pose=this.track.at(car.s,0);
      Object.assign(car,pose,{lateral:0,speed:0,slide:0,steer:0,yawRate:0,runoff:0,pressure:0,drift:0,reverseHold:0,deploying:false,charging:false});
    }
    step(dt, controls={}) {
      if(this.phase==='countdown') {
        this.count=Math.max(0,this.count-dt);
        if(this.count<=0) this.phase='race';
        return;
      }
      if(this.phase!=='race'&&this.phase!=='finished') return;
      this.time+=dt;
      const car=this.player;
      if(this.networkDrive){
        for(const entry of this.cars)this.networkDrive(entry,dt);
      }else if(this.phase==='race') this.drive(car,dt,controls);
      else this.driveAI(car,dt);
      if(!this.networkDrive)for(const rival of this.cars) if(!rival.main) this.driveAI(rival,dt);
      this.collide();
      let first=0;
      for(const entry of this.cars) {
        first=Math.max(first,entry.s);
        if(entry.s>=0 && !entry.crossed){entry.crossed=true;entry.lapStart=this.time;}
        const lap=clamp(1+Math.floor(entry.s/this.track.length),1,this.laps);
        if(lap>entry.lap && (entry.main||entry.human)){
          entry.best=Math.min(entry.best??Infinity,this.time-entry.lapStart);
          this.lastLapTime=this.time-entry.lapStart;
          this.bestLap=Math.min(this.bestLap,this.lastLapTime);
          entry.lapStart=this.time;
        }
        entry.lap=Math.max(entry.lap,lap);
        if(entry.s>=this.track.length*this.laps && entry.finish===null) {
          entry.finish=this.time;
          entry.best=Math.min(entry.best??Infinity,this.time-entry.lapStart);
          if(entry.main) {
            this.finishTime=this.time;
            this.lastLapTime=this.time-entry.lapStart;
            this.bestLap=Math.min(this.bestLap,this.lastLapTime);
            entry.deploying=false;entry.charging=false;
            this.phase='finished';
          }
        }
      }
      if(first>0){
        if(!this.splits[0])this.splits[0]=this.time;
        while(this.front+1<=first&&this.front+1<this.splits.length){
          this.splits[++this.front]=this.time;
        }
      }
    }
    drive(c,dt,{throttle=0,brake=0,turn=0,handbrake=false,boost=false}) {
      const track=this.track, half=track.spec.width/2, v=Math.abs(c.speed);
      const off=Math.max(0,Math.abs(c.lateral)-half+.05);
      const surface=clamp(off/3.25,0,1);
      const runoff=c.runoff=mix(c.runoff??0,surface,1-Math.exp(-(surface>0?9:8)*dt));
      c.impactCooldown=Math.max(0,c.impactCooldown-dt);
      // Brake pressure builds quickly. Reverse requires a deliberate hold at rest.
      c.pressure=mix(c.pressure||0,brake,1-Math.exp(-dt*(brake?14:24)));
      c.reverseHold=brake&&!throttle&&c.speed<=.1?(c.reverseHold||0)+dt:0;
      const reverse=c.reverseHold>.36;
      c.pedal=mix(c.pedal||0,throttle,1-Math.exp(-dt*(throttle?14:22)));
      const load=Math.min(1.6,Math.abs(c.yawRate)*v/26);
      let loss=0;
      for(let i=0;i<4;i++){
        const tyre=this.tyres[i],front=i<2;
        const outside=clamp(1+(i%2?1:-1)*c.yawRate*.52,.6,1.45);
        const stress=outside*load+(front?c.pressure*1.4:c.pedal*.48+(handbrake?2:0))+runoff*.55;
        const moving=clamp(v/28,0,1);
        tyre.heat+=dt*((32+moving*(43+stress*25))-tyre.heat)*.13;
        tyre.life=Math.max(0,tyre.life-dt*moving*(.046+.112*stress+.005*Math.max(0,tyre.heat-108)));
        loss+=Math.max(0,Math.abs(tyre.heat-94)-15)*.0013+(100-tyre.life)*.0017;
      }
      const grip=(1-.24*runoff)*(1-Math.min(.18,loss/4));
      const braking=(20+Math.min(24,v*v*.0052))*grip*c.pressure;
      // Allocate a finite electric reserve. Braking recovers more than coasting.
      const request=(boost||(this.strategy===1&&v>24&&Math.abs(c.steer)<.35&&c.energy>.04)) && throttle>0 && !brake && !handbrake && c.speed>=0 && off<.5;
      const draw=request ? Math.min(c.energy,dt/8) : 0;
      const recovery=!throttle && !handbrake && c.speed>2
        ? (this.strategy===2?.095+.26*c.pressure:.043+.19*c.pressure)*clamp(v/36,0,1)*dt*grip : 0;
      c.deploying=draw>0;
      c.charging=recovery>0 && c.energy<1;
      c.energy=clamp(c.energy-draw+recovery,0,1);
      const electric=draw*8/dt*clamp(235/Math.max(v,1),2.5,6);
      const power=c.pedal*(this.strategy===2&&!boost?.91:1)*(c.speed<0?26:24/(1+v/67)+electric)*(1-.28*runoff);
      c.tow=this.draft(c);
      const grade=(track.heightAt(c.x-Math.sin(c.yaw)*2,c.z-Math.cos(c.yaw)*2)-track.heightAt(c.x,c.z))*.5;
      const airDrag=.00158*v*v*(1-.24*c.tow);
      const scrub=Math.abs(c.yawRate)*v*.045;
      const drag=airDrag+.24+scrub+runoff*(.125*v+.00076*v*v);
      const deceleration=drag+(handbrake?Math.min(24,v*1.5):0)+(c.speed>0?braking:0);
      const rolling=Math.sign(c.speed)*Math.max(0,v-deceleration*dt);
      c.speed=clamp(rolling-dt*9.81*grade*clamp(v/3,0,1)+dt*(reverse?-7.7*grip:brake?0:power),-12,100);
      c.braking=(brake>0&&c.speed>1)||handbrake;
      const response=turn?(Math.sign(turn)!==Math.sign(c.steer)?12:8):12;
      c.steer=mix(c.steer,clamp(turn,-1,1),1-Math.exp(-response*dt));
      const driftTarget=handbrake&&c.speed>8?clamp(c.speed/24,0,1):0;
      c.drift=mix(c.drift||0,driftTarget,1-Math.exp(-dt*(driftTarget?6:4.6)));
      const turningGrip=grip*(1-.19*c.pressure);
      const maxYaw=Math.min(v*.073,(19+.0069*v*v)/Math.max(1,v))*turningGrip;
      const manual=-c.steer*Math.sign(c.speed)*maxYaw*(1+.52*c.drift);
      let assist=0;
      if(this.assist&&c.speed>3&&!handbrake){
        const preview=clamp(v*.40,6,32);
        const ahead=track.at(c.s+preview,clamp(c.lateral,-half*.68,half*.68));
        const desired=Math.atan2(c.x-ahead.x,c.z-ahead.z);
        const weight=(1-Math.abs(c.steer))*(runoff>.05?.96:.79);
        assist=clamp(shortest(desired,c.yaw)*2.95,-maxYaw,maxYaw)*weight;
      }
      // Yaw builds over time. Lateral velocity persists through quick changes
      // of direction, then decays as the tyres regain grip.
      const yawTarget=manual+assist;
      c.yawRate=mix(c.yawRate,yawTarget,1-Math.exp(-dt*(handbrake?7:15-v*.049)));
      c.yaw+=c.yawRate*dt;
      const slip=c.yawRate*c.speed*(.048+.052*runoff)-c.steer*c.speed*.235*c.drift;
      c.slide=mix(c.slide,slip,1-Math.exp(-(handbrake?5:13-v*.054)*dt));
      const tx=-Math.sin(c.yaw), tz=-Math.cos(c.yaw);
      c.x+=(tx*c.speed-tz*c.slide)*dt; c.z+=(tz*c.speed+tx*c.slide)*dt;
      const probe=track.nearest(c.x,c.z,c.s);
      c.s=probe.s; c.lateral=probe.off;
      const wall=half+5.48;
      if(Math.abs(c.lateral)>wall) {
        const pose=track.at(c.s,Math.sign(c.lateral)*wall);
        const lateralVelocity=(tx*-pose.tz+tz*pose.tx)*c.speed+c.slide;
        if(Math.abs(lateralVelocity)>2&&c.impactCooldown===0){
          const delta=shortest(c.yaw,pose.yaw);
          c.yaw=pose.yaw-delta*.16;
          c.speed*=1-clamp(Math.abs(lateralVelocity)/Math.max(1,v)*.46,.035,.46);
          c.slide=0;c.yawRate=0;c.impactCooldown=.24;
        }
        c.x=pose.x;c.z=pose.z;c.lateral=Math.sign(c.lateral)*wall;
      }
      c.spin+=c.speed*dt/.37;
    }
    // Signed longitudinal separation, including cars on either side of the line.
    gap(distance){
      const length=this.track.length;
      return distance-length*Math.round(distance/length);
    }
    draft(c){
      if(c.speed<22)return 0;
      let strength=0;
      for(const o of this.cars){
        if(o===c||o.finish!==null)continue;
        const gap=this.gap(o.s-c.s);
        if(gap<4||gap>42)continue;
        const alignment=clamp(1-Math.abs(o.lateral-c.lateral)/2.6,0,1);
        strength=Math.max(strength,alignment*(1-gap/42));
      }
      return strength;
    }
    driveAI(c,dt){
      const track=this.track;
      const plan=track.plan(c.s);
      const aggression=.91+((c.driver*11+5)%19)*.008;
      const pace=[.74,.90,1.01,1.085][this.difficulty]*aggression;
      const limit=track.spec.width/2-1.7;
      const corner=track.plan(c.s+clamp(c.speed*.3,4,21));
      const gridBlend=clamp((c.s+12+c.index*8)/100,0,1);
      const grid=(c.index%2===0?-1:1)*3.35;
      const freeLane=mix(grid,corner.lane+(c.driver%3-1)*.46,gridBlend);
      let target=plan.limit*pace;
      let nearest=null, distance=Infinity;
      for(const other of this.cars){
        if(other===c||other.finish!==null)continue;
        const gap=this.gap(other.s-c.s);
        if(gap>0&&gap<distance&&gap<38&&Math.abs(other.lateral-c.lateral)<2.45){
          nearest=other;
          distance=gap;
        }
      }
      // Reserve a passing side until the rear tyres are clear.
      if(c.pass){
        const gap=this.gap(c.pass.s-c.s);
        if(gap < -7 || gap>43 || c.pass.finish!==null)c.pass=null;
      }
      if(!c.pass&&nearest&&c.speed>7&&distance<clamp(11+(c.speed-nearest.speed)*1.1,11,36)
          &&(target>nearest.speed+1||c.speed>nearest.speed+1.3)){
        let best=Infinity;
        for(const side of [-1,1]){
          const lane=nearest.lateral+side*3.05;
          if(Math.abs(lane)>limit)continue;
          const blocked=this.cars.some(other=>{
            if(other===c||other===nearest||other.finish!==null)return false;
            const gap=this.gap(other.s-c.s);
            const projected=gap+(other.speed-c.speed)*.6;
            return Math.abs(other.lateral-lane)<2.5&&Math.min(Math.abs(gap),Math.abs(projected))<10;
          });
          const cost=Math.abs(freeLane-lane)+Math.abs(c.lateral-lane)*.3;
          if(!blocked&&cost<best){
            best=cost;
            c.pass=nearest;
            c.passSide=side;
          }
        }
      }
      let goal=c.pass?c.pass.lateral+c.passSide*3.04:freeLane;
      // Give a car already alongside space, even through the apex.
      for(const other of this.cars){
        if(other===c||other.finish!==null)continue;
        const gap=this.gap(other.s-c.s);
        if(Math.abs(gap)>6.6)continue;
        if(other.lateral>=c.lateral)goal=Math.min(goal,other.lateral-2.32);
        else goal=Math.max(goal,other.lateral+2.32);
      }
      if(nearest){
        const closing=Math.max(0,c.speed-nearest.speed);
        const room=Math.max(0,distance-5.5);
        const follow=nearest.speed+Math.min(room*1.3,Math.sqrt(44*room));
        if(distance<7+closing*.66||!c.pass)target=Math.min(target,follow);
      }
      const tow=this.draft(c);
      const drive=(17+c.driver%4)*pace/(1+c.speed/69)+tow*2.1;
      c.braking=target<c.speed-2;
      c.speed+=clamp(target-c.speed,-34*dt,drive*dt);
      const desired=clamp((clamp(goal,-limit,limit)-c.lateral)*2.3,-5.8,5.8);
      c.laneSpeed=mix(c.laneSpeed,desired,1-Math.exp(-dt*7));
      const lateralStep=c.laneSpeed*dt*clamp(c.speed/10,0,1);
      c.lateral=clamp(c.lateral+lateralStep,-limit,limit);
      // A metre on the outside line covers less centreline distance.
      const forward=Math.sqrt(Math.max(0,c.speed*c.speed-(lateralStep/dt)**2));
      c.s+=forward*dt/clamp(1+plan.curve*c.lateral,.76,1.24);
      const pose=track.at(c.s,c.lateral);
      const yaw=pose.yaw-Math.atan2(lateralStep/dt,Math.max(forward,5));
      Object.assign(c,pose,{yaw,steer:clamp(-plan.curve*27+c.laneSpeed*.04,-1,1)});
      c.spin+=c.speed*dt/.37;
    }
    collide(){
      const cars=this.cars;
      for(let i=0;i<cars.length;i++){
        const a=cars[i];
        if(a.finish!==null)continue;
        for(let j=i+1;j<cars.length;j++){
          const b=cars[j];
          if(b.finish!==null)continue;
          const ds=this.gap(a.s-b.s), dl=a.lateral-b.lateral;
          if(Math.abs(ds)>=4.85||Math.abs(dl)>=2.04)continue;
          const lead=ds>0?a:b, trailing=lead===a?b:a;
          // Take only the closing component out of the impact. A brush
          // alongside should never teleport either driver across the track.
          if(Math.abs(ds)>3.1&&Math.abs(dl)<1.64){
            const closing=Math.max(0,trailing.speed-lead.speed);
            trailing.speed-=closing*.85;
            lead.speed+=closing*.15;
            trailing.s-=4.851-Math.abs(ds);
          }else{
            const push=(2.045-Math.abs(dl))*(dl>=0?1:-1);
            a.lateral+=push*.5;
            b.lateral-=push*.5;
            for(const car of [a,b]){
              if(car.main||car.human)car.slide*=.36;
              else car.laneSpeed*=.34;
            }
          }
          for(const car of [a,b]){
            const bound=this.track.spec.width/2+(car.main||car.human?5.48:-.92);
            car.lateral=clamp(car.lateral,-bound,bound);
            const pose=this.track.at(car.s,car.lateral);
            car.x=pose.x;car.z=pose.z;
          }
        }
      }
    }
  }
  global.ApexCore={TEAMS,DRIVERS,TRACKS,buildTrack,Race,telemetry,clamp,mix,mod,shortest};
  if(typeof module!=='undefined') module.exports=global.ApexCore;
})(globalThis);


