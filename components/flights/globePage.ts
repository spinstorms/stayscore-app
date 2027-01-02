/**
 * The page that draws the turning globe on Android (2 Jan 2027). Google's map is flat there and cannot go far enough out on a phone to show both
 * ends of a long route, so the phone's graphics chip draws NASA's picture of the Earth, every route as a smooth line, and our white plates on top.
 * Nothing is loaded from the internet. `G(data)` is called from SpinGlobe.
 */
export const globePage = (earth: string) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>
html,body{margin:0;height:100%;background:#000;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;font-family:sans-serif}
canvas{position:fixed;inset:0;width:100%;height:100%;opacity:0;transition:opacity .45s}
#p{position:fixed;inset:0;overflow:hidden}
.a{position:absolute;left:0;top:0;display:flex;align-items:center;gap:5px;height:30px;padding:0 9px 0 6px;border-radius:10px;background:#fff;color:#1B1A17;font-size:14px;font-weight:900;letter-spacing:-.2px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.35);animation:in .22s ease-out;will-change:transform}
.a:after{content:'';position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top:7px solid #fff}
.a i{font-style:normal;font-size:16px;line-height:1}
.a b{background:#1B1A17;color:#fff;border-radius:7px;padding:3px 5px;font-size:12.5px;margin-right:-4px}
.a.s{background:#E8501A;color:#fff;z-index:9}.a.s:after{border-top-color:#E8501A}
@keyframes in{from{opacity:0}to{opacity:1}}
</style></head><body><canvas id="c"></canvas><div id="p"></div><script>
var say=function(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o))}catch(e){}};
(function(){
var cv=document.getElementById('c'),box=document.getElementById('p'),gl=cv.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});
if(!gl){say({k:'no'});return}
cv.addEventListener('webglcontextlost',function(){say({k:'lost'})});
var R=Math.PI/180,D=null,W=0,H=0,dpr=1,face={lat:24,lng:50},zoom=1,key=null,dirty=true,spin=null,turn=null,shown={},nextPick=0;
function prog(v,f){var p=gl.createProgram();[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]].forEach(function(s){var o=gl.createShader(s[0]);gl.shaderSource(o,'#version 300 es\\nprecision highp float;\\n'+s[1]);gl.compileShader(o);gl.attachShader(p,o)});gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('globe');return p}
var PE,PL,PD;
try{
PE=prog('const vec2 q[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));void main(){gl_Position=vec4(q[gl_VertexID],0,1);}',
'uniform vec2 c;uniform float r,lod;uniform mat3 m;uniform sampler2D t;out vec4 o;void main(){vec2 p=(gl_FragCoord.xy-c)/r;float d=length(p),e=1./r;vec3 air=vec3(.25,.52,1.);'+
'vec3 sky=air*(.42*exp(-max(d-1.,0.)*26.)+.1*exp(-max(d-1.,0.)*7.));if(d>1.+e){o=vec4(sky,1);return;}'+
'float z=sqrt(max(0.,1.-d*d));vec3 w=vec3(p,z)*m;vec2 uv=vec2(atan(w.y,w.x)/6.2831853+.5,.5-asin(clamp(w.z,-1.,1.))/3.1415927);'+
'vec3 k=textureLod(t,uv,lod).rgb;k=k*.88*mix(.55,1.,smoothstep(0.,.75,z));k=mix(k,air,.5*pow(1.-z,3.2));o=vec4(mix(sky,k,smoothstep(1.+e,1.-e,d)),1);}');
PL=prog('layout(location=0)in vec3 P;layout(location=1)in vec3 T;layout(location=2)in float s;layout(location=3)in vec3 k;uniform mat3 m;uniform vec2 c,v;uniform float r,w;out vec3 K;out float z,S;void main(){vec3 q=m*P;vec2 t=(m*T).xy;float l=length(t);vec2 n=l>1e-5?vec2(-t.y,t.x)/l:vec2(0.,1.);vec2 g=c+q.xy*r*1.001+n*s*(w*.5+1.);gl_Position=vec4(g/v*2.-1.,0,1);K=k;z=q.z;S=s*(w*.5+1.);}',
'in vec3 K;in float z,S;uniform float w,a,y;out vec4 o;void main(){if(z<0.)discard;vec3 E=dot(K,vec3(.3,.59,.11))>.62?vec3(.04,.13,.2):vec3(1);o=vec4(y>.5?E:K,a*(1.-smoothstep(w*.5-.6,w*.5+.6,abs(S)))*smoothstep(0.,.12,z));}');
PD=prog('layout(location=0)in vec3 P;uniform mat3 m;uniform vec2 c,v;uniform float r,w;out float z;void main(){vec3 q=m*P;z=q.z;gl_Position=vec4((c+q.xy*r)/v*2.-1.,0,1);gl_PointSize=w;}',
'in float z;uniform float w;out vec4 o;void main(){if(z<0.)discard;float d=length(gl_PointCoord-.5)*w;float e=w*.5;o=vec4(mix(vec3(1),vec3(.04,.23,.36),smoothstep(e*.6,e*.6+1.,d)),1.-smoothstep(e-1.,e,d));}');
}catch(e){say({k:'no'});return}
var U={};function u(p,n){var k=(p===PE?'e':p===PL?'l':'d')+n;return k in U?U[k]:(U[k]=gl.getUniformLocation(p,n))}
var VE=gl.createVertexArray(),VL=gl.createVertexArray(),BL=gl.createBuffer(),IL=gl.createBuffer(),nL=0,VD=gl.createVertexArray(),BD=gl.createBuffer(),nD=0;
gl.bindVertexArray(VL);gl.bindBuffer(gl.ARRAY_BUFFER,BL);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,IL);[[0,3,0],[1,3,12],[2,1,24],[3,3,28]].forEach(function(x){gl.enableVertexAttribArray(x[0]);gl.vertexAttribPointer(x[0],x[1],gl.FLOAT,false,40,x[2])});
gl.bindVertexArray(VD);gl.bindBuffer(gl.ARRAY_BUFFER,BD);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);gl.bindVertexArray(null);
gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
var TX=gl.createTexture(),ready=false,im=new Image();
im.onload=function(){var big=gl.getParameter(gl.MAX_TEXTURE_SIZE),s=im;if(big<4096){s=document.createElement('canvas');s.width=2048;s.height=1024;s.getContext('2d').drawImage(im,0,0,2048,1024)}
gl.bindTexture(gl.TEXTURE_2D,TX);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,s);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);im=null;ready=true;dirty=true};
im.onerror=function(){say({k:'no'})};
im.src='data:image/jpeg;base64,${earth}';
function vec(la,lo){la*=R;lo*=R;var k=Math.cos(la);return[k*Math.cos(lo),k*Math.sin(lo),Math.sin(la)]}
function lines(){
var v=D.pins.map(function(p){return vec(p[1],p[2])}),f=[],ix=[],n=0;
D.ways.forEach(function(w){var A=v[w[0]],B=v[w[1]],C=D.colors[w[2]];if(!A||!B)return;var dot=Math.max(-1,Math.min(1,A[0]*B[0]+A[1]*B[1]+A[2]*B[2])),an=Math.acos(dot);if(an<1e-4||an>3.14)return;
var N=[A[1]*B[2]-A[2]*B[1],A[2]*B[0]-A[0]*B[2],A[0]*B[1]-A[1]*B[0]],l=Math.hypot(N[0],N[1],N[2]);N=[N[0]/l,N[1]/l,N[2]/l];var s=Math.max(2,Math.ceil(an/R/4)),si=Math.sin(an);
for(var i=0;i<=s;i++){var a=Math.sin(an*(1-i/s))/si,b=Math.sin(an*i/s)/si,P=[A[0]*a+B[0]*b,A[1]*a+B[1]*b,A[2]*a+B[2]*b],T=[N[1]*P[2]-N[2]*P[1],N[2]*P[0]-N[0]*P[2],N[0]*P[1]-N[1]*P[0]];
[1,-1].forEach(function(q){f.push(P[0],P[1],P[2],T[0],T[1],T[2],q,C[0],C[1],C[2])});if(i<s)ix.push(n,n+1,n+2,n+1,n+3,n+2);n+=2}});
gl.bindVertexArray(VL);gl.bindBuffer(gl.ARRAY_BUFFER,BL);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(f),gl.STATIC_DRAW);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(ix),gl.STATIC_DRAW);nL=ix.length;
var d=[];for(var i=v.length-1;i>=0;i--)d.push(v[i][0],v[i][1],v[i][2]);gl.bindVertexArray(VD);gl.bindBuffer(gl.ARRAY_BUFFER,BD);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(d),gl.STATIC_DRAW);nD=v.length;gl.bindVertexArray(null)}
function mat(){var a=face.lat*R,b=face.lng*R,sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b);return[[-sb,cb,0],[-sa*cb,-sa*sb,ca],[ca*cb,ca*sb,sa]]}
function room(){var q=D.pad,l=q.l,r=W-q.r,t=q.t,b=H-q.b;if(D.still)return{x:W/2,y:H*.64,r:Math.max(W*.42,H*.62)};var w=Math.max(120,r-l),h=Math.max(120,b-t);return{x:(l+r)/2,y:(t+b)/2,r:Math.min(w*.47,h*.46)}}
function at(M,p,G,r){var v=vec(p[1],p[2]),z=M[2][0]*v[0]+M[2][1]*v[1]+M[2][2]*v[2];return{x:G.x+r*(M[0][0]*v[0]+M[0][1]*v[1]+M[0][2]*v[2]),y:G.y-r*(M[1][0]*v[0]+M[1][1]*v[1]+M[1][2]*v[2]),z:z}}
function opened(z){if(!z||z<=1)return 1;var q=D.pad,g=room();return Math.max(z,Math.min(2.15,Math.max(W-q.l-q.r,H-q.t-q.b)*.53/g.r))}
function near(){return zoom>=2.2}
function wide(p){return 40+p[0].length*9+(p[4]&&(near()||p[0]===D.picked)?p[4].length*7.5+12:0)}
function plates(M,G,r){
var now=performance.now(),two=D.pins.length===2;
if(now>=nextPick){nextPick=now+(spin||turn||touch.size?260:0);var put=[],keep={},q=D.pad;
var l=D.pins.map(function(p,i){return[p,i]});if(D.picked)l.sort(function(a,b){return(b[0][0]===D.picked)-(a[0][0]===D.picked)});
for(var i=0;i<l.length&&put.length<40;i++){var p=l[i][0],o=at(M,p,G,r);if(o.z<(two?0:.22))continue;var w=wide(p)/2+5;if(!two&&p[0]!==D.picked&&(o.x-w<q.l-4||o.x+w>W-q.r+4||o.y<q.t+38||(!D.still&&o.y<136&&o.x-w<72)||o.y>H-q.b))continue;
if(put.some(function(a){return Math.abs(a.x-o.x)<a.w+w&&Math.abs(a.y-o.y)<(two?30:40)}))continue;put.push({x:o.x,y:o.y,w:w});keep[p[0]]=p}
for(var c in shown)if(!keep[c]){shown[c].remove();delete shown[c]}
for(var c in keep)if(!shown[c])make(keep[c])}
for(var c in shown){var e=shown[c],p=e.p,o=at(M,p,G,r),s=c===D.picked,far=p[4]&&(near()||s)?p[4]:'';if(e.far!==far||e.sel!==s){e.far=far;e.sel=s;e.b.textContent=far;e.b.style.display=far?'':'none';e.className=s?'a s':'a';e.w=e.offsetWidth}
var w=e.w/2,x=two?Math.max(w+6+D.pad.l,Math.min(W-D.pad.r-w-6,o.x)):o.x,y=o.y-40;if(two)y=Math.max(D.pad.t,y);e.style.transform='translate('+(x-w).toFixed(1)+'px,'+y.toFixed(1)+'px)';e.style.visibility=o.z<0?'hidden':''}}
function make(p){var e=document.createElement('div'),f=document.createElement('i'),n=document.createElement('span'),b=document.createElement('b');f.textContent=p[3];n.textContent=p[0];e.append(f,n,b);e.p=p;e.b=b;e.far=null;e.className='a';if(!D.still){e.setAttribute('role','button');e.setAttribute('aria-label',p[0])}
e.addEventListener('click',function(){if(!moved&&!D.still)say({k:'tap',code:p[0]})});box.appendChild(e);shown[p[0]]=e}
function draw(){
var M=mat(),G=room(),r=G.r*zoom,m=[M[0][0],M[1][0],M[2][0],M[0][1],M[1][1],M[2][1],M[0][2],M[1][2],M[2][2]],c=[G.x*dpr,(H-G.y)*dpr],v=[W*dpr,H*dpr],many=D.ways.length;
gl.viewport(0,0,cv.width,cv.height);gl.useProgram(PE);gl.bindVertexArray(VE);gl.uniform2fv(u(PE,'c'),c);gl.uniform1f(u(PE,'r'),r*dpr);gl.uniform1f(u(PE,'lod'),Math.max(0,Math.log2(4096/(6.2831853*r*dpr))));gl.uniformMatrix3fv(u(PE,'m'),false,m);gl.bindTexture(gl.TEXTURE_2D,TX);gl.drawArrays(gl.TRIANGLES,0,3);
var lit=many<=60,wid=(many>1500?.8:many>400?1.05:many>150?2:many>1?2.3:3.4)*(zoom>2?1.3:1),al=many>1500?.5:many>400?.75:1;
if(nL){gl.useProgram(PL);gl.bindVertexArray(VL);gl.uniformMatrix3fv(u(PL,'m'),false,m);gl.uniform2fv(u(PL,'c'),c);gl.uniform2fv(u(PL,'v'),v);gl.uniform1f(u(PL,'r'),r*dpr);
(lit?[[wid+1.6,.9,1],[wid,1,0]]:[[wid,al,0]]).forEach(function(q){gl.uniform1f(u(PL,'w'),q[0]*dpr);gl.uniform1f(u(PL,'a'),q[1]);gl.uniform1f(u(PL,'y'),q[2]);gl.drawElements(gl.TRIANGLES,nL,gl.UNSIGNED_INT,0)})}
if(nD){gl.useProgram(PD);gl.bindVertexArray(VD);gl.uniformMatrix3fv(u(PD,'m'),false,m);gl.uniform2fv(u(PD,'c'),c);gl.uniform2fv(u(PD,'v'),v);gl.uniform1f(u(PD,'r'),r*dpr);gl.uniform1f(u(PD,'w'),(nD===2?9:nD>700&&zoom<2?2.8:nD>250&&zoom<2?4:5)*dpr*Math.min(1.5,Math.sqrt(zoom)));gl.drawArrays(gl.POINTS,0,nD)}
gl.bindVertexArray(null);plates(M,G,r)}
function size(){var w=innerWidth,h=innerHeight;if(!w||!h)return;W=w;H=h;dpr=Math.min(D&&D.still?2:3,devicePixelRatio||1);cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);nextPick=0;dirty=true}
addEventListener('resize',size);size();
var touch=new Map(),moved=false,last=0,vel=[0,0],pinch=0,told=false;
function grab(){return 1/(R*room().r*zoom)}
function shift(dx,dy){var g=grab();face.lng=((face.lng-dx*g/Math.max(.35,Math.cos(face.lat*R))+540)%360)-180;face.lat=Math.max(-85,Math.min(85,face.lat+dy*g));dirty=true}
function gap(){var a=[...touch.values()];return Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)}
addEventListener('pointerdown',function(e){if(!D||D.still)return;touch.set(e.pointerId,{x:e.clientX,y:e.clientY});spin=turn=null;vel=[0,0];last=e.timeStamp;if(touch.size===1)moved=false;else{moved=true;pinch=gap()}});
addEventListener('pointermove',function(e){var o=touch.get(e.pointerId);if(!o)return;var dx=e.clientX-o.x,dy=e.clientY-o.y;if(!moved&&Math.hypot(dx,dy)<7)return;
if(touch.size>1){o.x=e.clientX;o.y=e.clientY;var g=gap();if(pinch){var z=Math.max(.8,Math.min(3.8,zoom*g/pinch)),q=z/zoom,c=room(),f=[...touch.values()];zoom=z;dx+=((f[0].x+f[1].x)/2-c.x)*(1-q)*2;dy+=((f[0].y+f[1].y)/2-c.y)*(1-q)*2}pinch=g;shift(dx/2,dy/2);return}
if(!moved){moved=true;o.x=e.clientX;o.y=e.clientY;last=e.timeStamp;return}
o.x=e.clientX;o.y=e.clientY;var t=Math.max(4,e.timeStamp-last);last=e.timeStamp;vel=[vel[0]*.6+.4*dx/t,vel[1]*.6+.4*dy/t].map(function(x){return Math.max(-.9,Math.min(.9,x))});shift(dx,dy)});
function up(e){if(!touch.delete(e.pointerId))return;pinch=0;if(touch.size)return;nextPick=0;dirty=true;
if(!moved&&e.type==='pointerup'){if(!e.target.closest('.a')){var M=mat(),G=room(),b=null,bd=26;D.pins.forEach(function(p){var o=at(M,p,G,G.r*zoom),d=o.z>0?Math.hypot(o.x-e.clientX,o.y-e.clientY):99;if(d<bd){bd=d;b=p[0]}});if(b)say({k:'tap',code:b})}return}
if(e.timeStamp-last<70&&Math.hypot(vel[0],vel[1])>.12)spin=performance.now();if(zoom<1)turn={t:performance.now(),d:260,a:{lat:face.lat,lng:face.lng,z:zoom},b:{lat:face.lat,lng:face.lng,z:1}}}
addEventListener('pointerup',up);addEventListener('pointercancel',up);
var before=0;
function tick(now){requestAnimationFrame(tick);var dt=Math.min(40,now-before);before=now;if(!D||!ready||!W)return;
if(spin){shift(vel[0]*dt,vel[1]*dt);var k=Math.pow(.93,dt/16);vel[0]*=k;vel[1]*=k;if(Math.hypot(vel[0],vel[1])<.015){spin=null;nextPick=0;dirty=true}}
if(turn){var x=Math.min(1,(now-turn.t)/turn.d),s=x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,a=turn.a,b=turn.b,dl=((b.lng-a.lng+540)%360)-180;face.lat=a.lat+(b.lat-a.lat)*s;face.lng=((a.lng+dl*s+540)%360)-180;zoom=a.z+(b.z-a.z)*s;if(x>=1){turn=null;nextPick=0}dirty=true}
if(!dirty)return;dirty=false;draw();if(!told){told=true;cv.style.opacity=1;say({k:'up'})}}
requestAnimationFrame(tick);
window.G=function(d){var same=D&&D.id===d.id;D=d;if(!same){for(var c in shown)shown[c].remove();shown={};lines()}
if(key===null){face={lat:d.face.lat,lng:d.face.lng};zoom=opened(d.face.z)}
else if(d.face.key!==key){spin=null;turn={t:performance.now(),d:matchMedia('(prefers-reduced-motion:reduce)').matches?1:900,a:{lat:face.lat,lng:face.lng,z:zoom},b:{lat:d.face.lat,lng:d.face.lng,z:d.face.keep?Math.max(zoom,opened(d.face.z)):opened(d.face.z)}}}
key=d.face.key;nextPick=0;dirty=true};
say({k:'page'});
})();
</script></body></html>`;
