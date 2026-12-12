/* Offline vector artwork used for the paddock badges and the 3D livery decals. */
(function(global){
'use strict';
const horse='M31 52l-7-4-3-8 3-3 2 6 6 3 5-2 3-5-2-4 1-6 6-3 5-7 1 7 7 4 3 5-3 3-6-3-4 4 3 3 7-2 7 2 1 5-3 4-2-2 1-4-5-1-6 5-4 1-3 8 3 4 4 2 1 5-6-2-5-6-3-5-6 4 2 7 4 3-1 4-7-2-4-8 1-9-2-4z';
const bull='M44 49l8-2 4-4 4 1 3 5 8 3 6 6-1 4-5-1-2-4-6-1-6 5-2 5 5 4-3 4-6-4-1-6-6 2-6 4-10 1-8 6-6 2-5-3 8-4 5-7 7-3-3-3-10 3-7-2-2-6 4-7 4-2 1 3-4 5 2 3 10-1 7-6 14-2z';
const marks={
 ferrari:'<path d="M17 10h66v30c-2 24-18 42-33 50-15-8-31-26-33-50z" fill="#fedd22" stroke="#11141a" stroke-width="4"/><path fill="#14614a" d="M21 13h20v8H21z"/><path fill="#faf4e9" d="M40 13h20v8H40z"/><path fill="#c42026" d="M60 13h19v8H60z"/><path fill="#161722" d="'+horse+'"/>',
 redbull:'<circle cx="50" cy="49" r="25" fill="#ffcc26"/><g fill="#dd1940" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round"><path d="'+bull+'" transform="translate(-1 5) scale(.66 .83)"/><path d="'+bull+'" transform="translate(101 5) scale(-.66 .83)"/></g>',
 mclaren:'<path fill="#ff781d" d="M8 48C30 38 62 26 86 29c12 2 11 10 1 20-11 11-29 21-50 28 12-7 23-16 26-22 4-7-4-11-16-11-14 0-26 2-39 4z"/>',
 mercedes:'<circle cx="50" cy="50" r="39" fill="none" stroke="#dbe4e8" stroke-width="5"/><path fill="#e4ecf0" d="M50 10 57 46 85 69 50 58 15 69 43 46z"/><path fill="#a5b6bf" d="M50 50 50 10 57 46 85 69 50 54 15 69 43 46z"/>'
};
const svg=key=>marks[key]?'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 100 100" aria-hidden="true">'+marks[key]+'</svg>':'';
// Each row holds a badge, a rear-wing wordmark, a nose number and a side label.
function loadEmblem(key){
  return new Promise(resolve=>{
    const img=new Image();
    img.onerror=()=>resolve(null);
    img.onload=()=>resolve(img);
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg(key));
  });
}
async function prepare(){
  const {TEAMS:teams,DRIVERS:drivers}=global.ApexCore;
  const images=await Promise.all(teams.map(team=>loadEmblem(team[5])));
  const canvas=document.createElement('canvas');
  canvas.width=2048;
  canvas.height=1280;
  const ctx=canvas.getContext('2d');
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  function lettering(text,x,width,height,style){
    ctx.save();
    ctx.font=style+' 180px Arial, sans-serif';
    const bounds=ctx.measureText(text);
    ctx.translate(x,130);
    ctx.scale(width/bounds.width,height/(bounds.actualBoundingBoxAscent+bounds.actualBoundingBoxDescent||132));
    ctx.fillText(text,0,(bounds.actualBoundingBoxAscent-bounds.actualBoundingBoxDescent)/2);
    ctx.restore();
  }
  drivers.forEach((driver,row)=>{
    const i=Math.floor(row/2),team=teams[i];
    ctx.save();
    ctx.scale(.5,.5);
    ctx.translate(row%2*2048,Math.floor(row/2)*256);
    if(images[i])ctx.drawImage(images[i],6,6,244,244);
    else{
      ctx.fillStyle='#'+team[3];
      ctx.beginPath();ctx.arc(128,128,112,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#101722';
      lettering(team[1].slice(0,2),128,152,76,'italic bold');
    }
    ctx.fillStyle='#fcfcfc';
    lettering(['Ferrari','ORACLE','McLaren','PETRONAS'][i]||team[1],768,909,145,i===2?'italic 900':'bold');
    ctx.fillStyle=[2,3,7,8,9].includes(i)?'#15181c':'#ffffff';
    lettering(String(driver[2]),1408,driver[2]>9?207:110,191,'italic 900');
    ctx.fillStyle='#ffffff';
    lettering(['FERRARI','Red Bull','McLaren','AMG'][i]||team[1],1792,460,115,'italic bold');
    ctx.restore();
  });
  return canvas;
}
global.ApexBrand={svg,prepare};
})(globalThis);
