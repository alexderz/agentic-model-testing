// Orthographic projection. All three planes share the same two silicon axes.
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const g=(inside,t='',attr='')=>`<g transform="${t}" ${attr}>${inside}</g>`;
const path=(d,fill='none',stroke='none',width=1,extra='')=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
const line=(d,color,width=1,extra='')=>path(d,'none',color,width,extra);
const rect=(x,y,w,h,fill,r=0,attr='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" rx="${r}" ${attr}/>`;
const use=(name,x=0,y=0,attr='')=>`<use href="#${name}" x="${x}" y="${y}" ${attr}/>`;
const grad=(name,colors,x=1,y=1)=>`<linearGradient id="${name}" x2="${x}" y2="${y}">${colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const ink='#202225',orange='#ff5115';
const defs=`<defs>
${grad('graphite',['#505356','#33363a','#131619'])}${grad('ceramic',['#1a1b1f','#404347','#18191b','#35383a'],1,0)}
${grad('chip',['#565a5d','#323538','#282b2f'],0.3,1)}${grad('silver',['#898f95','#fafaf9','#a4aaaf','#e5e6e6','#71767b'],1,0)}${grad('die',['#858a8f','#d9dde0','#8c9397'])}
${grad('copper',['#ff9a54','#ff5714','#ff7028','#ff4809'],.1,1)}${grad('light',['#ff6419','#ffa259','#ff6724'],1,0)}
${grad('glass',['#ff4400','#ffcd8c','#ff601c','#ffab6b','#ff4d06'],1,0)}
<filter id="shadow" x="-45%" y="-60%" width="190%" height="235%"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="3"/></filter>
</defs>`;
function svg(body,view='0 0 700 580',label='') {return `<svg viewBox="${view}" class="drawing" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">${defs}${body}</svg>`}
const pitch=.47;
const plane=(s,x,y)=>g(s,`matrix(1 ${pitch} -1 ${pitch} ${x} ${y})`);
function block(x,y,r,h,top='url(#graphite)',left='#292b2e',right='#14161a',edge='#7d8084'){
 const a=r*pitch;
 return g(path(`M${-r} 0l${r} ${a}v${h}l${-r} ${-a}Z`,left)+path(`M0 ${a}l${r} ${-a}v${h}l${-r} ${a}Z`,right)+path(`M${-r} 0 0 ${-a} ${r} 0 0 ${a}Z`,top,edge,.65,'stroke-linejoin="round"'),`translate(${x} ${y})`);
}
function shadow(x,y,r,op=.28){return g(block(x,y,r,1,'#18130e','none','none','none'),' ',`filter="url(#shadow)" opacity="${op}"`)}
function board(){
 let s=shadow(351,457,248,.31);
 const R=252,y=397;
 // solder balls, edge laminations and contact pads
 s+=repeat(3,j=>repeat(52,i=>{
  let x=(i+.5)*4.82;
  return `<circle cx="${350+x-j*4}" cy="${y+(R-x-j*4)*pitch+31}" r="2.35" fill="url(#silver)" stroke="#282b2c" stroke-width=".6"/>`+`<circle cx="${350-x+j*4}" cy="${y+(R-x-j*4)*pitch+31}" r="2.35" fill="url(#silver)" stroke="#282b2c" stroke-width=".6"/>`;
 }));
 s+=block(350,y+24,R-3,6,'#111','#3d4040','#181a1c','#b4b5b4')+block(350,y+19,R,5,'#5c6166','#161919','#292d30')+block(350,y,R,18,'url(#ceramic)','#313538','#151819','#9fa2a3');
 for(let k of [-1,1]){
  s+=g(repeat(75,i=>{let x=4+i*3.28;return line(`M${x} ${y+(R-x)*pitch+4}v11`,i%15<2?'#121416':i%3?'#888b88':'#575e62',1.4)})+line(`M0 ${y+R*pitch+20}l${R} ${-R*pitch}`,'#c6ae88',1.1),`translate(350) scale(${k} 1)`);
 }
 let sector='';
 for(let i=0;i<21;i++){
  let x=i*5.4+4;
  sector+=line(`M${x} 5v${8+(i%4)*3}l10 10v24l-12 12v55`,'#93978f',.45)+rect(x-1,4,2,2,'#e0c59b',1);
 }
 sector+=repeat(39,i=>rect(2+i*6.4,1.8,4.5,1.6,i%9?'#d9c9aa':'#5e6062'));
 for(let i=0;i<6;i++){
  const X=20+i*36;
  sector+=repeat(3,j=>rect(X+j*8,7,6,3,'url(#silver)')+rect(X+1+j*8,7,4,3,'#595c5c'));
  if(i!==5)sector+=rect(X,14,33,20,'#121315',1)+rect(X-2,12,32,19,'url(#graphite)',.8,'stroke="#808588" stroke-width=".65"')+repeat(9,j=>rect(X+j*3.2,31,1.3,2.8,'#cec8bc'))+rect(X+1,15,1.9,1.9,'#9a9a98',1);
 }
 sector+=repeat(4,i=>repeat(12,j=>rect(44+j*3.5+i*43,37,2,4,'url(#silver)')));
 s+=plane(repeat(4,i=>g(sector,`rotate(${i*90} 126 126)`)),350,y-R*pitch);
 s+=block(350,y-5,164,5,'url(#silver)','#878c8e','#565c60')+block(350,y-7,153,2,'#16191c')+block(350,y-12,140,5,'url(#die)','#45484a','#28282d','#dedede');
 s+=plane(repeat(16,i=>line(`M${i*8.75} 0v140M0 ${i*8.75}h140`,'#666b70',.6)),350,y-12-140*pitch);
 return s;
}
function fabric(){
 const R=232,y=267;
 let s=shadow(350,y+40,R,.22)+block(350,y+10,R,6,'#ff7129','#d7460a','#e7470a','#ffb478')+block(350,y,R,10,'url(#copper)','url(#glass)','#fb4a08','#ffb069');
 let trace=repeat(22,i=>{
  let x=i*4.85+8, l=12+((i*7)%17);
  return line(`M${x} 2v${l}l16 16v${18+3*(i%5)}l13 13v38`,'#ffce9a',.9)+rect(x-1,l,2.5,2.5,'#fff1cb',2);
 });
 trace+=repeat(16,i=>repeat(3,j=>rect(125+6.4*i,5+j*6,3,3,'#ffcf97',.4)));
 s+=plane(repeat(4,i=>g(trace,`rotate(${i*90} 116 116)`))+repeat(7,i=>rect(i*5,i*5,232-10*i,232-10*i,'none',0,`stroke="#ffe4c0" stroke-width="${i?.5:2}"`)),350,y-R*pitch);
 for(let k of [-1,1]){
  s+=g(repeat(91,i=>{let x=2+i*2.53;return line(`M${x} ${y+(R-x)*pitch+1.5}v12`,'#ffbb7f',.6)})+line(`M0 ${y+R*pitch+5}l${R} ${-R*pitch}`,'#ffe0aa',1.5)+line(`M0 ${y+R*pitch+15}l${R} ${-R*pitch}`,'#ffb16e',1.5),`translate(350) scale(${k} 1)`);
 }
 return s;
}
function experts(){
 const y=146, R=216;
 let s=shadow(350,y+50,R,.32)+block(350,y+9,R,6,'#151619','#383c40','#1d2022','#73767a')+block(350,y,R,9,'#151719','#26282a','#111214','#717275');
 for(let k of [-1,1])s+=g(repeat(83,i=>{let x=2+i*2.58;return line(`M${x} ${y+(R-x)*pitch+2}v6`,i%7?'#a4a29b':'#474849',1)}),`translate(350) scale(${k} 1)`);
 s+=plane(repeat(4,i=>g(repeat(35,j=>rect(j*6+3,1,4,2,'#cccac4',.3)),`rotate(${i*90} 108 108)`)),350,y-R*pitch);
 const tile=(lit)=>block(0,0,15.9,8,lit?'url(#light)':'url(#chip)',lit?'#ff5109':'#202226',lit?'#df4005':'#121416',lit?'#ffd0a1':'#797d80')+plane(rect(2,2,12,12,'none',.2,`stroke="${lit?'#ffdaa6':'#666a6c'}" stroke-width=".45"`)+repeat(5,i=>line(`M4 ${4+i*1.75}h8`,lit?'#ffbe72':'#464a4c',.6))+rect(.6,.7,1,1,'#eee',.5),0,-7.48);
 s+=`<defs><g id="tile">${tile(false)}</g><g id="hot">${tile(true)}</g></defs>`;
 const pos=i=>i*16.9+Math.floor(i/3)*1.65;
 const first=[5,18,28,36,41,55,64,69,79,94,99,105,116,123,137];
 for(let i=0;i<12;i++)for(let j=0;j<12;j++){
  let X=350+pos(i)-pos(j),Y=y-8+(pos(i)+pos(j)-pos(11))*pitch;
  const id=i*12+j,active=first.includes(id),phase=first.includes((id+51)%144)?1:first.includes((id+23)%144)?2:3;
  s+=use('tile',X,Y);
  if(active||phase<3)s+=use('hot',X,Y,`class="lit l${active?0:phase}"`);
 }
 return s;
}
function callout(d,x,y,X,Y,title,sub){return line(d,'#424444',1.25)+`<circle cx="${x}" cy="${y}" r="5" fill="#ff5115" stroke="white" stroke-width="2"/>`+g(`<text class="call">${title}</text><text y="22" class="subcall">${sub}</text>`,`translate(${X} ${Y})`)}
function stream(y,h,r){
 let s='';
 for(let k of [1,-1])for(let i=0;i<26;i++){
  const x=6+i*(r-6)/26,Y=y+(r-x)*pitch,X=350+k*x;
  s+=line(`M${X} ${Y}v${h}`,i%4?'#ff9c68':'#ff6826',.65,`opacity="${i%4?.45:.8}" stroke-dasharray="2 4"`);
  if(i%3!==0)s+=line(`M${X} ${Y}v${h}`,'#ff590e',i%2?1.5:2.5,`class="pulse" stroke-dasharray="${i%2?10:5} 104" style="--time:${1.4+((i*9)%7)*.21}s;--delay:-${(i*39+k*3)%23/10}s"`);
 }
 return s;
}
function stack(){
 let layers=board();
 layers+=stream(282,75,221)+fabric()+stream(161,94,211)+experts();
 layers+=callout('M465 107h31l42-42h13',465,107,561,61,'Experts','10,240 total')+callout('M193 314h-28l-46-46H24',193,314,24,232,'FROST','Codebooks')+callout('M506 463h32l29 29h13',506,463,536,521,'Tensor Cores','INT8 · K32');
 return svg(layers,'0 0 700 580','Exploded logical view. A changing subset of experts lights orange for each token. Packed FROST weights feed the INT8 Tensor Cores.');
}
