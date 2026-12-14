/* Run with Node.js on one computer on a trusted local network. */
const http=require('node:http'),os=require('node:os'),crypto=require('node:crypto'),fs=require('node:fs');
const {Race,buildTrack,TRACKS,DRIVERS,clamp}=require('./core.js');
const port=Number(process.env.PORT||8744);
const bind=process.env.LOCAL_ONLY?'127.0.0.1':'0.0.0.0';
const addresses=Object.values(os.networkInterfaces()).flat().filter(a=>a.family==='IPv4'&&!a.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map(a=>'http://'+a.address+':'+port);
const files={'index.html':'text/html; charset=utf-8','game.js':'text/javascript','core.js':'text/javascript','hud.js':'text/javascript','graphics.js':'text/javascript','branding.js':'text/javascript','style.css':'text/css','driver-portraits.jpg':'image/jpeg','horizon.jpg':'image/jpeg'};
let users=[],sim=null,course=0,level=1,done=false;
const num=(val,max)=>Number.isInteger(val)&&val>=0&&val<=max?val:0;
const slots=[9,8,10];
function begin(){
 sim=new Race(buildTrack(course),{driver:users[0].driver,difficulty:level});done=false;
 users.forEach((u,i)=>{
   const c=sim.cars[slots[i]],other=sim.cars.find(x=>x.driver===u.driver);
   [other.driver,c.driver]=[c.driver,other.driver];other.team=other.driver>>1;c.team=u.driver>>1;
   c.human=i+1;u.car=c;u.wheels=sim.tyres.map(t=>({...t}));u.keys={};
 });
 sim.networkDrive=(c,dt)=>{
   const u=users.find(a=>a.car===c);
   if(!u||u.left||c.finish!==null)return sim.driveAI(c,dt);
   sim.tyres=u.wheels;sim.strategy=u.strategy||0;sim.assist=u.assist!==false;
   sim.drive(c,dt,Date.now()-u.last>500?{brake:c.speed>1?1:0}:u.keys);
 };
 sim.start();
}
let last=performance.now(),debt=0;
setInterval(()=>{
 const now=performance.now();debt+=Math.min(.15,(now-last)/1000);last=now;
 for(const p of users)if(Date.now()-p.last>15000)p.left=true;
 if(!sim)users=users.filter(p=>!p.left);
 if(users.every(u=>u.left)){users=[];sim=null;done=false;}
 while(debt>=1/120){
   debt-=1/120;
   if(!sim||done)continue;
   sim.step(1/120);
   if(users.every(u=>u.left||u.car.finish!==null)){
     for(let i=0;i<60000&&sim.cars.some(c=>c.finish===null);i++)sim.step(1/60);
     done=true;
   }
 }
},8);
function message(m){
 let u=users.find(p=>p.id===m.id&&!p.left);
 if(m.op==='join'){
   if(sim||users.length>=3)return {error:'Race running or grid full. Try again after the race.'};
   if(!users.length){course=num(m.course,TRACKS.length-1);level=num(m.level,3)}
   let driver=num(m.driver,DRIVERS.length-1);
   while(users.some(p=>p.driver===driver))driver=(driver+1)%DRIVERS.length;
   u={id:crypto.randomUUID(),driver,last:Date.now()};users.push(u);
 }
 if(!u)return {error:'Disconnected from the host. Join again.'};
 u.last=Date.now();
 if(m.op==='leave'){u.left=true;return {left:true}}
 if(m.op==='go'&&users[0]===u&&users.length>1&&!sim)begin();
 const data={id:u.id,course,level,driver:u.driver,host:users[0]===u,drivers:users.map(v=>v.driver),links:addresses};
 if(!sim)return data;
 const k=m.keys||{};
 u.keys={turn:clamp(Number(k.turn)||0,-1,1),throttle:+!!k.throttle,brake:+!!k.brake,handbrake:!!k.handbrake,boost:!!k.boost};
 u.strategy=num(m.strategy,2);u.assist=m.assist!==false;
 if(m.reset&&sim.phase!=='countdown'&&u.car.finish===null){
   const old=sim.player;sim.player=u.car;sim.resetPlayer();sim.player=old;
 }
 Object.assign(data,{index:u.car.index,time:sim.time,count:sim.count,done,tyres:u.wheels,best:u.car.best,
  cars:sim.cars.map(c=>{const {index,driver,team,x,z,yaw,s,steer,speed,spin,lateral,energy,braking,deploying,charging,pressure,slide,drift,tow,lap,finish,human}=c;
    return {index,driver,team,x,z,yaw,s,steer,speed,spin,lateral,energy,braking,deploying,charging,pressure,slide,drift,tow,lap,finish,human,gapTime:sim.interval(c)};
  })});
 return data;
}
http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method==='POST'&&req.url==='/race'&&req.headers['content-type']==='application/json'&&(!req.headers.origin||req.headers.origin==='http://'+req.headers.host)){
   let body='';req.on('data',chunk=>{body+=chunk;if(body.length>2048)req.destroy()});
   req.on('end',()=>{try{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(message(JSON.parse(body)),(k,v)=>typeof v==='number'?Math.round(v*10000)/10000:v))}catch{res.writeHead(400).end()}});
   return;
 }
 const name=req.url==='/'?'index.html':req.url.slice(1);
 if(!Object.hasOwn(files,name)){res.writeHead(404).end();return}
 res.setHeader('Content-Type',files[name]);
 const file=fs.readFileSync(__dirname+'/'+name);
 res.end(name==='index.html'?file.toString().replace('<body>','<body data-lan="yes">'):file);
}).listen(port,bind,()=>console.log('Host http://127.0.0.1:'+port,bind==='0.0.0.0'?addresses:'Local test'));
