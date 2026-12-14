/* Apex Circuit — self-contained WebGL2 renderer and procedural meshes. */
(function(global){
'use strict';
const {clamp,mix,mod}=global.ApexCore;
const hex=(s)=>typeof s==='string'?[0,2,4].map(i=>parseInt(s.slice(i,i+2),16)/255):s;
const tint=(c,t)=>hex(c).map(x=>clamp(x*t,0,1));
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);};
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const I=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function transform(x,y,z,yaw=0,pitch=0,sx=1,sy=1,sz=1) {
  const c=Math.cos(yaw),s=Math.sin(yaw),p=Math.cos(pitch),q=Math.sin(pitch);
  return new Float32Array([c*sx,0,-s*sx,0,s*q*sy,p*sy,c*q*sy,0,s*p*sz,-q*sz,c*p*sz,0,x,y,z,1]);
}
function mul(a,b){
  const out=new Float32Array(16);
  for(let c=0;c<4;c++) for(let r=0;r<4;r++)
    out[c*4+r]=a[r]*b[c*4]+a[r+4]*b[c*4+1]+a[r+8]*b[c*4+2]+a[r+12]*b[c*4+3];
  return out;
}
function viewMatrix(eye,target,aspect,fov,shift=0){
  const z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);
  const v=new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
  const f=1/Math.tan(fov/2), near=.19,far=2300;
  return mul(new Float32Array([f/aspect,0,0,0,0,f,0,0,shift,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]),v);
}
function sunMatrix(target){
  const half=71, near=1, far=245;
  const center=[Math.round(target[0]*4)/4,0,Math.round(target[2]*4)/4];
  const z=norm([-.48,.83,.35]), x=norm(cross([0,1,0],z)), y=cross(z,x);
  const eye=center.map((v,i)=>v+z[i]*102);
  const view=new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
  return mul(new Float32Array([1/half,0,0,0,0,1/half,0,0,0,0,-2/(far-near),0,0,0,-(far+near)/(far-near),1]),view);
}
class Mesh {
  constructor(){this.data=[];this.mat=0;this.map=null;}
  vertex(p,n,c){this.data.push(...(this.map?this.map(p):p),...n,...hex(c),this.mat);}
  tri(a,b,c,color,n) {
    const normal=n||norm(cross(sub(b,a),sub(c,a)));
    this.vertex(a,normal,color);this.vertex(b,normal,color);this.vertex(c,normal,color);
  }
  quad(a,b,c,d,color,n){this.tri(a,b,c,color,n);this.tri(a,c,d,color,n);}
  box(x,y,z,w,h,d,c,yaw=0) {
    const cs=Math.cos(yaw), sn=Math.sin(yaw);
    const p=(a,b,e)=>[x+a*cs+e*sn,y+b,z-a*sn+e*cs];
    const a=p(-w/2,-h/2,-d/2),b=p(w/2,-h/2,-d/2),f=p(w/2,h/2,-d/2),e=p(-w/2,h/2,-d/2);
    const d0=p(-w/2,-h/2,d/2),c0=p(w/2,-h/2,d/2),g=p(w/2,h/2,d/2),k=p(-w/2,h/2,d/2);
    this.quad(b,a,e,f,c);this.quad(d0,c0,g,k,c);this.quad(a,d0,k,e,c);this.quad(c0,b,f,g,c);this.quad(e,k,g,f,c);this.quad(a,b,c0,d0,c);
  }
  tube(a,b,r,c,segments=8,r2=r) {
    const axis=norm(sub(b,a)), u=norm(cross(axis,Math.abs(axis[1])>.93?[0,0,1]:[0,1,0])),v=cross(axis,u);
    for(let i=0;i<segments;i++){
      const a0=i*Math.PI*2/segments,a1=(i+1)*Math.PI*2/segments;
      const off=(p,t,w)=>p.map((x,j)=>x+(u[j]*Math.cos(t)+v[j]*Math.sin(t))*w);
      const p=off(a,a0,r), q=off(a,a1,r), s=off(b,a1,r2), t=off(b,a0,r2);
      this.quad(p,q,s,t,c);this.tri(a,q,p,c);this.tri(b,t,s,c);
    }
  }
  loft(sections,color,sides=12) {
    const pt=([z,w,y,h],i)=>[w*Math.cos(i*Math.PI*2/sides),y+h*Math.sin(i*Math.PI*2/sides),z];
    for(let j=1;j<sections.length;j++) for(let i=0;i<sides;i++)
      this.quad(pt(sections[j-1],i),pt(sections[j-1],i+1),pt(sections[j],i+1),pt(sections[j],i),color);
    for(let i=0;i<sides;i++) {
      const a=sections[0],b=sections.at(-1);
      this.tri([0,a[2],a[0]],pt(a,i+1),pt(a,i),color);
      this.tri([0,b[2],b[0]],pt(b,i),pt(b,i+1),color);
    }
  }
}
class Renderer {
  constructor(canvas) {
    this.canvas=canvas;
    const gl=this.gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'});
    if(!gl) throw Error('WebGL 2 is unavailable. Enable hardware acceleration or open the game in a browser that supports WebGL 2.');
    const vertex=`#version 300 es
      layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in float aM;
      uniform mat4 uVP; uniform mat4 uModel; uniform mat4 uLight; uniform vec2 uCrowd;
      out vec3 vP;out vec3 vN;out vec3 vC;out vec3 vShadow;flat out float vM;
      void main(){
        vec4 pos=uModel*vec4(aP,1.);
        vM=aM;
        if(aM>=9.){
          // Only the upper ends of the fans' arms move.
          float wave=sin(uCrowd.x*8.+aP.z*3.+aP.x);
          float lift=(aM-9.)*uCrowd.y;
          pos.y+=lift*(.29+.11*wave);
          pos.z+=lift*.1*wave;
          vM=0.;
        }
        vP=pos.xyz;
        vN=mat3(uModel)*aN;
        vC=aC;
        vShadow=(uLight*pos).xyz*.5+0.5;
        gl_Position=uVP*pos;
      }`;
    const fragment=`#version 300 es
      precision highp float;
      in vec3 vP;in vec3 vN;in vec3 vC;in vec3 vShadow;flat in float vM;
      uniform vec3 uEye;uniform vec3 uHaze;uniform float uAlpha;uniform sampler2D uDepth;uniform sampler2D uDecal;uniform sampler2D uHorizon;uniform float uShadowTexel;
      out vec4 outColor;
      float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      float sunlight(float ndl){
        if(uShadowTexel<=0.)return 1.;
        vec2 edge=min(vShadow.xy,1.-vShadow.xy);
        float margin=min(edge.x,edge.y);
        if(margin<=.005 || vShadow.z>1. || vShadow.z<0.)return 1.;
        float lit=0.;
        float bias=.00056+.00155*(1.-ndl);
        for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
          float d=texture(uDepth,vShadow.xy+vec2(float(x),float(y))*uShadowTexel).r;
          lit+=step(vShadow.z-bias,d);
        }
        return mix(1.,lit/9.,smoothstep(.005,.085,margin));
      }
      void main(){
        if(vM<-.5){
          vec3 landscape=texture(uHorizon,vC.xy).rgb;
          outColor=vec4(mix(landscape,uHaze,.09),1.);
          return;
        }
        vec3 n=normalize(vN);vec3 sun=normalize(vec3(-.48,.83,.35));
        vec3 vv=normalize(uEye-vP);vec3 h=normalize(sun+vv);
        float ndl=max(0.,dot(n,sun)), sp=max(0.,dot(n,h));
        float light=sunlight(ndl);
        vec3 c=vC*(.51+.49*ndl*light)+vec3(.052,.068,.083)*max(n.y,0.)*.33;
        if(vM>.5&&vM<1.5){
          float grain=(noise(vP.xz*64.)-.5)*.089/(1.+length(fwidth(vP.xz))*18.);
          grain+=(hash(gl_FragCoord.xy)-.5)*.012;
          float macro=noise(vP.xz*.59)*.037+noise(vP.xz*.024)*.031+noise(vP.xz*3.1)*.019;
          float shine=pow(1.-clamp(dot(n,vv),0.,1.),6.)*.072*light+pow(sp,28.)*.049*light;
          c=(vC+grain+macro+shine)*(.69+.31*light);
        }else if(vM>1.5&&vM<2.5){
          float rim=pow(1.-clamp(dot(n,vv),0.,1.),3.);
          vec3 ray=reflect(-vv,n);
          float skyline=smoothstep(-.08,.16,ray.y);
          vec2 envUV=vec2(atan(ray.x,-ray.z)/3.141593+.29,.885-ray.y*.88);
          vec3 reflected=mix(vec3(.075,.088,.105),textureLod(uHorizon,envUV,3.).rgb,skyline);
          reflected+=vec3(.38)*exp(-abs(ray.y-.22)*18.);
          float coat=.073+.42*rim;
          c=mix(vC*(.60+.52*ndl*light),reflected,coat);
          c+=light*(.55*pow(sp,88.)+.14*pow(sp,14.));
        }else if(vM>2.5&&vM<3.5){
          c=vC;
        }else if(vM>3.5&&vM<4.5){
          float stripe=smoothstep(-.42,.42,sin(.61*vP.x+.19*vP.z));
          c*=.80+.19*noise(vP.xz*.14)+.10*noise(vP.xz*.83)+stripe*.108;
        }else if(vM>4.5&&vM<5.5){
          float gloss=pow(1.-clamp(abs(dot(vv,n)),0.,1.),4.);
          c+=light*(pow(sp,31.)*.083+gloss*vec3(.034,.041,.053));
        }
        else if(vM>7.5){
          vec3 r=reflect(-vv,n);
          float glint=pow(1.-abs(dot(vv,n)),3.);
          c=mix(vec3(.15,.28,.35),vec3(.80,.93,1.),smoothstep(-.08,.3,r.y))*.64+glint*.16;
        }else if(vM>6.5){
          vec4 decal=texture(uDecal,vC.xy);
          if(decal.a<.40)discard;
          c=decal.rgb*(.82+.18*light);
        }else if(vM>5.5){
          c=vC*(.69+.31*light)+max(0.,n.y)*.023;
        }
        float fog=smoothstep(120.,1320.,distance(vP,uEye));
        outColor=vec4(mix(c,uHaze,fog),uAlpha);
      }`;
    const makeProgram=(vs,fs)=>{
      const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      return program;
    };
    const program=this.program=makeProgram(vertex,fragment);
    gl.useProgram(program);
    this.u={};
    for(const x of ['uVP','uModel','uEye','uHaze','uAlpha','uLight','uDepth','uShadowTexel','uDecal','uCrowd','uHorizon'])this.u[x]=gl.getUniformLocation(program,x);
    this.depthProgram=makeProgram(`#version 300 es
      layout(location=0) in vec3 aP;uniform mat4 uModel;uniform mat4 uLight;
      void main(){gl_Position=uLight*uModel*vec4(aP,1.);}
      `,`#version 300 es
      precision highp float;
      void main(){}
      `);
    this.depthLight=gl.getUniformLocation(this.depthProgram,'uLight');
    this.depthModel=gl.getUniformLocation(this.depthProgram,'uModel');
    this.shadowSize=0;
    this.depth=null;
    this.fallbackDepth=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,this.fallbackDepth);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,0]));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  }
  loadHorizon(){
    const image=new Image();
    image.onload=()=>{
      const gl=this.gl;
      gl.activeTexture(gl.TEXTURE2);
      this.horizon=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,this.horizon);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.MIRRORED_REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
    };
    image.src='horizon.jpg';
  }
  setLivery(canvas){
    const gl=this.gl;
    gl.activeTexture(gl.TEXTURE1);
    this.atlas=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,this.atlas);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    const ext=gl.getExtension('EXT_texture_filter_anisotropic');
    if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.activeTexture(gl.TEXTURE0);
  }
  upload(m){
    const gl=this.gl,vao=gl.createVertexArray(),buf=gl.createBuffer();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(m.data),gl.STATIC_DRAW);
    for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,i*12);}
    return {vao,buf,size:m.data.length/10};
  }
  dispose(model){this.gl.deleteVertexArray(model.vao);this.gl.deleteBuffer(model.buf);}
  beginShadow(camera,detail){
    if(detail==='low') return false;
    const gl=this.gl, size=detail==='high'?2048:1024;
    if(size!==this.shadowSize){
      if(this.depth){gl.deleteTexture(this.depth);gl.deleteFramebuffer(this.fbo);}
      this.shadowSize=size;this.depth=gl.createTexture();this.fbo=gl.createFramebuffer();
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.depth);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.depth,0);
      gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
      this.shadowReady=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    if(!this.shadowReady)return false;
    this.light=sunMatrix(camera.target);
    this.inShadow=true;
    gl.useProgram(this.depthProgram);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
    gl.viewport(0,0,this.shadowSize,this.shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(this.depthLight,false,this.light);
    gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,2);
    return true;
  }
  begin(camera,haze,detail){
    const {gl,canvas,u}=this;
    this.inShadow=false;
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,this.shadowReady?this.depth:this.fallbackDepth);
    gl.uniform1i(u.uDepth,0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,this.atlas||this.fallbackDepth);
    gl.uniform1i(u.uDecal,1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,this.horizon||this.fallbackDepth);
    gl.uniform1i(u.uHorizon,2);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(u.uShadowTexel,detail!=='low'&&this.shadowReady?1/this.shadowSize:0);
    gl.uniformMatrix4fv(u.uLight,false,this.light||I);
    const scale=Math.min(devicePixelRatio||1,detail==='high'?1.65:detail==='balanced'?1.22:1);
    const w=Math.max(1,Math.round(canvas.clientWidth*scale)),h=Math.max(1,Math.round(canvas.clientHeight*scale));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(u.uVP,false,viewMatrix(camera.eye,camera.target,w/h,camera.fov,camera.shift));
    gl.uniform2f(u.uCrowd,camera.clock,camera.cheer);
    gl.uniform3fv(u.uEye,camera.eye);gl.uniform3fv(u.uHaze,hex(haze));
  }
  draw(model,matrix=I,alpha=1){
    const {gl,u}=this;
    if(this.inShadow)gl.uniformMatrix4fv(this.depthModel,false,matrix);
    else{gl.uniformMatrix4fv(u.uModel,false,matrix);gl.uniform1f(u.uAlpha,alpha);}
    gl.bindVertexArray(model.vao);gl.drawArrays(gl.TRIANGLES,0,model.size);
  }
  blend(enabled){
    const gl=this.gl;
    if(enabled)gl.enable(gl.BLEND);else gl.disable(gl.BLEND);
    gl.depthMask(!enabled);
  }
}
const FONT={
 A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[15,16,16,16,16,16,15],D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],
 F:[31,16,16,30,16,16,16],G:[15,16,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[31,4,4,4,4,4,31],J:[7,2,2,2,2,18,12],
 K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],M:[17,27,21,21,17,17,17],N:[17,25,21,19,17,17,17],O:[14,17,17,17,17,17,14],
 P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],
 U:[17,17,17,17,17,17,14],V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],
 0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],
 5:[31,16,16,30,1,1,30],6:[14,16,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],9:[14,17,17,15,1,1,14]
};
function sign(m,label,origin,right,up,size,color){
  const saved=m.mat;m.mat=3;
  const pt=(x,y)=>origin.map((v,i)=>v+right[i]*x+up[i]*y);
  [...label].forEach((ch,i)=>(FONT[ch]||[]).forEach((row,y)=>{
    for(let x=0;x<5;x++)if(row&(16>>x)){
      const px=(i*6+x-label.length*3)*size,py=(3-y)*size;
      m.quad(pt(px,py),pt(px+size*1.005,py),pt(px+size*1.005,py+size*1.005),pt(px,py+size*1.005),color);
    }
  }));
  m.mat=saved;
}
// Longitudinal stations: z, half-width, centre height, half-height and optional lateral offset.
function shell(m,stations,paint,exponent=.72,steps=32){
  const curve=x=>Math.sign(x)*Math.pow(Math.abs(x),exponent);
  const rings=stations.map(([z,w,y,h,x=0])=>Array.from({length:steps},(_,i)=>{
    const a=i*2*Math.PI/steps;
    return [x+w*curve(Math.cos(a)),y+h*curve(Math.sin(a)),z];
  }));
  const normals=rings.map((ring,j)=>ring.map((p,i)=>{
    const around=sub(ring[(i+1)%steps],ring[mod(i-1,steps)]);
    const along=sub(rings[Math.min(j+1,rings.length-1)][i],rings[Math.max(j-1,0)][i]);
    return norm(cross(around,along));
  }));
  const point=(j,i)=>m.vertex(rings[j][i],normals[j][i],paint);
  for(let j=1;j<rings.length;j++){
    for(let i=0;i<steps;i++){
      const next=(i+1)%steps;
      point(j-1,i);point(j-1,next);point(j,next);
      point(j-1,i);point(j,next);point(j,i);
    }
  }
  for(const j of [0,rings.length-1]){
    const [z,,y,,x=0]=stations[j];
    for(let i=0;i<steps;i++)m.tri([x,y,z],rings[j][i],rings[j][(i+1)%steps],paint,[0,0,j===0?-1:1]);
  }
}
function decal(m,row,slot,center,across,down){
  const [x0,x1]=[[0,256],[256,1280],[1280,1536],[1536,2048]][slot];
  const normal=norm(cross(down,across)), saved=m.mat;
  m.mat=7;
  for(const [u,v] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){
    const pt=center.map((val,i)=>val+across[i]*(u-.5)+down[i]*(v-.5));
    m.vertex(pt,normal,[(row%2+(mix(x0+2,x1-2,u))/2048)/2,(Math.floor(row/2)*256+2+252*v)/2560,0]);
  }
  m.mat=saved;
}
function wing(m,span,z,y,chord,slope,sweep,bow,paint){
  // A continuous airfoil section with swept tips and a thin trailing edge.
  const section=[[-.50,0],[-.43,.032],[-.27,.049],[.05,.039],[.50,.008],[.50,-.009],[.04,-.028],[-.39,-.019]];
  const pt=(u,[v,h])=>[span*u,y+bow*u*u+h*chord+slope*v,z+sweep*u*u+v*chord];
  for(let j=-10;j<10;j++){
    for(let k=0;k<section.length;k++){
      const a=section[k],b=section[(k+1)%section.length];
      m.quad(pt(j/10,a),pt(j/10,b),pt((j+1)/10,b),pt((j+1)/10,a),paint);
    }
  }
}
function endPlate(m,side,width,points,color){
  const edge=(i,d)=>[side*(width+d),points[i][1],points[i][0]];
  for(let i=0;i<points.length;i++){
    const j=(i+1)%points.length;
    m.quad(edge(i,0),edge(j,0),edge(j,.024),edge(i,.024),color);
    if(i>0&&j>0)for(const d of [0,.024])m.tri(edge(0,d),edge(i,d),edge(j,d),color,[side*(d?1:-1),0,0]);
  }
}
function carModel(team,driver,inside=false){
  const [,,paint,,,badge]=team, row=global.ApexCore.DRIVERS.indexOf(driver);
  const teamIndex=Math.floor(row/2);
  const m=new Mesh(), black='090D13',carbon='1A2029';
  const wingColor=['A4061B','112041','161920','10191C'][teamIndex]||'101722';
  const detail=['FFF1DD','FFBA22','FF851B','00E4C3'][teamIndex]||team[3];
  const sideColor=['BB071B','132345','191B22','10171A'][teamIndex]||paint;
  m.mat=5;
  // Stepped carbon floor and diffuser.
  shell(m,[[-1.62,.26,.145,.035],[-.82,.43,.135,.055],[-.51,.79,.14,.043],[.98,.78,.14,.046],[1.38,.55,.16,.058],[2.10,.57,.235,.092]],black,.37,16);
  for(let i=-3;i<=3;i++){
    const x=i*.165;
    m.quad([x,.14,1.55],[x,.09,2.14],[x,.326,2.14],[x,.19,1.55],'444954');
    m.tube([x,.09,2.14],[x,.326,2.14],.009,carbon,5);
  }
  m.mat=2;
  // Slender nose flares into the front bulkhead, then drops away around the seat.
  shell(m,[[-2.59,.07,.257,.047],[-2.52,.122,.27,.085],[-2.35,.14,.305,.109],
    [-1.91,.163,.381,.13],[-1.54,.182,.45,.15],[-1.06,.25,.491,.186],
    [-.74,.338,.502,.245],[-.55,.358,.485,.256],[-.39,.35,.436,.216],
    [.38,.36,.42,.238],[.97,.35,.39,.214],[1.86,.165,.38,.115]],paint,.62);
  shell(m,[[.34,.34,.552,.241],[.53,.36,.633,.324],[.79,.338,.624,.346],
    [1.14,.265,.562,.3],[1.53,.207,.524,.216],[1.93,.146,.474,.115]],paint,.88);
  shell(m,[[.42,.13,1.088,.139],[.57,.16,1.084,.158],[.87,.125,.967,.126],[1.46,.053,.724,.049]],paint,.80);
  shell(m,[[.407,.104,1.104,.088],[.422,.112,1.104,.093]],black,.73);
  shell(m,[[.74,.022,1.018,.045],[.99,.018,.947,.102],[1.54,.012,.768,.089],[1.66,.009,.719,.05]],paint,.51,12);
  m.box(0,1.271,.597,.185,.046,.09,carbon);
  m.box(0,1.234,.597,.044,.099,.053,black);
  m.box(0,1.29,.597,.188,.022,.092,detail);
  // Numbers and crest follow the rake of the nose.
  decal(m,row,2,[0,.567,-1.69],[-.259,0,0],[0,-.103,-.42]);
  if(badge==='mclaren'||badge==='mercedes')m.box(0,.751,-.75,.22,.008,.16,carbon);
  decal(m,row,0,[0,.763,-.75],[-.20,0,0],[0,-.003,-.18]);
  if(badge==='redbull'){
    shell(m,[[-2.608,.074,.26,.05],[-2.533,.125,.27,.09],[-2.36,.145,.31,.112],[-2.252,.149,.326,.117]],'FDB717',.62);
  }
  for(const side of [-1,1]){
    const x=side*.52;
    shell(m,[[-.467,.16,.522,.112,x],[-.37,.226,.48,.161,x],[-.16,.262,.434,.213,x],
      [.2,.265,.424,.202,x],[.61,.246,.39,.167,x*.97],[.984,.198,.337,.122,x*.84],
      [1.45,.096,.297,.064,x*.68]],sideColor,.47,28);
    shell(m,[[-.49,.151,.522,.077,x],[-.46,.168,.522,.088,x]],black,.48,16);
    shell(m,[[-.55,.159,.618,.013,x],[-.33,.233,.647,.026,x],[.2,.262,.628,.026,x],
      [.64,.19,.543,.016,x],[1.09,.08,.436,.012,x*.83]],paint,.46,18);
    // Pinstripe on each shoulder, with a tapered end along the coke-bottle waist.
    const stripe=[[.739,.596,-.34],[.786,.573,-.13],[.792,.552,.2],[.743,.492,.61],[.628,.392,.955]];
    for(let i=1;i<stripe.length;i++){
      const edge=(k,dy)=>[side*stripe[k][0],stripe[k][1]+dy,stripe[k][2]];
      m.quad(edge(i-1,0),edge(i,0),edge(i,-.023),edge(i-1,-.023),detail,[side,0,0]);
    }
    decal(m,row,3,[side*.789,.431,.071],[0,0,-side*.499],[0,-.178,0]);
    if(badge==='redbull'){
      // Seal the leading edge of the sidepod with a scarlet accent.
      m.tube([side*.746,.553,-.33],[side*.684,.61,-.473],.013,'EE233E',10);
    }
    if(badge==='mercedes')m.tube([side*.772,.184,-.42],[side*.772,.184,.85],.009,team[3],8);
    for(let j=0;j<6;j++){
      const z=.277+j*.059;
      m.box(side*.493,.644-(z-.2)*.192,z,.155,.014,.027,carbon,-side*.14);
    }
    m.box(side*.755,.165,.173,.046,.026,1.43,carbon);
    m.box(side*.77,.184,.102,.022,.009,1.22,detail);
    for(let j=0;j<3;j++)m.box(side*(.63+j*.048),.216,-.432+j*.076,.021,.137,.299,carbon,side*-.39);
    shell(m,[[-.59,.053,.641,.096,side*.306],[-.35,.077,.652,.105,side*.302],[.24,.083,.671,.127,side*.29],[.54,.076,.724,.145,side*.249]],paint,.71,16);
    m.tube([side*.302,.712,-.46],[side*.587,.806,-.443],.014,carbon,8);
    m.tube([side*.626,.645,-.396],[side*.621,.807,-.44],.011,carbon,8);
    shell(m,[[-.526,.07,.814,.033,side*.616],[-.483,.113,.818,.056,side*.616],[-.400,.111,.817,.053,side*.616]],paint,.61,16);
    m.box(side*.616,.817,-.397,.183,.066,.009,'91A8BC');
    // Carbon wishbones, steering links, brake ducts and upright.
    for(const axle of [-1.52,1.35]){
      const hub=[side*.748,.369,axle];
      for(const level of [.254,.492]){
        const end=[side*.751,level,axle];
        for(const dir of [-1,1])m.tube([side*.155,level+.025,axle+dir*.361],end,.021,carbon,8,.014);
      }
      m.tube([side*.163,.595,axle+.082],[side*.726,.215,axle],.017,'303841',8);
      m.tube([side*.161,.353,axle-.195],hub,.013,'59616A',8);
      m.tube([side*.599,.37,axle],[side*.682,.37,axle],.136,black,16);
    }
  }
  // Front wing: low central main plane, two raked flaps and curved end fences.
  wing(m,.934,-2.489,.145,.414,.046,.126,.026,carbon);
  wing(m,.93,-2.328,.213,.222,.064,.097,.063,paint);
  wing(m,.918,-2.193,.288,.153,.069,.067,.078,wingColor);
  wing(m,.911,-2.131,.327,.052,.025,.067,.078,detail);
  for(const side of [-1,1]){
    endPlate(m,side,.917,[[-2.586,.103],[-2.554,.227],[-2.367,.385],[-2.086,.433],[-1.999,.367],[-2.013,.141],[-2.12,.098]],wingColor);
    m.tube([side*.118,.227,-2.46],[side*.118,.151,-2.522],.023,black,8);
    m.box(side*.95,.101,-2.321,.106,.021,.569,carbon);
    for(const x of [.416,.672])m.tube([side*x,.178,-2.352],[side*x,.332,-2.173],.01,black,5);
  }
  // Rear wing with sloping sign face, DRS housing and twin pylons.
  wing(m,.73,1.914,.904,.427,.141,.044,.023,carbon);
  wing(m,.726,2.006,1.021,.263,.125,.018,.013,wingColor);
  m.quad([-.726,.97,2.093],[.726,.97,2.093],[.726,1.19,2.222],[-.726,1.19,2.222],wingColor,[0,.22,1]);
  m.box(0,1.193,2.222,1.47,.022,.04,detail);
  decal(m,row,1,[0,1.08,2.167],[1.32,0,0],[0,-.212,-.124]);
  for(const side of [-1,1]){
    endPlate(m,side,.715,[[1.744,.805],[1.742,1.059],[1.853,1.177],[2.233,1.203],[2.226,.813],[2.069,.695],[1.917,.704]],wingColor);
    decal(m,row,0,[side*.741,.982,2.003],[0,0,-side*.299],[0,-.291,0]);
    m.tube([side*.112,.384,1.71],[side*.106,.899,1.898],.039,carbon,10,.025);
    m.box(side*.735,.901,2.221,.025,.118,.024,'A71124');
  }
  m.box(0,.983,1.889,.077,.128,.16,carbon);
  m.tube([0,.508,1.761],[0,.54,2.113],.091,'625F5E',24,.082);
  m.tube([0,.54,2.114],[0,.54,2.119],.069,'050609',24);
  m.box(0,.355,2.084,.135,.17,.112,black);
  for(let j=0;j<4;j++)m.box(0,.308+j*.032,2.143,.093,.019,.008,'C00B25');
  // Open cockpit, sculpted headrest, curved halo and wind deflector bead.
  m.mat=5;
  shell(m,[[-.502,.219,.710,.04],[-.28,.266,.689,.064],[.251,.254,.71,.079],[.401,.185,.76,.06]],black,.49,20);
  for(const side of [-1,1]){
    m.tube([side*.195,.753,.297],[side*.144,.874,.088],.061,paint,12);
    if(inside){
      // Raise the in-car halo rim above the sightline. Keep the apex open.
      let last;
      for(let j=0;j<=28;j++){
        const t=j*Math.PI/56;
        const point=[side*.43*Math.cos(t),1.41+.044*Math.sin(t),.14-.73*Math.sin(t)];
        if(last)m.tube(last,point,.024,carbon,10);
        last=point;
      }
      continue;
    }
    m.tube([side*.266,.735,.421],[side*.313,1.205,.208],.039,carbon,12,.033);
    let previous;
    for(let i=0;i<=18;i++){
      const t=i*Math.PI/36;
      const p=[side*.313*Math.cos(t),1.205+.042*Math.sin(t),.208-.8*Math.sin(t)];
      if(previous)m.tube(previous,p,.029,carbon,12);
      previous=p;
    }
  }
  if(!inside)m.tube([0,.715,-.704],[0,1.247,-.592],.024,carbon,12,.017);
  for(let i=-16;i<16;i++)m.tube(screenPoint(i,1),screenPoint(i+1,1),.004,'9BBDCB',5);
  return m;
}
function screenPoint(i,t){
  const angle=i/16*1.37;
  return [(.299-.017*t)*Math.sin(angle),.726+t*(.103+.044*Math.cos(angle)),-.298-(.426-.089*t)*Math.cos(angle)];
}
function windscreen(){
  const m=new Mesh();
  m.mat=8;
  for(let i=-16;i<16;i++)m.quad(screenPoint(i,0),screenPoint(i+1,0),screenPoint(i+1,1),screenPoint(i,1),'A3CDDB');
  return m;
}
function helmetModel(driver){
  const [,,,paint,trim]=driver,m=new Mesh();
  m.mat=2;
  shell(m,[[-.129,.06,.912,.048],[-.076,.122,.951,.119],[.017,.154,.973,.158],
    [.128,.155,.976,.164],[.227,.124,.967,.127],[.275,.063,.966,.061]],paint,.84,28);
  const arc=(t,y,r)=>[Math.sin(t)*r,y,.055-.202*Math.cos(t)];
  for(let i=-20;i<20;i++){
    const l=i*.08,r=l+.08;
    for(const [y1,y2,radius,color] of [[.938,1.016,.173,'091523'],[1.016,1.033,.17,trim],[.93,.938,.169,'93B7D1']]){
      m.quad(arc(l,y1,radius),arc(r,y1,radius),arc(r,y2,radius),arc(l,y2,radius),color);
    }
  }
  for(const side of [-1,1]){
    m.tube([side*.156,.987,.048],[side*.178,.987,.048],.024,'B6C1C8',14);
    m.tube([side*.147,1.015,.118],[side*.054,.984,.273],.013,trim,8);
    m.tube([side*.058,1.131,.069],[side*.057,1.077,.214],.012,trim,8);
  }
  return m;
}
function steeringWheel(){
  const m=new Mesh();
  m.mat=5;
  m.box(0,0,0,.257,.155,.047,'0D121B');
  m.box(0,.011,.027,.124,.075,.012,'0A1319');
  m.mat=3;
  for(let j=-6;j<=6;j++)m.box(j*.013,.064,.025,.009,.005,.004,j<0?'37DDA4':j<4?'F04347':'6FBCFF');
  for(const side of [-1,1]){
    m.mat=5;
    m.tube([side*.142,-.069,0],[side*.142,.068,0],.024,'0B0E12',12);
    m.tube([side*.17,-.126,.127],[side*.146,.004,.034],.031,'262D37',18,.042);
    m.tube([side*.167,-.116,.119],[side*.165,-.105,.11],.032,'B4BDC2',18);
    for(let finger=0;finger<4;finger++){
      const y=.042-finger*.018;
      m.tube([side*.161,y,.011],[side*.136,y,.04],.011,'404753',9);
    }
    m.tube([side*.157,.015,.032],[side*.112,.024,.045],.021,'373F49',10);
    m.tube([side*.157,-.06,.078],[side*.156,-.052,.072],.04,'D7D8D9',16);
    for(let i=0;i<3;i++)m.tube([side*.092,.052-i*.032,.025],[side*.092,.052-i*.032,.036],.011,['FF404C','E9BF47','457ADD'][i],10);
    m.tube([side*.048,-.048,.022],[side*.048,-.048,.039],.018,'9CAAAB',14);
  }
  return m;
}
function wheelModel(rear=false) {
  const m=new Mesh(),w=rear?.405:.315,r=rear?.369:.357;
  const rings=[[-w/2,.85],[-w/2+.025,.93],[-w/2+.064,.985],[-w/2+.100,1],[w/2-.100,1],[w/2-.064,.985],[w/2-.025,.93],[w/2,.85]];
  const pt=(x,d,i)=>[x,Math.cos(i*2*Math.PI/48)*r*d,Math.sin(i*2*Math.PI/48)*r*d];
  m.mat=5;
  // A shared normal across adjacent tread rings keeps highlights steady as the wheel spins.
  function tread(j,i){
    const lo=rings[Math.max(0,j-1)],hi=rings[Math.min(j+1,rings.length-1)];
    const angle=i*Math.PI/24;
    const n=norm([(lo[1]-hi[1])*r/(hi[0]-lo[0]),Math.cos(angle),Math.sin(angle)]);
    m.vertex(pt(...rings[j],i),n,['181B1F','191C21','1E2125','25282C'][Math.min(j,rings.length-j-1)]);
  }
  for(let j=1;j<rings.length;j++)for(let i=0;i<48;i++){
    tread(j-1,i);tread(j-1,i+1);tread(j,i+1);
    tread(j-1,i);tread(j,i+1);tread(j,i);
  }
  for(const side of [-1,1]){
    const x=side*w/2;
    for(let i=0;i<48;i++){
      m.quad(pt(x,.84,i),pt(x,.84,i+1),pt(x,.48,i+1),pt(x,.48,i),'24272C',[side,0,0]);
      m.quad(pt(x+side*.005,.72,i),pt(x+side*.005,.72,i+1),pt(x+side*.005,.689,i+1),pt(x+side*.005,.689,i),'D3AB4D',[side,0,0]);
    }
    m.tube([x-side*.020,0,0],[x-side*.004,0,0],r*.59,'242931',24);
    m.tube([x-side*.011,0,0],[x+side*.007,0,0],r*.51,'0A0E14',24);
    for(let p=0;p<12;p++){
      const a=p*Math.PI/6;
      const y=Math.cos(a)*r*.56,z=Math.sin(a)*r*.56;
      m.tube([x+side*.009,y,z],[x+side*.011,y,z],.009,'8D949F',5);
    }
    // Wrap lettering onto the sidewall, entirely inside the outer shoulder.
    const first=m.data.length;
    sign(m,'PIRELLI',[0,0,0],[1,0,0],[0,1,0],.0061,'E8C85C');
    for(let i=first;i<m.data.length;i+=10){
      const angle=m.data[i]/(r*.766);
      const radius=r*.766+m.data[i+1];
      m.data[i]=x+side*.003;
      m.data[i+1]=Math.cos(angle)*radius;
      m.data[i+2]=-side*Math.sin(angle)*radius;
      m.data[i+3]=side;m.data[i+4]=0;m.data[i+5]=0;
    }
    m.tube([x,0,0],[x+side*.011,0,0],r*.151,'A0A3A6',10);
    for(let p=0;p<9;p++)m.tube([x+side*.005,0,0],pt(x+side*.009,.46,p*48/9),.017,'535B63',4);
  }
  return m;
}
function ribbon(m,track,s0,s1,lo,hi,y,color,step=3,loY=y,hiY=y){
  const pt=(s,l,h)=>{const p=track.at(s,l);return [p.x,h+track.heightAt(p.x,p.z),p.z];};
  const n=Math.ceil((s1-s0)/step);
  for(let i=0;i<n;i++){
    const a=mix(s0,s1,i/n),b=mix(s0,s1,(i+1)/n);
    if(lo<hi)m.quad(pt(a,lo,loY),pt(a,hi,hiY),pt(b,hi,hiY),pt(b,lo,loY),color);
    else m.quad(pt(a,hi,hiY),pt(a,lo,loY),pt(b,lo,loY),pt(b,hi,hiY),color);
  }
}
function gridLights(){
  const off=new Mesh();
  off.box(0,8.83,-23,25.41,1.55,.8,'17202A');
  off.box(0,9.61,-23,25.41,.075,.84,'ADB4BF');
  off.box(0,8.05,-23,25.41,.081,.87,'C72236');
  sign(off,'GRAND PRIX',[0,8.75,-22.58],[1,0,0],[0,1,0],.15,'F7F8FA');
  for(const side of [-1,1]){
    for(let col=0;col<8;col++)for(let row=0;row<3;row++){
      if((row+col)%2===0)off.box(side*(6.49+.455*col),8.834+(row-1)*.448,-22.587,.455,.448,.033,'CDD5DF');
    }
  }
  off.box(0,8,-23,24.3,.47,.59,'303642');
  off.box(0,7.71,-23,24.3,.13,.60,'181C22');
  for(const x of [-12.55,12.55]){
    off.box(x,4,-23,.35,8,.35,'B7BDC8');
    off.box(x,6.9,-23,.68,.19,.73,'333A47');
  }
  for(let i=0;i<5;i++){
    const x=(i-2)*.73;
    off.box(x,7.5,-22.9,.62,1.09,.51,'151820');
    for(const y of [7.33,7.71]){
      off.tube([x,y,-22.62],[x,y,-22.58],.132,'59262B',12);
    }
  }
  return {off};
}
function crowdBlock(m,x,y,z,w,h,d,c,side){
  const a=x-side*w/2,b=x+side*w/2,lo=y-h/2,hi=y+h/2,front=z-d/2,back=z+d/2;
  m.quad([a,lo,front],[a,lo,back],[a,hi,back],[a,hi,front],c,[-side,0,0]);
  m.quad([a,hi,front],[a,hi,back],[b,hi,back],[b,hi,front],c,[0,1,0]);
  m.quad([a,lo,back],[b,lo,back],[b,hi,back],[a,hi,back],c,[0,0,1]);
  m.quad([b,lo,front],[a,lo,front],[a,hi,front],[b,hi,front],c,[0,0,-1]);
}
function stand(m,x,z,facing,length,rows,seed,detail) {
  const r=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const local=(d)=>x+facing*d;
  const roof=rows*.47+5.9;
  m.box(local(7),.57,z,14,1.14,length,'7C838A');
  m.box(local(14),roof*.43,z,.62,roof*.86,length,'5D6875');
  for(let i=0;i<rows;i++){
    const depth=i*.86+1.2, y=i*.47+1.21;
    m.box(local(depth),y-.18,z,1.03,.43,length,'969DA5');
    for(let k=1;k<length-1;k+=detail==='high'?.69:.91){
      const zz=z-length/2+k;
      if(Math.abs(mod(k+2,15)-2)<.91)continue;
      const seat=['788B9C','A6B6C4','435C74','244667','CFD5DA'][Math.floor(r()*5)];
      if(r()>.10)crowdBlock(m,local(depth+.11),y+.10,zz,.29,.26,.42,seat,facing);
      if(r()>(detail==='low'?.39:.74))continue;
      const shirt=['B92733','D5C8B1','364554','FAE8D0','39758A','3E4F78','D29F52','333A48'][Math.floor(r()*8)];
      const skin=['B4846A','D7AB8A','885F54','E0BB9D'][Math.floor(r()*4)];
      const hh=.22+r()*.15, dx=local(depth-.09);
      crowdBlock(m,dx,y+hh*.5+.18,zz,.26,hh,.29,shirt,facing);
      crowdBlock(m,dx,y+hh+.25,zz,.155,.158,.161,skin,facing);
      crowdBlock(m,dx,y+hh+.339,zz,.165,.055,.172,k%3<1?shirt:'352C2B',facing);
      if(detail!=='low'&&Math.floor(k*3+i)%3!==0){
        for(const arm of [-1,1]){
          const joint=y+hh+.094;
          const point=(hand,dz)=>[dx-facing*(.125+.104*hand),joint+.051*hand,zz+arm*(.113+.122*hand)+dz];
          for(const [hand,dz] of [[0,-.034],[1,-.034],[1,.034],[0,-.034],[1,.034],[0,.034]]){
            m.mat=9+hand;
            m.vertex(point(hand,dz),[-facing,0,0],skin);
          }
        }
        m.mat=0;
      }
    }
  }
  const ends=[z-length/2+.42,z+length/2-.42];
  for(const e of ends){
    for(let i=0;i<rows;i++)m.box(local(i*.86+1.3),i*.47*.5+.53,e,1.13,i*.47+.93,.36,'BBC0C4');
    m.tube([local(1),2.04,e],[local(rows*.86+.8),rows*.47+1.98,e],.055,'D5DADF',5);
  }
  for(let zz=z-length/2+2;zz<z+length/2;zz+=13){
    m.box(local(13.7),roof*.51,zz,.31,roof*1.00,.33,'454E5C');
    m.tube([local(13.8),roof-.65,zz],[local(.2),roof-1.45,zz],.15,'697381',5);
    m.tube([local(13.8),roof-2.4,zz],[local(8),roof-1.1,zz],.09,'6D7787',5);
  }
  const xa=local(-.9),xb=local(14.8),za=z-length/2-.6,zb=z+length/2+.6;
  m.quad([xa,roof-1.41,za],[xb,roof,za],[xb,roof,zb],[xa,roof-1.41,zb],'4C596B',[0,1,0]);
  m.box(xa,roof-1.53,z,.54,.51,length+1.3,'E7E5DD');
  m.box(xa-facing*.28,roof-1.67,z,.044,.084,length+1.3,'8F2431');
  m.box(local(13.4),roof-.01,z,.50,.19,length+1.32,'647581');
  for(let zz=za+1.8;zz<zb;zz+=3.05){
    m.tube([xa,roof-1.40,zz],[xb,roof+.020,zz],.042,'78848B',5);
  }
  for(let zz=za+4.5;zz<zb-2;zz+=13){
    const brace=[local(13.7),roof-2.57,zz];
    m.tube(brace,[local(1.4),roof-1.40,zz],.062,'9BA5AD',6);
    m.tube([local(10),roof-1.14,zz],[local(6),roof-1.83,zz],.063,'8995A1',6);
    m.tube([local(4.2),roof-1.38,zz],[local(6),roof-1.83,zz],.060,'8995A1',6);
  }
  m.box(local(1.1),.64,z,2.16,.16,length+.4,'9F9E96');
  m.box(local(1.06),.515,z,2.25,.08,length+.4,'4F5864');
  m.box(local(.45),1.69,z,.10,.075,length,'D4DDE5');
  for(let zz=z-length/2;zz<=z+length/2;zz+=4)m.box(local(.45),1.44,zz,.075,.66,.06,'9DA7B1');
}
// Render the distant landscape around the eye, independent of camera translation.
function horizonMesh(){
  const m=new Mesh();
  m.mat=-1;
  for(let i=0;i<96;i++){
    for(const [j,h] of [[i,0],[i,1],[i+1,1],[i,0],[i+1,1],[i+1,0]]){
      const a=j*Math.PI/48;
      m.vertex([960*Math.sin(a),960*(.885-h)*1.07,-960*Math.cos(a)],[0,1,0],[j/48+.29,h,0]);
    }
  }
  return m;
}
// Keep the same silhouette and wing decals in the distance with a smaller mesh.
function distantCar(team,driver){
  const m=new Mesh(),paint=team[2],trim=team[3],carbon='171A1E';
  m.mat=2;
  m.loft([[-2.58,.14,.285,.081],[-.64,.35,.468,.266],[.64,.396,.55,.41],[1.89,.17,.469,.108]],paint,10);
  m.loft([[-.45,.715,.43,.177],[.34,.764,.413,.204],[1.32,.443,.252,.126]],paint,10);
  m.box(0,.159,.38,1.49,.097,3.29,carbon);
  m.box(0,.208,-2.33,1.89,.103,.396,paint);
  m.box(0,1.068,2.032,1.47,.231,.291,team[5]==='ferrari'?paint:carbon);
  m.box(0,1.182,2.05,1.51,.026,.293,trim);
  decal(m,global.ApexCore.DRIVERS.indexOf(driver),1,[0,1.063,2.182],[1.32,0,0],[0,-.21,0]);
  m.box(0,.725,1.892,.124,.513,.22,carbon);
  m.box(0,.357,2.047,.16,.106,.133,'E52B3A');
  m.loft([[-.068,.11,.961,.14],[.135,.16,1.01,.15],[.28,.06,.96,.11]],driver[3],8);
  m.tube([0,.821,.574],[0,1.218,.574],.107,paint,7);
  for(const side of [-1,1]){
    m.box(side*.72,.94,2.04,.049,.52,.42,paint);
    for(const z of [-1.52,1.35]){
      const width=z<0?.155:.207;
      m.tube([side*.28,.38,z],[side*.8,.38,z],.035,carbon,5);
      m.tube([side*.82-width,.367,z],[side*.82+width,.367,z],.367,'15191D',12);
    }
  }
  return m;
}
function cornerFurniture(m,track){
  const edge=track.spec.width/2;
  for(const side of [-1,1]){
    // Trackside catch fencing follows the outside of the turn and its exit.
    const at=(s,h)=>{
      const p=track.at(s,side*(edge+6.77));
      return [p.x,track.heightAt(p.x,p.z)+h,p.z];
    };
    for(let s=0;s<track.length;s+=6){
      const curve=track.bend(s-12,32);
      if(curve*side<.0036&&!(s<170||s>track.length-166))continue;
      const low=at(s,.78),high=at(s,3.43);
      m.tube(low,high,.042,'69717B',5);
      m.tube(high,at(s+6,3.43),.033,'858D95',5);
      m.tube(at(s,1.72),at(s+6,1.72),.022,'6F767A',4);
    }
    for(let s=0;s<track.length;s+=10){
      if(track.bend(s,24)*side<.009||track.bend(s-10,24)*side>=.009)continue;
      for(let j=0;j<4;j++){
        const p=track.at(s+17+j*8.4,side*(edge+5.53));
        const y=track.heightAt(p.x,p.z)+1.04;
        const yaw=p.yaw-side*.68;
        m.box(p.x,y,p.z,1.94,1.16,.087,'161D26',yaw);
        const face=(x,h)=>[p.x+x*Math.cos(yaw)+.052*Math.sin(yaw),y+h,p.z-x*Math.sin(yaw)+.052*Math.cos(yaw)];
        for(const x of [-.38,.38]){
          for(const h of [-.44,.44]){
            m.quad(face(x+side*.32,h),face(x,h),face(x-side*.37,0),face(x-side*.05,0),'F5F4E7',[0,1,0]);
          }
        }
      }
      s+=95;
    }
  }
}

function environment(track,index,detail) {
  const m=new Mesh();
  const road=track.spec.width/2;
  const closed=(lo,hi,y,c,step=3)=>ribbon(m,track,0,track.length,lo,hi,y,c,step);
  m.mat=4;
  const grass=['526657','707357','546355'][index%3];
  m.quad([-1700,-1.13,-1700],[-1700,-1.13,1700],[1700,-1.13,1700],[1700,-1.13,-1700],grass,[0,1,0]);
  const ground=(x,z)=>[x,track.heightAt(x,z)-.18,z];
  for(let x=-335;x<920;x+=11)for(let z=-680;z<620;z+=11){
    m.quad(ground(x,z),ground(x,z+11),ground(x+11,z+11),ground(x+11,z),grass);
  }
  for(const side of [-1,1]){
    const a=side*(road+.65),b=side*(road+6.7);
    closed(Math.min(a,b),Math.max(a,b),-.002,['5A6F51','766E50','586E59'][index%3],4);
  }
  // Follow the crown of the terrain across the road, including off-camber turns.
  const strips=detail==='low'?4:8;
  const offset=i=>(road+.53)*(2*i/strips-1);
  m.mat=1;
  for(let i=0;i<strips;i++)closed(offset(i),offset(i+1),.014,'17191C',2);
  // Arc-length matched tyre wear fades into the road at both edges.
  m.mat=1;
  const samples=Math.ceil(track.length/2);
  for(const side of [-1,1]){
    function wearPoint(i,offset){
      const distance=i*track.length/samples;
      const racingLine=clamp(-track.bend(distance-10,20)*205,-4,4);
      const p=track.at(distance,racingLine+side*.87+offset);
      return [p.x,track.heightAt(p.x,p.z)+.021,p.z];
    }
    for(let i=0;i<samples;i++){
      for(const [lo,hi,color] of [[-.46,-.21,'17191D'],[-.21,.21,'13161A'],[.21,.46,'17191D']]){
        m.quad(wearPoint(i,lo),wearPoint(i,hi),wearPoint(i+1,hi),wearPoint(i+1,lo),color);
      }
    }
  }
  m.mat=0;
  // Distance boards before the principal braking zones.
  for(let s=0;s<track.length;s+=10){
    if(Math.abs(track.bend(s,22))<.010||Math.abs(track.bend(s-10,22))>=.010)continue;
    if(s<180||s>track.length-80)continue;
    const outside=Math.sign(track.bend(s,22));
    for(const distance of [100,50]){
      const p=track.at(s-distance,outside*(road+3.4));
      const h=track.heightAt(p.x,p.z);
      m.box(p.x,h+.59,p.z,2.28,1.11,.13,'E6E8EB',p.yaw);
      sign(m,String(distance),[p.x-p.tx*.082,h+.53,p.z-p.tz*.082],[-p.tz,0,p.tx],[0,1,0],.104,'111823');
    }
    s+=130;
  }
  m.mat=0;
  for(const e of [-1,1]){
    closed(Math.min(e*(road-.24),e*road),Math.max(e*(road-.24),e*road),.039,'FFFFFF',1.45);
    closed(Math.min(e*(road+5.6),e*(road+6.28)),Math.max(e*(road+5.6),e*(road+6.28)),.032,'646B72');
    closed(Math.min(e*(road+6.47),e*(road+6.76)),Math.max(e*(road+6.47),e*(road+6.76)),.04,'333D44');
    closed(Math.min(e*(road+6.49),e*(road+6.72)),Math.max(e*(road+6.49),e*(road+6.72)),.56,'A4ADB6');
    closed(Math.min(e*(road+6.47),e*(road+6.74)),Math.max(e*(road+6.47),e*(road+6.74)),.82,'DDE2E5');
    const wall=e*(road+6.58);
    for(let s=0;s<track.length;s+=3) {
      const a=track.at(s,wall),b=track.at(Math.min(s+3,track.length),wall);
      for(const [lo,hi,color] of [[.14,.56,'82919E'],[.56,.78,'9CAAB5']]){
        const ah=track.heightAt(a.x,a.z), bh=track.heightAt(b.x,b.z);
        m.quad([a.x,ah+lo,a.z],[b.x,bh+lo,b.z],[b.x,bh+hi,b.z],[a.x,ah+hi,a.z],color,[a.tz*e,0,-a.tx*e]);
      }
    }
    const count=Math.floor(track.length/1.25),ds=track.length/count;
    for(let i=0;i<count;i++){
      const s=i*ds, cv=Math.abs(track.bend(s,12));
      if(cv>.0024 || (s>25&&s<65)){
        const kerb=i%2?'E9E7DF':'C71933';
        const crown=e*(road+.76);
        const inside=e*(road+.02),outside=e*(road+1.03);
        ribbon(m,track,s,s+ds,inside,crown,.03,kerb,1.4,.031,.074);
        ribbon(m,track,s,s+ds,crown,outside,.03,tint(kerb,.78),1.4,.074,.025);
        if(cv>.005&&e*track.bend(s,12)>0){
          const apron=e*(road+4.92);
          ribbon(m,track,s,s+ds,Math.min(outside,apron),Math.max(outside,apron),.009,'39776D',1.4);
        }
        const strip=e*(road+1.22);
        ribbon(m,track,s,s+ds,Math.min(e*(road+1.03),strip),Math.max(e*(road+1.03),strip),.021,'6D746B',1.4);
      }
      if(i%9===0){
        const p=track.at(s,e*(road+6.60));
        m.box(p.x,track.heightAt(p.x,p.z)+.47,p.z,.12,1.03,.15,'777F89',p.yaw);
      }
    }
  }
  cornerFurniture(m,track);
  // Layered, sunlit conifers beyond the catch fence along the hillside.
  if(index>=3){
    m.mat=4;
    for(let s=225;s<track.length-215;s+=index===3?5:10)for(const side of [-1,1]){
      const p=track.at(s,side*(road+13+6*Math.sin(s*2.37)));
      const h=track.heightAt(p.x,p.z),sz=6+2.7*Math.sin(s*4.47+side);
      const near=track.ring.some((q,i)=>i%4===0&&(q.x-p.x)**2+(q.z-p.z)**2<19**2);
      if(near||p.x<62&&p.z>-190)continue;
      m.tube([p.x,h-.4,p.z],[p.x,h+3,p.z],.19,'514638',5);
      for(let k=0;k<3;k++)m.tube([p.x,h+1+k*sz*.23,p.z],[p.x,h+sz*(.65+.21*k),p.z],sz*(.33-.055*k),['214638','305638','3B6040'][k],7,.055);
    }
    m.mat=0;
  }
  const line=track.at(0);
  for(let j=0;j<24;j++)for(let k=0;k<2;k++){
    const width=(track.spec.width-.45)/24;
    if((j+k)%2===0)m.box(line.x-(track.spec.width-.45)/2+(j+.5)*width,.025,line.z+(k-.5)*.47,width,.012,.47,'F0F1EE',line.yaw);
  }
  for(let i=0;i<global.ApexCore.DRIVERS.length;i++){
    const p=track.at(-12-i*8,(i%2===0?-1:1)*3.35);
    m.box(p.x,.017,p.z-2.94,2.7,.008,.10,'BABDC0');
    m.box(p.x-1.30,.017,p.z-2.55,.10,.008,.80,'BABDC0');
    m.box(p.x+1.30,.017,p.z-2.55,.10,.008,.80,'BABDC0');
  }
  for(const side of [-1,1]){
    const x=side*(road+16.7);
    stand(m,x,144,side,side>0?67:84,11,side+247,detail);
    stand(m,x,35,side,side>0?74:88,12,side+561,detail);
    if(side<0)stand(m,x,-65,side,83,12,425,detail);
  }
  const labels=['F1 PADDOCK','PIRELLI','PETRONAS','MCLAREN','FERRARI','RED BULL'];
  const colors=['253141','C33131','23766D','AF541B','9B1527','203352'];
  for(let i=0;i<27;i++)for(const side of [-1,1]){
    const s=198-i*12.5, p=track.at(s,side*(road+6.31));
    const base=track.heightAt(p.x,p.z);
    m.box(p.x,base+.78,p.z,.14,1.05,8.15,colors[i%6],p.yaw);
    const inward=[p.tz*side,0,-p.tx*side],right=[-p.tx*side,0,-p.tz*side];
    sign(m,labels[i%6],[p.x+inward[0]*.075,base+.78,p.z+inward[2]*.075],right,[0,1,0],.105,'F1F2F1');
  }
  // Pit lane and the garage facade are arranged parallel to the main straight.
  const px=road+30;
  m.box(px-7.1,.013,-102,12,.028,154,'30353D');
  m.box(px-12.9,.035,-102,.16,.013,154,'EAEAE6');
  m.box(px-3.9,2.43,-103,4.6,4.86,142,'526070');
  m.box(px-3.4,5.14,-103,8.2,.38,144,'B8BEC5');
  m.box(px-6.0,5.5,-103,1.0,.22,144,'992A35');
  m.box(px+2.1,4.4,-103,12,8.8,146,'6F7C8A');
  m.box(px-2.35,7.02,-103,.25,2.42,144,'394E64');
  for(let i=0;i<13;i++){
    const z=-169+i*11;
    m.box(px-6.24,1.73,z,.09,3.17,8.7,'252C36');
    m.box(px-7.34,4.57,z,3.21,.21,10.15,'A2A9AD');
    m.box(px-8.89,4.42,z,.13,.15,9.2,'EEE9DE');
    for(const side of [-1,1]){
      m.box(px-6.56,1.68,z+side*4.44,.52,3.34,.18,'B6BBC3');
      m.box(px-6.6,.52,z+side*4.27,.64,1.02,.16,colors[i%6]);
    }
    for(let k=0;k<5;k++)m.box(px-6.29,.67+k*.49,z,.06,.039,8.68,'3F4957');
    m.box(px-6.35,3.62,z,.14,.57,9.35,colors[i%6]);
    sign(m,labels[i%6],[px-6.43,3.56,z],[0,0,1],[0,1,0],.063,'FFFFFF');
    m.box(px-2.56,6.96,z-4.9,.15,2.7,.14,'BAC0C5');
    m.box(px-2.51,7.09,z,.12,.09,10.82,'A0A9B4');
  }
  for(let i=0;i<5;i++){
    m.box(px+18,3.6,-178+i*27,15,7.2,22,i%2?'8E959A':'AAB0B4');
    m.box(px+18,5.26,-178+i*27,15.2,1.17,18,'485C70');
    m.box(px+18,7.35,-178+i*27,15.7,.32,22.6,'D0D2D1');
  }
  // Victory rostrum and three individual podium steps.
  const podX=road+13.4,podZ=88.0;
  m.box(podX,.40,podZ,9.3,.81,16,'555E69');
  m.box(podX+3.8,3.30,podZ,.44,5.8,16,'232C3D');
  m.box(podX+3.51,5.78,podZ,.15,.13,16,'D53947');
  sign(m,'PODIUM',[podX+3.25,4.55,podZ],[0,0,1],[0,1,0],.34,'F3F4F5');
  for(const [j,height] of [[0,2.15],[-1,1.70],[1,1.33]]){
    m.box(podX-1, .80+height/2,podZ+j*3.25,3.55,height,3.17,j===0?'BA2F3D':'E0E3E5');
    sign(m,j===0?'1':j<0?'2':'3',[podX-2.82,1.18,podZ+j*3.25],[0,0,1],[0,1,0],.14,j===0?'FFFFFF':'263246');
  }
  for(const side of [-1,1])for(let i=0;i<10;i++){
    const z=208-i*47,x=side*(road+10.5);
    if(side>0&&i===5)continue;
    m.tube([x,0,z],[x,15.4,z],.095,'8895A2',6,.069);
    m.box(x,15.45,z,1.48,.13,.45,'59687A',side*.28);
    m.box(x,15.38,z,1.39,.05,.41,'E7E7E0',side*.28);
  }
  const {off}=gridLights();
  const rest=off.data;
  const start=track.at(23);
  for(let i=0;i<rest.length;i+=10){
    // Gantry mesh is built at z=-23; translate onto the straight.
    rest[i]+=start.x;rest[i+2]+=start.z+23;
  }
  for(const value of rest)m.data.push(value);
  return m;
}
function shadowModel(){
  const m=new Mesh();m.mat=3;
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
    m.tri([0,0,0],[Math.cos(a),0,Math.sin(a)],[Math.cos(b),0,Math.sin(b)],'080B10',[0,1,0]);
  }return m;
}
function puffModel(){
  const m=new Mesh();m.mat=3;
  m.loft([[-.65,.05,0,.05],[-.37,.69,.02,.30],[0,1,0,.42],[.41,.67,0,.31],[.65,.04,0,.03]],'A6B1B8',10);
  return m;
}
global.ApexRender={Renderer,Mesh,sign,transform,mul,carModel,distantCar,horizonMesh,helmetModel,steeringWheel,windscreen,wheelModel,environment,shadowModel,puffModel,gridLights,hex};
})(globalThis);



