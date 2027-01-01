const figure=(body,control='',extra='')=>`<div class="lesson ${extra}">${control}${body}</div>`;
const profiles=['FROST3','FROST3.5','FROST4'];
const profileChoice=()=>choices('profile',profiles);
const txt=(x,y,str,size=22,color=ink,weight=500,anchor='middle')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${color}" letter-spacing="-.4">${str}</text>`;
const caption=(a,b)=>`<div class="caption"><b>${a}</b><span>${b}</span></div>`;
const key=(color,word)=>`<span class="key"><i style="background:${color}"></i>${word}</span>`;
const hot='#cc410d';
function moduleGraphic(x,y,r,on=false,rows=5){
 let s=shadow(x,y+21,r,.23)+block(x,y+5,r,10)+block(x,y,r,7,'url(#ceramic)');
 s+=plane(repeat(4,i=>g(repeat(20,j=>rect(2+j*(r-4)/20,1.5,2.2,2.5,'url(#silver)')),`rotate(${i*90} ${r/2} ${r/2})`)),x,y-r*pitch);
 let step=(r-14)/rows;
 for(let a=0;a<rows;a++)for(let b=0;b<rows;b++){
  const active=on&&((a+2*b)%4===0||on===2);
  const cell=(lit)=>block(x+(a-b)*step,y-6+(a+b-rows+1)*pitch*step,step-1.6,6,...(lit?['url(#copper)','#ff611a','#dc3807','#ffdbba']:['url(#chip)']));
  if(rows===7){s+=cell(false);if((a+2*b)%4!==3)s+=g(cell(true),'',`class="lit l${(a+2*b)%4}"`)}else s+=cell(active);
 }
 return s;
}
function rail(x,y,w,accent=false,thick=7){
 let color=accent?orange:ink;
 return line(`M${x} ${y}h${w}`,'#abaeac',1.5)+line(`M${x+w-8} ${y-6}l8 6-8 6`,'#666970',1.6)+line(`M${x} ${y}h${w}`,color,thick,`stroke-dasharray="14 94" class="travel"`);
}
function silicon(){
 const s=repeat(2,k=>{
  const y=127+k*274;
  let slabs=shadow(98,y+25,68,.2);
  for(let i=2;i>=0;i--)slabs+=block(98,y+i*9-9,67,7,'url(#graphite)','#22262a','#131618','#85898c');
  slabs+=plane(repeat(7,i=>rect(4,i*8+6,59,5,k?'#ff8c53':'#a9afb3')),98,y-9-67*pitch);
  slabs+=rail(171,y,73,k)+rail(389,y,76,k,k?8:23);
  if(k)slabs+=moduleGraphic(316,y,68,2,4);
  else for(let i=3;i>=0;i--)slabs+=g(block(316,y+i*15-28,65,10,'url(#die)','#8c9295','#44494f','#edeff0')+plane(repeat(6,j=>rect(4,4+j*10,56,5,'#43494c')),316,y+i*15-28-65*pitch),'',`class="expand" style="--lift:${(2-i)*11}px"`);
  const labels=k?['Packed bits','Shared lookup','INT8 · K32']:['Packed bits','FP16 registers','FP16 math'];
  return txt(28,y-90,k?'Tundra / FROST':'Conventional FP16 path',26,k?hot:ink,600,'start')+slabs+moduleGraphic(545,y,72,k,4)+labels.map((l,i)=>txt([98,316,545][i],y+94,l,23,ink,500)).join('');
 });
 return ['Expanding packed weights into 16-bit floats ties up registers. FROST looks up integer values in shared memory and sends them straight to Ampere’s INT8 Tensor Cores.',figure(svg(s+line('M26 265h590','#bfc1bf'),'0 0 640 530','Packed weights expand into FP16 registers above. Below, shared memory decodes them for native INT8 matrix math.')),[['≤64','Regs / thread'],['0','Local spills']]];
}
function packing(){
 const k=state.profile, mix=k===1;
 const rows=['Gate','Up','Down'].map((l,i)=>{
  const high=k===2||(mix&&i===2),size=high?74:60;
  return `<div class="bits"><div class="rowhead"><b>${l}</b><span>${high?'FROST4':'FROST3'} · ${size} B</span></div><div class="strip" style="width:${size/74*100}%"><i style="flex:2"></i><i style="flex:${high?8:10}"></i>${repeat(16,j=>`<i class="bit" style="flex:${high?4:3};--j:${j}"></i>`)}</div></div>`;
 }).join('');
 const desc=['Each group of eight weights shares a table. A 3-bit index picks one of eight values for each weight. A scale and table selectors bring the full cost to 3.75 bits per weight.','Gate and up feed the expert’s internal activation. Down writes straight into the residual stream, so errors travel further. FROST3.5 spends extra bits only there.','Four bits per value leave more room for precision. With scale and table selectors included, each block needs 14 more bytes than FROST3.'][k];
 return [desc,figure(`<div class="chart"><div class="charthead">One block per projection<span>128 weights</span></div>${rows}<div class="legend">${key(ink,'Scale')}${key('#919797','Table IDs')}${key(orange,'16 groups × 8')}</div></div>${caption(['3.75','≈4.04','4.625'][k]+' bits / weight',mix?'Only +0.29 bits on average vs. FROST3':k===0?'2 B scale + 10 B tables + 48 B indices':'2 B scale + 8 B tables + 64 B values')}`,profileChoice())];
}
const quality=[['FROST4',94,17],['UD-IQ4_XS',125,22],['FROST3.5',162,31],['FROST3',194,39],['IQ3_S',248],['IQ3_XXS',305]];
function fidelity(){
 const k=state.set;
 const rows=quality.filter(row=>row[k+1]).map(row=>`<div class="flip"><b>${row[0]}</b><div class="barTrack"><i class="bar ${row[0].startsWith('FROST')?'orange':''}" style="width:${row[k+1]/(k?40:310)*100}%"></i></div><span>${row[k+1]}</span></div>`).join('');
 return ['A strong flip changes the top token even when the BF16 reference gives its winner at least 2.72× the probability of the runner-up. Fewer flips mean closer agreement.',figure(`<div class="chart"><div class="charthead">Strong flips<span>Lower is better ↓</span></div>${rows}<div class="legend">${key(orange,'FROST')}${key(ink,'Other GGUF')}</div></div>${caption(k?'17 vs. 22 flips':'25% fewer flips',`FROST4 vs. UD-IQ4_XS · ${k?'7,738':'24,249'} positions`)}`,choices('set',['Main · 48 prompts','Holdout · 32']))];
}
function memory(){
 const k=state.profile,free=[1745,569,756][k],streaming=k===2;
 let s=moduleGraphic(145,132,118,true,7)+txt(145,29,'GPU · 24 GB',25,ink,600)+txt(145,238,'10,240 experts',23,ink,600)+txt(145,269,streaming?'65,536 hot tokens':'Full KV cache',22,hot);
 s+=shadow(495,153,110,.25);
 for(let i=2;i>=0;i--){
  const y=116+i*17;
  s+=block(495,y,109,8,'url(#graphite)')+plane(repeat(4,j=>rect(0,0,109,5,'url(#silver)')+rect(7+24*j,11,20,87,streaming&&i===0?'url(#copper)':'#111417',1,'stroke="#676a6d" stroke-width="1.5"')+repeat(11,t=>rect(8+24*j,14+t*7.8,18,2,streaming&&i===0?'#ffab70':'#4a5053'))),495,y-109*pitch);
 }
 s+=txt(495,29,'Host RAM',25,ink,600)+txt(495,238,'N-gram table',23,ink,600)+txt(495,269,streaming?'+ 2.58 GB pinned KV':'10.73 GB',22,streaming?hot:ink);
 s+=streaming?rail(269,120,102,true)+g(rail(269,148,102,true),'translate(640) scale(-1 1)')+txt(320,100,'KV',21,hot):line('M269 132h102','#959896',1.5,'stroke-dasharray="5 4"')+txt(320,113,'PCIe',21);
 const desc=['With smaller weights, the full 262,144-token key/value cache fits alongside every expert. Lookups live in system RAM and the CPU handles vision.','The key/value cache stores past tokens for attention. FROST3.5 fits the full 262,144-token cache on the GPU, just above the 512 MB free-memory floor.','FROST4 needs more space. Keep every expert on the GPU and move older key/value pages to pinned RAM. The 262,144-token window stays open without using disk.'][k];
 return [desc,figure(svg(s,'0 0 640 287','GPU stores all experts. Host holds N-gram rows.'+(streaming?' Older KV pages stream across PCIe.':''))+`<div class="gauge"><div class="rowhead"><b>Free VRAM</b><strong>${free.toLocaleString('en-US')} MB</strong></div><div class="barTrack"><i class="bar orange" style="width:${free/20}%"></i><div class="limit"><span>512 MB floor</span></div></div></div>`,profileChoice())];
}
function drafting(){
 const k=state.draft;
 let s='', head=['DFlash-2 · Qwen4','PASTree-16 · Glimmer','Filtered · Glimmer'][k];
 let description=[
  'At batch one, memory reads leave cores waiting. A 212 MB drafter guesses several tokens. The full model checks them in one pass, reusing the same weights.',
  'One wrong guess breaks a linear draft. On Glimmer, the target checks 16 candidate nodes together. A second branch can still match when the first one misses.',
  'On this Glimmer runner, even top_p = 0.95 disables the fast GPU sampler at nonzero temperature. The tree disappears and each step produces just one token.'
 ][k];
 if(k===1){
  // Node coordinates by depth and parent index. The starting context is not part of the 16.
  const tree=[[0,139],[1,55,0],[1,140,0],[1,230,0],[2,26,1],[2,84,1],[2,144,2],[2,203,3],[2,255,3],[3,20,4],[3,69,5],[3,115,6],[3,162,6],[3,229,7],[4,62,10],[4,164,12],[4,253,13]];
  const X=i=>48+136*tree[i][0],Y=i=>tree[i][1]+5;
  const accepted=[0,2,6,12,15];
  tree.forEach(([depth,y,parent],i)=>{if(i)s+=line(`M${X(parent)} ${Y(parent)}L${X(i)} ${Y(i)}`,accepted.includes(i)?orange:'#a5a8a4',accepted.includes(i)?5:2)});
  tree.forEach(([depth],i)=>{const a=accepted.includes(i);s+=`<circle cx="${X(i)}" cy="${Y(i)}" r="16" fill="${!i?ink:a?orange:'#e3e4df'}" stroke="${a?'white':'#959896'}" stroke-width="2" ${a&&i?`class="branch" style="--j:${depth}"`:''}/>`});
 }else{
  const words=['The','sky','is',k?'blue':'green','today'];
  s+=repeat(4,i=>line(`M${116+129*i} 115h21`,'#adafac',2));
  for(let i=0;i<5;i++){
   const x=62+129*i;
   s+=g(rect(-54,-31,108,62,!k&&i>=3?'#e1e2dd':orange,10)+txt(0,8,words[i],23,!k&&i>=3?'#565a5d':ink,600),`translate(${x} 115)`,`class="${k?'serial':'candidate'}" style="--j:${i}"`);
  }
  if(k===0)s+=g(line('M449 147v43',ink,2)+rect(395,184,108,58,orange,9)+txt(449,221,'blue',23,ink,600)+txt(375,221,'Target correction',22,ink,500,'end')+line('M408 115h84',ink,2.4),'','class="correction"');
  else s+=txt(320,219,'One target pass per token',23,ink,500);
 }
 const bottom=[['176.6 → 238.2 tok/s','Greedy · identical output in 36 prompt pairs'],['3.10 → 3.43 tokens / step','Linear vs. tree · +10.6% greedy throughput'],['~157–167 → ~41 tok/s','Pure temperature vs. filtered · queued requests']][k];
 return [description,figure(`<div class="diagram"><div class="charthead">${head}<span>${['Linear','Tree','Serial'][k]}</span></div>${svg(s,'0 0 640 290',['The target accepts The sky is, corrects green to blue and discards today.','Sixteen draft nodes with one orange accepted path.','Serial sampling advances one word at a time.'][k])}</div>`+caption(...bottom),choices('draft',['DFlash-2','PASTree-16','Filtered']))];
}
const modes=[['p1 · Tree',[[4.62,3.59,166.3],[9.16,7.88,167.7],[18.38,16.65,167.2]],5260,1381],['p8 · Fast',[[5.61,1.05,137.0],[7.08,2.09,216.8],[13.89,8.88,221.1]],1328,2601],['p16 · Base',[[6.15,1.59,124.9],[8.17,3.18,188.0],[12.17,6.40,252.5]],7334,1551],['p16 · Fast',[[5.62,1.06,136.7],[7.10,2.11,216.4],[10.04,4.27,306.1]],1322,2581],['p1 · Fast',[[4.68,3.45,164.2],[8.65,7.29,177.6],[17.19,15.63,178.7]],290,1950]];
function batching(){
 const k=state.users,winner=[0,1,3][k],high=[7,10,20][k];
 const rows=modes.slice(0,4).map(([label,runs],i)=>{
  const [wall,first,tps]=runs[k];
  return `<div class="race ${winner===i?'winner':''}"><div class="rowhead"><b>${label}</b><span>${first.toFixed(2)} / ${wall.toFixed(2)} s</span></div><div class="barTrack" style="--end:${100*wall/high}%"><i class="bar"></i><i class="marker" style="left:${100*first/high}%"></i></div></div>`;
 }).join('');
 const description=['Four real requests still leave cores idle. One slot checking a 16-node tree finishes the group first, even though queued users wait longer for a first token.','Eight users bring enough real tokens to beat speculation. Eight and sixteen fast slots nearly tie, but eight finish first by 0.02 seconds.','Sixteen users fill the cores with real work. Tundra switches drafting off and batches their tokens together. Fast prefill gets the last users started much sooner.'][k];
 return [description,figure(`<div class="chart"><div class="charthead">Glimmer<span>p95 first / finish</span></div>${rows}<div class="legend"><span>│ First token (p95)</span>${key(orange,'Fastest finish')}</div></div>`+caption(modes[winner][1][k][2].toFixed(1)+' tok/s aggregate',['Tree wins at 4 requests','8 fast slots edge out 16','1.83× the throughput of one tree slot'][k]),choices('users',['4 requests','8 requests','16 requests']))];
}
function host(){
 const split=state.cores;
 let s='';
 for(let c=0;c<4;c++){
  const y=54+c*68;
  s+=txt(24,y+7,`Core ${c}`,21,ink,500,'start')+rect(119,y-25,494,50,'#dedfdb',5);
  for(let j=0;j<8;j++){
   const dark=split?c>1:(j+c)%2;
   s+=g(rect(125+j*60.7,y-19,56,38,dark?ink:orange,3)+txt(153+j*60.7,y+7,dark?'B':'A',19,dark?'white':ink,600),'',`class="job ${split?'':'stall'}" style="--j:${j}"`);
  }
 }
 const desc=split?'Separate CPU core sets keep tokenization, lookups and vision threads from competing. In a two-service test, one worker spent just 1.4 ms waiting per request.':'When both services compete for the same cores, the GPU can sit idle. One measured worker lost almost three seconds per request to host scheduling alone.';
 return [desc,figure(`<div class="diagram"><div class="charthead">CPU time slices<span>Workers A + B</span></div>${svg(s,'0 0 640 316',split?'Workers have separate lanes.':'Workers contend for the same cores.')}</div>`+caption((split?'1.4':'2,743')+' ms of scheduling wait',(split?'263':'145')+' tok/s decode · '+(split?'2,930':'1,524')+' tok/s prefill'),choices('cores',['Shared cores','Separate cores']))];
}
