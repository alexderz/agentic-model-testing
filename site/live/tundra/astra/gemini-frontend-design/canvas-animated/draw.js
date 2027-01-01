const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const paths={prev:'M20 12H4m7-7-7 7 7 7',next:'M4 12h16m-7-7 7 7-7 7',full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',exit:'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',close:'M5 5l14 14M5 19 19 5',chev:'m6 14 6-6 6 6',ram:'M2 6h20v11h-8l-2-2-2 2H2zM5 10v3m4-3v3m6-3v3m4-3v3M5 19v1m4-1v1m6-1v1m4-1v1',bw:'M3 7h18l-4-4M21 17H3l4 4',core:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',speed:'M3 18a10 10 0 1 1 18 0H3zm9-4 5-6M5 12h1m6-7v1m6 6h1m-12-4 .6.6'};
function icon(k){return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${k==='pause'?'<path stroke-width="4" d="M8 5v14m8-14v14"/>':k==='play'?'<path d="M6 4v16l14-8Z" fill="currentColor"/>':`<path d="${paths[k]}"/>`}</svg>`}
const group=(tr,s,attr='')=>`<g transform="${tr}" ${attr}>${s}</g>`, at=(x,y,s,attr='')=>group(`translate(${x} ${y})`,s,attr), path=(d,f='none',s='none',sw=1,attr='')=>`<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${sw}" ${attr}/>`, line=(x,y,X,Y,c='#bfcee5',w=1,a='')=>path(`M${x} ${y}L${X} ${Y}`,'none',c,w,a), dot=(x,y,r,c,a='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${a}/>`, rect=(x,y,w,h,c,r=0,a='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}" ${a}/>`,txt=(x,y,s,cls='',anchor='middle')=>`<text text-anchor="${anchor}" x="${x}" y="${y}" class="${cls}">${s}</text>`,paint=id=>`url(#${id})`;
const colors={base:['192f51','476184','112744','203e64'],edge:['647e9c','deedff','4a668a','102441','769ac7'],steel:['738baa','e0efff','a6c4e7','ffffff','7991b1'],side:['0a1b35','415d80','142848'],dark:['0b162e','22385a','07152e'],ceramic:['3b5270','2a405e','142643','273b57'],ice:['e2edff','98bbff'],chip:['8eefff','2383ff','053be9','05247b'],glass:['54caff','1a70ff','083cde','041fc0'],front:['106afe','1035e4','051776'],aqua:['11e4f1','53a4ff','3156fa'],tile:['64caff','1668ff','1745df'],memory:['1f68ff','113de0'],mint:['37dcd3','06a6b1'],amber:['ffcf61','f39b25'],neutral:['adbed6','728bab']};
const defs=`<defs>${Object.entries(colors).map(([id,c])=>`<linearGradient id="${id}" x1="0" x2="${id==='edge'?'100':'80'}%" y2="${id==='edge'?'0':'100'}%">${c.map((v,i)=>`<stop offset="${i/(c.length-1)}" stop-color="#${v}"/>`).join('')}</linearGradient>`).join('')}<filter id="fog" x="-80%" y="-90%" width="260%" height="300%"><feGaussianBlur stdDeviation="15"/></filter><filter id="bloom" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="3"/></filter><pattern id="grid" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5V0H5" fill="none" stroke="#acfcff" stroke-width=".65" opacity=".55"/></pattern></defs>`;
const plane=(z,content)=>group(`matrix(1 .5 -1 .5 0 ${-z})`,content),four=f=>repeat(4,i=>group(`rotate(${i*90})`,f(i)));
// A chamfered package. The side faces and the top use the same footprint at every height.
function layer(n,z,t,top,left,right,border='#b0cdef',c=6){let m=n-c, front=`M${-n+c} ${-c/2}L${-n+c} ${c/2}L${-c} ${m/2}H${c}L${m} ${c/2}V${-c/2}`;return at(0,-z,path(`M${-m} 0v${t+c/2}L${-c} ${t+m/2}H${c}v${-t}Z`,left)+path(`M${m} 0v${t+c/2}L${c} ${t+m/2}V0Z`,right)+path(`M${-c} ${m/2}h${2*c}v${t}h${-2*c}Z`,left)+path(front+`L${c} ${-m/2}H${-c}Z`,top,border,.85))}
function block(x,y,w,h,z,t,fill,left='#152747',right='#081933',stroke='#7791b3'){
 const X=x-y,Y=(x+y)/2-z;return at(X,Y,path(`M0 0l${-h} ${h/2}v${t}l${w} ${w/2}v${-t}Z`,left)+path(`M0 0l${w} ${w/2}v${t}l${-h} ${h/2}v${-t}Z`,right)+plane(0,rect(0,0,w,h,fill,1.4,`stroke="${stroke}" stroke-width=".8"`)))}
function board(){
 let metal=paint('steel'),edge=paint('edge');let s=path('M-289 53 0 208 289 53 0 -80Z','#154688','none',0,'filter="url(#fog)" opacity=".36"');
 s+=layer(304,-10,9,edge,paint('side'),'#102b51')+layer(308,-5,8,metal,edge,paint('side'),'#ecfaff')+layer(306,1,7,paint('side'),'#162749','#0d182c');
 s+=repeat(2,k=>group(`scale(${k?-1:1} 1)`,repeat(65,i=>at(16+i*4.35,153-i*2.175,`<path d="M0 0v4l2.1-1V-1z" fill="${i%4?'#ddb676':'#b9d8f1'}"/>`))));
 s+=layer(306,5,4,metal,edge,'#45668c')+layer(302,9,5,paint('base'),'#0c2243','#0d1c32','#b7dbff');
 let traces=four(k=>{
 let v=repeat(30,i=>{let x=-85+i*5.7,j=(i%5)*1.7;return path(`M${x} -72v${-12-j}l${x<0?-5:5} -5V-138`,'none',i%3?'#6483af':'#80acdb',.65)+dot(x,-92-j,1,'#a1caf6')});
 v+=repeat(8,i=>path(`M${86+i*3} -72v${-14-i*3}l16 -16h26`,'none','#799abe',.74));
 v+=repeat(45,i=>rect(-112+i*5,-144,3,5,i%6?'#a0b9d7':'#efd195',.6));
 v+=repeat(17,i=>{let x=-83+i*10;return rect(x,-99,6,3.5,'#0b1733')+rect(x,-99,1.4,3,'#dfc387')+rect(x+4.5,-99,1.4,3,'#bdd1e6')});
 v+=repeat(5,i=>repeat(4,j=>rect(102+i*6,-94+j*5,4,3,(i+j)%3?'#879cbb':'#e3ca8b',.5)));
 v+=dot(129,-129,10,'#0d1a34')+dot(129,-129,8,metal)+dot(129,-129,5,'#2a3f59')+path('M125 -129h8m-4-4v8','none','#829ebe',1.6);
 return v});s+=plane(9.2,traces);
 for(let k of [-1,1])for(let j=-1;j<2;j++)for(let side of [false,true]){
 let x=-87+(j+1)*60,y=k<0?-134:103,w=54,h=31;if(side)[x,y,w,h]=[y,x,h,w];
 s+=block(x,y,w,h,17,7,paint('ceramic'),'#0d1c35','#091633','#6583a7')+plane(17.3,rect(x+2,y+2,w-4,h-4,paint('ceramic'),2,'stroke="#526887" stroke-width=".55"')+rect(x+1,y+1,w-2,h-2,paint('tile'),2,`stroke="#77eaff" stroke-width="1.5" opacity="0" data-expert="${(k+1)*3+(j+1)*2+Number(side)}"`)+dot(x+5,y+5,1,'#9aabc1')+repeat(4,i=>rect(x+7,y+10+i*2.6,i===2?11:16,1,'#536682',.4)));
 }
 s+=layer(190,16,6,metal,edge,paint('side'),'#e7f3ff',3)+layer(182,21,6,paint('dark'),'#1c3557','#13223f','#b3d9ff',3);
 s+=plane(21.2,four(()=>repeat(32,i=>rect(-80+i*5,-89,3,5,i%3?'#d0ddef':'#e4c785',.35))));
 s+=layer(166,27,6,metal,'#526785','#34527c','#ebfaff',3)+layer(158,31,5,paint('front'),'#173b9a','#062482','#c8eeff',3);
 s+=layer(158,35,4,paint('tile'),'#77eaff','#2eaaff','#95f7ff',3)+layer(157,51,16,paint('chip'),paint('front'),'#03249a','#9ff3ff',3);
 s+=repeat(2,k=>group(`scale(${k?-1:1} 1)`,repeat(37,i=>line(6+i*4,25-i*2,6+i*4,39-i*2,i%4?'#4d91ff':'#69e2ff',i%4?.6:1.2))));
 s+=plane(51,rect(-75,-75,150,150,paint('glass'),2,'stroke="#bcffff" stroke-width="1"')+rect(-74,-74,148,148,paint('grid')));
 s+=plane(51.2,four(k=>repeat(6,i=>{let x=-72+i*24;return rect(x,-72,22,21,paint('tile'),1,'stroke="#85deff" stroke-width=".9"')+rect(x+2,-70,18,17,paint('grid'))+rect(x+1,-71,20,19,'#9affff',1,`data-tile="${(k*6+i)%8}" opacity="0"`)})));
 s+=layer(94,54,3,'#0e3eb4','#00258c','#042380','#5beaff',2)+layer(87,59,6,paint('glass'),'#1c80fa','#052b9f','#b6ffff',2);
 s+=plane(59.5,rect(-40,-40,80,80,paint('glass'),2,'stroke="#9de8ff" stroke-width=".85"')+group('translate(-35 -31) scale(1.45)',path('M0 39 21 3l8 14-5 8-3-5-11 19zM16 39l16-27 16 27H37l-5-9-5 9z','#fff')));
 return s;
}
const gpu=board();
function signals(){return repeat(2,i=>group(`scale(${i?-1:1} 1)`,repeat(3,j=>{let d=`M${-249+j*7} ${-6+j*3.5}l62 -31 21 10 83 -41`;return path(d,'none','#3298ff',2)+path(d,'none','#60f5ff',5,'opacity=".65" filter="url(#bloom)"')+path(d,'none','#ecffff',1.5,`stroke-dasharray="17 180" data-flow="${j*9}"`)})))}
function overview(w,h){
 const mobile=w<671,sc=Math.min((mobile?w*.99:w*.53)/608,(h-(mobile?103:8))/357,1.38),x=w/2,y=h/2-9*sc;
 let under='',over='',labels='';
 for(let dir of [-1,1])under+=group(`translate(${x} ${y}) scale(${dir*sc} ${sc})`,repeat(13,j=>{let a=120+j*12,b=(a-300)*.5+5,dy=j%3*14+j*2,dx=56+dy*2;let d=`M${a} ${b}l${dx} ${-dx*.5}h${125-j*5}l${180+j*5} ${-90-j*2.5}`;let e=`M${a} ${-b}l${dx} ${dx*.5}h${125-j*5}l${165+j*5} ${82.5+j*2.5}`;return [d,e].map((v,k)=>path(v,'none','#94baff',1.2,'opacity=".44"')+path(v,'none','#4b8dff',1.8,`stroke-dasharray="${j%3===1?23:8} 535" stroke-linecap="round" data-flow="${j*117+k*89}" data-way="${k?-1:1}"`)).join('')}));
 if(!mobile){const pad=Math.min(w*.321,490,x-(w<821?146:w<1051?169:211));const cut=repeat(4,i=>rect(i>1?x+pad-11:-60,y+(i%2?1:-1)*97*sc-49,x-pad+72,98,'black',32));under=`<defs><mask id="traceMask"><rect x="-100%" y="-100%" width="300%" height="300%" fill="white"/><g filter="url(#fog)">${cut}</g></mask></defs><g mask="url(#traceMask)">${under}</g>`}
 let metrics=[['ram','24 GB','GDDR6X memory',-1,-1,182,-39],['bw','936 GB/s','Memory bandwidth',-1,1,207,36],['core','82 SMs','Streaming multiprocessors',1,-1,91,-72],['speed','238.2 tok/s','Speculative decode',1,1,136,54]];
 metrics.forEach(([ic,num,name,d,v,bx,by],i)=>{
 let ax=x+sc*d*bx,ay=y+sc*by,lx,ly,route;
 if(mobile){lx=w*.053;ly=y+v*(169*sc+36);let ex=x+d*w*.38,ey=ly-v*32;route=`M${ex} ${ey}V${ay+v*23*sc}L${ax} ${ay}`}
 else{let m=Math.min(w*.321,490,x-(w<821?146:w<1051?169:211)),gap=w<821?8:14;lx=x-m-(w<821?131:w<1051?155:184);ly=y+v*sc*97;let ex=x+d*m;route=`M${ex} ${ly}H${ax+d*Math.abs(ly-ay)*1.55}L${ax} ${ay}`;if(d===1)lx=ex+gap}
 labels+=`<div class="metric ${i===3?'output':''} ${d>0?'right':''}" style="${mobile&&d>0?'right':'left'}:${lx}px;top:${ly}px"><strong>${icon(ic)}${num}</strong><span>${name}</span></div>`;
 over+=path(route,'none','#5081da',1.15)+dot(ax,ay,10,'#3985ff66',`data-beat="${i}"`)+dot(ax,ay,5,'#1e69ff','stroke="#fff" stroke-width="2"');
 });
 return [under+group(`translate(${x} ${y}) scale(${sc})`,gpu+`<g data-beam="1">${signals()}</g>`)+over,labels];
}
// Isometric teaching primitives for the detail views.
function prism(x,y,w,h,c='memory',depth=8,attr=''){
 const side={memory:'#1034b6',mint:'#007884',amber:'#c57313',neutral:'#576e91',tile:'#1b53c9',dark:'#0b1e39'}[c]||'#3167bd';
 return at(x,y,rect(0,0,w,h,paint(c),.5)+path(`M0 0l${depth} ${-depth*.52}h${w}L${w} 0Z`,c==='neutral'?'#c4d1e6':c==='mint'?'#78eae0':c==='amber'?'#ffdf89':'#78adff')+path(`M${w} 0l${depth} ${-depth*.52}v${h}l${-depth} ${depth*.52}Z`,side),attr)
}
const strip=(n,w,h,c,z)=>repeat(n,i=>block(-w/2,-h/2,w,h,z+i*7,5,paint(c),c==='mint'?'#0494a8':'#1045b6','#0c337b','#cfebff'));
function silicon(w,h){let small=w<671,wide=Math.min(w*.88,990),s=small?Math.min(1,w/400):1.25,x0=(w-wide)/2,span=wide/(small?2.55:3.2),X=i=>small?w*(.145+i*.32):x0+wide-span*(2.3-i),out='';
 for(let row=0;row<2;row++){
 let y=h*(row?.738:.276),color=row?'#1959fa':'#7289a9',tag=row?'FROST':'Conventional';
 if(small)out+=txt(w/2,y-58,tag,row?'bold blue':'bold');else out+=txt(x0,y-4,tag,row?'bold blue':'bold','start')+txt(x0,y+18,row?'Shared lookup':'FP16 expansion','muted','start');
 for(let i=0;i<2;i++){let start=X(i)+35*s,end=X(i+1)-(i?65:38)*s;out+=line(start,y,end,y,'#abbdda',1.5)+path(`M${end-6} ${y-5}l6 5-6 5`,'none','#6786b6',1.5)+dot(start,y,4,color,`data-step="${i}" data-len="${end-start}"`)}
 out+=group(`translate(${X(0)} ${y+3}) scale(${s})`,strip(2,36,28,'neutral',0));
 out+=group(`translate(${X(1)} ${y+10}) scale(${s})`,strip(row?2:6,37,30,row?'mint':'neutral',0),`data-lit="1"`);
 out+=group(`translate(${X(2)} ${y}) scale(${s*.224})`,gpu,`data-lit="2"`);
 let names=small?['Packed',row?'Lookup':'Expand',row?'INT8':'FP16']:['Packed weights',row?'Shared memory':'FP16 registers',row?'K32 INT8 core':'FP16 math'];out+=names.map((n,i)=>txt(X(i),y+(small?49:76),n,row?'blue':'muted')).join('');
 }return out}
const quant=['FROST3','FROST3.5','FROST4'];
function packing(w,h,m){let mobile=w<671,area=Math.min(w*.92,950),x=(w-area)/2,dx=mobile?54:96,k=(area-2*dx)/74,bh=mobile?24:34,cy=h*.44;
 let v=['Gate','Up','Down'].map((n,i)=>{let four=m===2||m===1&&i===2,y=cy+(i-1)*Math.min(88,h*.23),a=[2,four?8:10,four?64:48],p=x+dx;let z=txt(x,y+6,n,mobile?'':'bold','start');a.forEach((N,j)=>{let l=k*N;z+=at(p,y-bh/2,prism(0,0,l-1,bh,['amber','mint','memory'][j],6)+repeat(N-1,q=>line(k*(q+1),1,k*(q+1),bh,'#ffffff',.6,'opacity=".44"')),`data-lit="${j}"`);p+=l});return z+txt(x+area,y+6,(four?'74':'60')+' B',mobile?'blue':'bold blue','end')}).join('');
 let l=mobile?Math.min(w*.32,139):205;return v+['Scale','Tables','Weights'].map((n,i)=>at(w/2+(i-1)*l-(mobile?33:48),h*.88,rect(0,-11,11,11,['#f4aa31','#00acb2','#185bfc'][i],2)+txt(18,0,n,'','start'))).join('')}
const flips=[['FROST4',94,17,'20.46'],['UD-IQ4_XS',125,22,'19.11'],['FROST3.5',162,31,'18.28'],['FROST3',194,39,'17.18'],['IQ3_S',248],['IQ3_XXS',305]];
function fidelity(w,h,m){let sm=w<671,A=Math.min(w*.91,945),x=(w-A)/2,n=m?4:6,gap=Math.min(64,h/(n+1.65)),a=x+(sm?92:150),b=x+A-(sm?46:178),Y=h/2-(n-1)*gap/2+14;return txt(x,Y-gap*.84,'Format','muted','start')+txt(a,Y-gap*.84,'Strong flips','muted','start')+(sm?'':txt(x+A,Y-gap*.84,'Main shard','muted','end'))+flips.slice(0,n).map(([name,main,test,size],i)=>{let v=m?test:main,y=Y+i*gap,len=(b-a)*v/(m?40:310),color=i===0?'memory':i===2?'mint':'neutral';return txt(x,y+5,name,i===0?'blue':i===2?'teal':'','start')+at(a,y-8,prism(0,0,len,16,color,6),`data-bar="${i}"`)+txt(a+len+14,y+5,v,sm?'':'bold','start')+(sm?'':txt(x+A,y+5,size?size+' GB':'Not reported','muted','end'))}).join('')}
function memory(w,h,m){let sm=w<671,A=Math.min(w*.88,890),x=(w-A)/2,X=x+A*.21,Y=h*.31,R=w-X,scale=Math.min(A*.00039,h*.00084),free=[1745,569,756][m],d='';
 d+=group(`translate(${X} ${Y}) scale(${scale})`,gpu);
 d+=group(`translate(${R} ${Y}) scale(${scale})`,repeat(3,i=>at(0,30-i*26,block(-102,-42,204,84,0,10,paint('mint'),'#055867','#093f5c')+plane(1,repeat(35,j=>rect(-95+j*5.4,32,4,10,'#ffce6d')))+repeat(5,j=>block(-93+j*38,-29,32,52,11,10,paint('ceramic'))))));
 let a=X+scale*300,b=R-scale*198;
 for(let j=0;j<2;j++){let y=Y-6+j*13;d+=line(a,y,b,y,'#80a1ce',1.5,'stroke-dasharray="4 4"')+rect(a,y-4,11,8,j?'#0868ea':'#03a9b2',2,`data-packet="${j}" data-len="${b-a-11}"`)}
 let y=Y+scale*182+24;d+=txt(X,y,'GPU',sm?'bold blue':'big blue')+txt(R,y,'Host RAM',sm?'bold teal':'big teal')+txt(X,y+21,m===2?'Experts + hot KV':'Experts + all KV','muted')+txt(R,y+21,m===2?'Tables + old KV':'Lookup tables','muted');
 let ty=Math.max(h*.755,y+72),k=A/24122;d+=txt(x,ty-18,'262,144 tokens',sm?'':'bold','start')+txt(x+A,ty-18,free.toLocaleString('en-US')+' MB free',sm?'blue':'bold blue','end')+rect(x,ty,A,17,'#c5d5ee',3)+rect(x,ty,k*(24122-free),17,paint('memory'),3)+line(x+A-512*k,ty-6,x+A-512*k,ty+22,'#e79514',2)+txt(x+A,ty+43,'512 MB reserve','muted','end');return d}
function drafting(w,h,m){let sm=w<671,wide=Math.min(w*.91,890),x=(w-wide)/2,y=h*.415,d='',r=m===1?Math.min(sm?14:18,h*.037):sm?15:23;
 let nodes=m===1?[[0,0],[1,-1],[1,1],[2,-1.55],[2,-.52],[2,.52],[2,1.55],[3,-2],[3,-1],[3,0],[3,1],[3,2],[4,-1.55],[4,-.52],[4,.52],[4,1.55]]:repeatNodes();function repeatNodes(){return Array.from({length:5},(_,i)=>[i,0])}
 const parents=[0,0,0,1,1,2,2,3,4,4,5,6,7,9,10,11],X=i=>x+wide*(.08+nodes[i][0]*.21),Y=i=>y+nodes[i][1]*Math.min(h*.098,51),chosen=m===1?[0,1,4,9,13]:[0,1,2];
 nodes.forEach((_,i)=>{if(i){let p=m===1?parents[i]:i-1;d+=line(X(p),Y(p),X(i),Y(i),'#9eb5db',2,`data-branch="${i}" ${m===2?'stroke-dasharray="4 4"':''}`)}});
 nodes.forEach((_,i)=>{let yes=chosen.includes(i)||m===2;d+=at(X(i),Y(i),dot(0,3,r,'#a1bbec')+dot(0,0,r,'#fff',`stroke="#79a0e2" stroke-width="1.5" data-node="${yes?1:0}" data-index="${i}"`)+path(yes?'M-6 0l4 4 8-9':'M-4-4l8 8m0-8-8 8','none','white',2.1,`data-check="${i}"`),`data-col="${nodes[i][0]}"`)});
 let top=['Linear draft','16-node draft tree','Serial sampling'][m],value=['176.6 → 238.2 tok/s','3.10 → 3.43 tokens/step','~157–167 → ~41 tok/s'][m];return d+txt(w/2,h*.104,top,'bold')+txt(w/2,h*.79,value,'big blue')+txt(w/2,h*.79+25,['Qwen · FROST3.5 · Greedy','Glimmer · Linear vs. PASTree','Glimmer · Pure temp vs. top_p 0.95'][m],'muted')}
const race=[[[4.62,3.59,166.3],[5.61,1.05,137]],[[9.16,7.88,167.7],[7.08,2.09,216.8]],[[18.38,16.65,167.2],[10.04,4.27,306.1]]];
function batching(w,h,m){const sm=w<671,A=Math.min(w*.87,870),x=(w-A)/2,t=race[m];return t.map(([wall,wait,rate],i)=>{let y=h*(i?.66:.265),win=wall<t[1-i][0],col=win?'blue':'muted';let length=A*wall/Math.max(t[0][0],t[1][0]);return txt(x,y-19,i?`Batch · ${m===2?16:8} slots`:'Tree · 1 slot','bold','start')+txt(x+A,y-19,wall.toFixed(2)+' s','bold '+col,'end')+rect(x,y,A,22,'#dfe9f8',3)+at(x,y,prism(0,0,length,22,win?'memory':'neutral',7),`data-race="${wall/Math.max(t[0][0],t[1][0])}"`)+txt(x,y+49,wait.toFixed(2)+' s to first token (p95)','muted','start')+txt(x+A,y+49,rate.toFixed(1)+' tok/s',col,'end')}).join('')}
