'use strict';
const $ = s=>document.querySelector(s);
const icon = name=>`<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
const arrow = icon('forward');
const names = ['Hardware','FROST','Fidelity','Memory','Drafting','Batching','Host CPU'];
const state = {path:1,format:1,proj:2,set:0,metric:0,mem:1,draft:0,temp:0,filter:0,n:2,axis:0,host:0,split:1};
let chapter=0, paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
const seg=(key,labels,label)=>`<div class="seg" role="group" aria-label="${label}">${labels.map((text,i)=>`<button data-key="${key}" data-i="${i}" aria-pressed="${state[key]===i}">${text}</button>`).join('')}</div>`;
const select=(key,labels,label)=>`<select aria-label="${label}" data-key="${key}">${labels.map((v,i)=>`<option value="${i}" ${i===state[key]?'selected':''}>${v}</option>`).join('')}</select>`;
const tool=(title,control)=>`<div class="toolbar"><h3>${title}</h3>${control}</div>`;
const cap=(t,btn='')=>`<div class="caption"><div>${t}</div>${btn}</div>`;
const details=(title,body)=>`<details><summary>${title}${icon('plus')}</summary><p>${body}</p></details>`;
const para=t=>t.split('|').map(s=>`<p>${s}</p>`).join('');
const facts=rows=>`<div class="facts">${rows.map(([k,v])=>`<div class="row"><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
const bar=(w,active=false)=>`<div class="bar" aria-hidden="true"><i class="${active?'hot':''}" style="width:${w}%"></i></div>`;
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const copy=[
 ['The silicon mismatch','The FP16 detour',
 'A 4-bit weight is small in memory. But a conventional GGUF kernel expands it into a 16-bit floating-point value before doing the math. That takes instructions and scarce register space.',
 '<b>FROST skips that detour.</b> It decodes weights in shared memory and feeds 8-bit integers straight to Ampere’s Tensor Cores.',
 'Why do 64 registers matter?',
 'Each streaming multiprocessor (SM) shares 65,536 registers across its active threads. Higher per-thread demand can reduce the number of resident warps or force values into slower local memory. Tundra reports at most 64 registers per thread and zero spills on SM86. This is a kernel target, not a universal occupancy guarantee.'],
 ['Weight layout','Spend bits where errors spread',
 'Shared layers run on every token and stay at Q8_0. The routed experts take most of the space: 40 layers × 256 experts. FROST compresses those weights in blocks of 128.',
 '<b>FROST3.5 is a mix.</b> Gate and up stay compact. Down gets more bits because it writes directly into the residual stream, carrying errors into later layers.',
 'How does a codebook work?',
 'A small table stores learned values. A block has 16 groups of eight weights. The sign bit of its FP16 scale selects one of two learned table banks in <code>tundra.frost.*</code> metadata. A group index selects a table within the bank, then a short per-weight code supplies the value.'],
 ['Against BF16','When does the model change its mind?',
 'At each position, give both models the same preceding tokens and compare their predictions over the whole vocabulary. A strong flip means the quantized model changes the winner when the reference favored it by at least 2.72 to 1.',
 '<b>Fewer flips mean closer agreement.</b> FROST4 with GPTAQ calibration wins on fidelity here. FROST3.5 trades some agreement for 0.83 GB less weight storage than UD-IQ4_XS.',
 'What do the other metrics measure?',
 'Mean TV is the average total variation distance between probability distributions. CVaR 1% averages that distance over the worst 1% of positions. The p ≥ 90% count tracks flips when the reference gave its winner at least 90% probability. Compare within each split: they have different lengths.'],
 ['Memory placement','Keep experts close',
 'About 24,122 MB of the card’s 24,576 MB is usable. Leave 512 MB free for temporary work. Keep all 10,240 experts on the GPU during decode so every token avoids a trip across PCIe for weights.',
 '<b>Move older context instead.</b> FROST3.5 fits the full key/value (KV) cache on the GPU. FROST4 needs pinned host RAM for older pages at the same context length.',
 'What else lives off the GPU?',
 'The 10.73 GB IQ4_NL N-gram table lives in system RAM. A CPU runs the ~858 MB vision projector (1.15 s median over 14 images; no extra VRAM, though image tokens use context). Dense layers, active KV, the ~212 MB drafter and verification buffers stay on the GPU. Giant prefills can borrow expert space and restore it before decode.'],
 ['Speculative decoding','Guess cheaply, verify together',
 'For a single user, each token needs about 3B active weights. Reading them takes so long that the math units sit idle. A small drafter predicts several tokens; the target checks them together in one pass over the weights.',
 '<b>The target still decides.</b> On Qwen, greedy output matched with drafting on and off across 36 prompt pairs and 1,920 tokens.',
 'Why branch instead of drafting a line?',
 'One wrong guess cuts off a linear draft. On Muse-Glimmer-1.5-30B, PASTree-16 checks a 16-node tree of alternatives in one pass. Mean accepted tokens per step rise from 3.10 to 3.43. Reported greedy speed rises 10.6% in a single slot and 39.6% after a 23K prefill.'],
 ['Concurrency crossover','When real requests beat guesses',
 'Speculation fills idle compute for one user. In a queue, other users wait. Continuous batching instead uses real tokens from several requests at once. Tundra disables per-slot drafting when parallelism exceeds one.',
 '<b>The winner depends on the goal.</b> Compare time to finish the entire batch with the wait for a first token. The two can favor different settings.',
 'Why is fast prefill sometimes unsafe?',
 'The W4A8 / INT8 prefill workspace costs about 6 GB: p16 falls from 7,334 to 1,322 MB free as delta prefill climbs from 1,551 to 2,581 tok/s. Combine that workspace with p1’s drafter and tree buffers and only 290 MB remains, below the 512 MB floor.'],
 ['Host scheduling','A fast GPU can still wait',
 'Tokenization, lookups, vision and HTTP work all need CPU time. Two services competing for the same cores can stall the GPU. Tundra assigns separate core sets while respecting container limits.',
 '<b>Keep inactive state in RAM.</b> A pinned conversation archive can restore a chat without rereading the prompt or writing its cache to SSD.',
 'Which settings keep spill off disk?',
 'Disable conversation spill with <code>--conversation-spill-mib 0</code>. Use <code>--ple-io ram</code> for lookups, <code>--kv-resident</code> for the hot cache window and <code>--kv-archive-gb</code> for the pinned archive. CPU vision uses <code>tundra-vision</code>. Size RAM for the workload.']
];
// Isometric tiles in the data-path diagram.
function tile(type){
 const packed=type===0,core=type===3||type===4,fp=type===2||type===4;
 const body=core?'#262a2a':fp?'#dedfd9':'#ff6b35';
 const face=core?'#141817':fp?'#a2a6a1':'#bd370d';
 const slab=(z,color,side,size=54,thick=9)=>`<g transform="translate(80 ${z}) scale(${size/54} ${size/54})" stroke="#333634" stroke-linejoin="round" stroke-width="1.15"><path d="M-54 0L0 27L54 0V${thick}L0 ${27+thick}L-54 ${thick}Z" fill="${side}"/><path d="M0 27v${thick}"/><path d="M-54 0L0 -27L54 0L0 27Z" fill="${color}"/></g>`;
 let drawing='';
 if(core){drawing=slab(84,'#afb3ae','#666c66',62,8)+slab(74,body,face,58,10)+repeat(9,i=>`<path d="M${29+i*5.7} ${83+i*2.85}l-7 3.5v5 M${131-i*5.7} ${83+i*2.85}l7 3.5v5" stroke="#2d302e" stroke-width="3" fill="none"/>`)+slab(60,'#404442',face,40,16)+`<text x="80" y="64" fill="#fff" font-size="14" text-anchor="middle" font-weight="700" font-family="monospace">${fp?'FP16':'INT8'}</text>`;}
 else if(packed){drawing=repeat(4,i=>slab(91-14*i,i===3?'#ff875b':body,face,48,10)+repeat(7,k=>`<path d="M${38+k*6} ${94-14*i+k*3}v8m${84-k*12} ${-8}v8" stroke="#692c18"/>`));}
 else{drawing=repeat(fp?5:2,i=>slab((fp?98:85)-i*14,i===0?'#4a514d':body,i===0?'#222524':face,52,10));}
 if(!core){let n=packed?8:fp?4:6,size=packed?48:52,y=packed?49:fp?42:71;drawing+=`<g transform="translate(80 ${y}) scale(${size/n} ${size/n/2})" stroke="${fp?'#828780':'#9d350f'}" stroke-width=".14" fill="none">${repeat(n-1,i=>`<path d="M${-n+1+i} ${-1-i}l${n} ${n} M${-n+1+i} ${1+i}l${n} -${n}"/>`)}</g>`;}
 return `<svg viewBox="0 0 160 146" aria-hidden="true">${drawing}</svg>`;
}
function hardware(){
 const frost=state.path;
 const steps=[[0,'Packed weights','VRAM'],frost?[1,'Shared memory','Decode to INT8']:[2,'Registers','Expand to FP16'],frost?[3,'Tensor Cores','K32 integer math']:[4,'Tensor Cores','FP16 math']];
 return tool('Weight path',seg('path',['Standard GGUF','FROST'],'Weight path'))+`<div class="graphic pathway ${paused?'paused':''}">${steps.map(([type,title,sub],i)=>`<div class="stage">${tile(type)}<strong>${title}</strong><small>${sub}</small>${i<2?`<div class="track"><i class="packet ${i?'second':''}"></i></div>`:''}</div>`).join('')}</div>`+cap(frost?'<b>One decode, two uses.</b> During prefill, a 16-row prompt tile uses the same decoded weights twice. No FP16 register expansion.':'<b>4 bits become 16.</b> The larger intermediate consumes register space and extra instructions, leaving the integer pipeline unused.',`<button id="motion" aria-label="${paused?'Play':'Pause'} weight flow">${icon(paused?'play':'pause')}</button>`);
}
function frost(){
 const {format,proj}=state;
 const type=i=>format===2||(format===1&&i===2)?4:3;
 const part=i=>`<button data-key="proj" data-i="${i}" aria-pressed="${proj===i}">${['Gate','Up','Down'][i]} <span>FROST${type(i)}</span></button>`;
 const four=type(proj)===4, sizes=four?[2,8,64]:[2,10,48];
 return tool('Expert packing',seg('format',['FROST3','3.5 mix','FROST4'],'Weight format'))+`<div class="inset"><div class="row hdr"><span>Select a projection</span><b class="measure">${['3.75','≈4.04','4.625'][format]} bits/weight</b></div><div class="projections"><div class="proj">${part(0)}${part(1)}</div><svg viewBox="0 0 90 70" aria-hidden="true"><path d="M0 9H20L41 35H85M0 61H20L41 35M78 29L85 35 78 41" fill="none" stroke="#797d77" stroke-width="1.5"/><circle cx="41" cy="35" r="4" fill="#f0501c"/></svg><div class="proj">${part(2)}</div></div><div class="row"><b>${['Gate','Up','Down'][proj]} · 128 weights</b><span class="measure">${four?74:60} bytes</span></div><div class="byte">${sizes.map(n=>`<i style="flex:${n}"></i>`).join('')}</div><div class="legend hint">${sizes.map((n,i)=>`<span>${n} B ${['scale','tables','values'][i]}</span>`).join('')}</div><p class="hint">GGUF ${four?'161: 16 × 4-bit table indices and 128 signed 4-bit values.':'160: 16 × 5-bit table indices and 128 × 3-bit lookup codes.'} The 2-byte scale also selects the codebook bank.</p></div>`+cap(['<b>60 × 8 ÷ 128 = 3.75 bits per weight.</b> All projections use the smaller block.','<b>(3.75 + 3.75 + 4.625) ÷ 3 ≈ 4.04.</b> Protecting down costs only 0.29 extra bits per routed weight on average.','<b>74 × 8 ÷ 128 = 4.625 bits per weight.</b> Every projection gets the wider representation.'][format]);
}
const fidelityData=[
 ['FROST4','20.46',[94,'0.4259','0.03309',9],[17,'0.3968','0.03101',0]],['UD-IQ4_XS','19.11',[125,'0.4761','0.03637',12],[22,'0.4455','0.03342',2]],['FROST3.5','18.28',[162,'0.4973',null,11],[31,'0.4878',null,3]],['FROST3','17.18',[194,'0.5535',null,17],[39,'0.5127',null,4]],['IQ3_S','—',[248],[]],['IQ3_XXS','—',[305],[]]
];
function chart(labels,rows,higher=false){
 const values=rows.filter(d=>!d[3]).map(d=>+d[1]);const best=(higher?Math.max:Math.min)(...values),max=Math.max(...rows.map(r=>+r[1]));
 return `<div class="chart"><div class="chartrow chtop">${labels.map(k=>`<span>${k}</span>`).join('')}</div>${rows.map(([name,val,other,fail])=>{const wins=+val===best&&!fail;return `<div class="chartrow"><span class="${wins?'best':''}">${name}</span>${bar(+val/max*100,wins)}<span class="measure ${wins?'best':''}">${val}</span><span class="hint ${fail?'fail':''}">${other}</span></div>`}).join('')}</div>`;
}
function fidelity(){
 const {set,metric}=state;
 const rows=fidelityData.map(d=>[d[0],d[2+set][metric],d[1]]).filter(d=>d[1]!=null);
 const captions=[set?'<b>17 vs 22.</b> FROST4 has five fewer strong flips than UD-IQ4_XS on unseen prompts.':'<b>94 vs 125.</b> FROST4 cuts strong flips by about 25% vs UD-IQ4_XS. FROST3.5 cuts them 35% vs IQ3_S and 47% vs IQ3_XXS.',`<b>The worst 1% of positions.</b> Even in this tail, FROST4 drifts less than UD-IQ4_XS (${rows[0][1]} vs ${rows[1][1]}).`,'<b>Full-vocabulary shift.</b> FROST4 has the smaller mean TV. Only these two formats have reported means.',set?'<b>Zero observed flips</b> for FROST4 at this confidence threshold on holdout. That is a sample result, not a guarantee.':'<b>High-confidence errors.</b> Even when the BF16 reference was at least 90% sure of its winner, every listed format changed some predictions.'];
 return tool('Qwen4-35B-A3B',seg('set',['Main','Holdout'],'Evaluation split'))+`<div class="inset"><div class="row hdr">${select('metric',['Strong flips','CVaR 1%','Mean TV','Flips at p ≥ 90%'],'Fidelity metric')}<span>${set?'7,738 positions · 32 prompts':'24,249 positions · 48 prompts'}</span></div>${chart(['Format','Lower ↓',['Flips','Tail TV','TV','Flips'][metric],'GB¹'],rows)}<p class="hint note">¹ Main shard size. Only reported results shown; — = not given.</p></div>`+cap(captions[metric]);
}
function memory(){
 const profiles=[['FROST3','262,144','17.18 GB','22,377 MB',1745,'GPU only','<b>Room to spare.</b> This is the smallest expert shard. It frees 1,176 MB more than FROST3.5, at the cost of more strong flips.'],['FROST3.5','262,144','18.28 GB','23,553 MB',569,'GPU only','<b>57 MB above the safety floor.</b> At 261,888 tokens, decode still reached 189.6 tok/s. Shorter prompts measured 224–238 tok/s.'],['FROST4','131,072','20.46 GB','24,285 MB',-163,'GPU only','<b>Fails even at half context.</b> The peak exceeds usable memory by 163 MB. The source also reports ~304 MB free, inconsistent with that peak. Neither passes 512 MB.'],['FROST4','262,144','20.46 GB','Not reported',756,'65,536 hot tokens','<b>~2.58 GB pinned RAM</b> holds older pages; ~990 MB of hot KV stays on the GPU. Reported decode: 195.6–226.8 tok/s with 23.3 GB host RAM.']];
 const [format,context,shard,peak,free,placement,caption]=profiles[state.mem];
 return tool('VRAM headroom',seg('mem',['3','3.5','4','4 + RAM'],'FROST profile'))+`<div class="inset"><div class="row hdr"><b>${format} · ${context} tokens</b><span>${placement}</span></div><div class="big ${free<512?'fail':''}">${free<0?'163 MB <span class="units">over budget</span>':`~${free.toLocaleString('en-US')} MB <span class="units">free</span>`}</div><div class="bar budget"><i class="hot" style="width:${Math.max(free,0)/19}%"></i><span>0</span><span>1,900 MB</span></div>${facts([['Main weight shard',shard],['Peak VRAM',peak],['Usable after driver & CUDA','24,122 MB']])}</div>`+cap(caption);
}
function tree(serial){
 const nodes=[[20,55],[86,28],[86,82],[150,18],[150,56],[150,94],[216,10],[216,40],[216,72],[216,104],[280,12],[280,48],[280,85],[344,17],[344,54],[344,93],[410,54]];
 const parent=[0,0,0,1,1,2,3,4,4,5,6,7,8,10,11,12,14];
 const path=serial?[0,1]:[0,1,4,7];
 return `<svg class="tree" viewBox="0 0 430 115" role="img" aria-label="${serial?'Serial mode, one token at a time':'Example of one accepted path through 16 proposed nodes'}">${nodes.map(([x,y],i)=>`<path d="M${nodes[parent[i]].join(' ')}L${x} ${y}" fill="none" stroke="${path.includes(i)?'#ed501b':'#dbddd7'}" stroke-width="${path.includes(i)?4:2}"/>`).join('')}${nodes.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="7.5" fill="${!i?'#202323':path.includes(i)?'#f0501c':serial?'#efefeb':'#acb0ac'}"/>`).join('')}</svg>`;
}
function draft(){
 const top=tool('Verification',seg('draft',['Qwen · DFlash-2','Glimmer · Tree'],'Model and drafter'));
 if(state.draft){return top+`<div class="inset"><div class="row hdr"><b>T > 0 · sampling</b>${seg('filter',['Pure temp','top_p = 0.95'],'Sampling filter')}</div>${tree(state.filter)}<div class="row"><div class="big">${state.filter?'~41':'157–167'} <span class="units">tok/s aggregate</span></div><b class="measure">${state.filter?'serial · τ = 1':'graph · 16 nodes'}</b></div></div>`+cap(state.filter?'<b>About 4× slower.</b> Filtering breaks the fused GPU sampler on this Glimmer runner. Any top_k > 0, top_p < 1 or min_p > 0 sends nonzero-temperature sampling to serial mode.':'<b>Tree stays active.</b> With top_k = 0, top_p = 1 and min_p = 0, GPU Gumbel-max stays in the CUDA graph. Greedy also keeps the fast path. Rates are for queued requests.');}
 const speeds=state.temp?[230.4,207.5]:[238.2,186.6];
 return top+`<div class="inset"><div class="row hdr"><b>Decode · tok/s</b>${seg('temp',['Greedy','T = 0.8'],'Draft sampling temperature')}</div>${speeds.map((v,i)=>`<div class="subhead">FROST${i?'4':'3.5'}</div>${[['Plain¹',i?172.3:176.6],['DFlash-2',v]].map(([k,s],j)=>`<div class="speedrow"><span>${k}</span>${bar(s/2.5,j)}<span class="mono">${s}</span></div>`).join('')}`).join('')}<p class="hint">¹ Plain baseline · 300 W, 32K INT8 KV, 128 generated tokens.</p></div>`+cap(state.temp?'<b>Acceptance depends on sampling.</b> FROST4 reached 207.5 tok/s at T = 0.8, up from 186.6 greedy. The plain figures are the same reported baseline.':'<b>176.6 → 238.2 tok/s.</b> The 212 MB DFlash-2 drafter lifts FROST3.5 greedy decode by about 35% on this short test.');
}
const batchData=[['p1 · tree','5,260',[4.62,3.59,166.3],[9.16,7.88,167.7],[18.38,16.65,167.2]],['p8 · fast','1,328',[5.61,1.05,137],[7.08,2.09,216.8],[13.89,8.88,221.1]],['p16','7,334',[6.15,1.59,124.9],[8.17,3.18,188],[12.17,6.40,252.5]],['p16 · fast','1,322',[5.62,1.06,136.7],[7.10,2.11,216.4],[10.04,4.27,306.1]],['p1 · fast','290',[4.68,3.45,164.2],[8.65,7.29,177.6],[17.19,15.63,178.7]]];
function batching(){
 const {n,axis}=state;
 const rows=batchData.map((d,i)=>[d[0],d[n+2][axis].toFixed(axis===2?1:2),d[1],i===4]);
 return tool('Simultaneous requests',seg('n',['4','8','16'],'Number of simultaneous requests'))+`<div class="inset"><div class="row hdr">${select('axis',['Batch wall time','First token · p95','Aggregate tok/s'],'Batch metric')}<span>Glimmer · greedy</span></div>${chart(['Mode',axis===2?'Higher ↑':'Lower ↓',axis===2?'tok/s':'sec','Free MB'],rows,axis===2)}<p class="hint note">p = parallel slots · fast = fast prefill · <span class="fail">290 MB fails the floor.</span> Each request adds ~265 new input tokens and 192 output tokens to a shared ~4,364-token prefix.</p></div>`+cap(['<b>Tree finishes first</b> at 4. But p8 with fast prefill already cuts the 95th-percentile first-token wait from 3.59 to 1.05 s.','<b>Batching takes the lead.</b> p8 fast edges p16 fast by 0.02 s. The tree takes 9.16 s and first-token wait reaches 7.88 s at p95.','<b>p16 fast wins all three metrics.</b> Against the tree, wall time falls from 18.38 to 10.04 s and p95 first-token wait falls from 16.65 to 4.27 s.'][n]);
}
function host(){
 const top=tool('Host work',seg('host',['CPU cores','Chat archive'],'Host experiment'));
 if(state.host)return top+`<div class="inset"><div class="hdr">4,648 tokens · 55.0 MB of INT8 KV state</div><div class="flow"><div>Park<small>60.4 ms</small></div>${arrow}<div>Pinned RAM<small>0 disk writes</small></div>${arrow}<div>Restore<small>19.3 ms</small></div></div><div class="subhead">Time to first token</div><div class="speedrow"><span>Cold</span>${bar(100)}<b>0.909 s</b></div><div class="speedrow"><span>Restored</span>${bar(100*.215/.909,true)}<b>0.215 s</b></div></div>`+cap('<b>4.2× faster first token.</b> Restore includes a 2.50 ms PCIe transfer and 8.5 ms draft-window rebuild. Follow-up decode reached 265.6 tok/s.');
 const split=state.split;
 return top+`<div class="inset"><div class="row hdr"><b>Two services</b>${seg('split',['Shared','Partitioned'],'CPU core sets')}</div><div class="duo">${['Decode','Prefill'].map((name,i)=>`<div><p class="hint">${name}</p><div class="big">${(split?[263,2930]:[145,1524])[i].toLocaleString('en-US')} <span class="units">tok/s</span></div>${bar(split?100:i?52:55,split)}<span class="mono">${split?i?'+92%':'+81%':'Baseline'}</span></div>`).join('')}</div>${facts([['Scheduling wait per request',split?'1.4 ms':'2,743 ms'],['CPU sets',split?'Non-overlapping':'Competing']])}</div>`+cap(split?'<b>Less waiting, same GPU.</b> These gains were measured for one worker in a two-process test. They are not additional multipliers for the Qwen results.':'<b>Overlapping CPU work</b> leaves the GPU waiting for data. Switch to partitioned cores to isolate the services.');
}
const views=[hardware,frost,fidelity,memory,draft,batching,host];
const info={
 sms:['82 streaming multiprocessors',`An SM is a group of execution units with its own shared memory and register file. Ampere’s Tensor Cores accelerate matrix products within these units. Tundra’s FROST layout targets their native K32 integer instructions.`,0],
 ram:['24 GB of GDDR6X',`The RTX 3090 has 24,576 MB of video memory. The reported usable budget after driver and CUDA overhead is about 24,122 MB. The guide uses a further 512 MB reserve to avoid running out during temporary allocations.`,3],
 bw:['936 GB/s of bandwidth',`That is the approximate peak rate for reading and writing local GPU memory. Generating one token at a time repeatedly fetches billions of active weights. Draft verification does more work per read.`,4],
 glossary:['Glossary',`<h3>MoE · mixture of experts</h3><p>The model routes each token to a subset of its specialized networks. About 3B of Qwen’s 35B parameters are active per token.</p><h3>Prefill & decode</h3><p>Prefill processes input tokens. Decode generates new tokens. Throughput is measured in tokens per second (tok/s).</p><h3>GGUF & quantization</h3><p>GGUF stores tensors and model metadata. Quantization approximates weights with fewer bits. FROST is Tundra’s family of GGUF encodings.</p><h3>FP16, BF16, INT8 & K32</h3><p>FP16 and BF16 are 16-bit floating-point formats. INT8 uses 8-bit integers. K32 means the matrix instruction accumulates 32 pairs of multiplied values per output element.</p><h3>SM, warp & register</h3><p>A streaming multiprocessor schedules groups of 32 threads called warps. Registers are the threads’ fastest working storage. Shared memory is on-chip space that threads can access together.</p><h3>KV cache</h3><p>Stored attention keys and values let a model use earlier tokens without processing the entire sequence again. Pinned RAM stays in host memory for efficient transfers to and from the GPU.</p><h3>TTFT p95 & aggregate rate</h3><p>95% of requests receive a first token by the p95 time. Aggregate throughput counts all outputs across requests, not each user’s speed.</p>`],
 notes:['Source notes',`<h3>How Tundra Optimizes Ampere GPUs</h3><p>This guide uses the supplied Tundra v0.3.0 report for one RTX 3090 (SM86). These are reported observations, not new measurements or guaranteed rates. The illustration and token paths are schematic.</p><p><b>Qwen4-35B-A3B:</b> 238.2 tok/s was a short greedy DFlash-2 run with FROST3.5. At 261,888 input tokens the report gives 189.6 tok/s. Maximum context and peak speed are separate observations.</p><p><b>Muse-Glimmer-1.5-30B:</b> the tree, filtering and concurrency tests concern this different model. Batch comparisons are greedy, Q8 KV on a 300 W card. At 16 requests, p8 fast is slightly behind p16 fast; at eight, p8 fast is marginally ahead.</p><p><b>Memory caveat:</b> the FROST4 GPU-only peak and reported free memory disagree. Both fail the reserve. Shard sizes are file sizes, not total VRAM use. Units are as reported.</p><a href="./SOURCE.md" target="_blank" rel="noopener">Open original report (.md) ↗</a>`]
};
function render(){
 const [label,title,text,take,question,answer]=copy[chapter];
 $('#nav').innerHTML=`<button class="menu mobile" aria-expanded="false" aria-controls="tablist"><span class="number">0${chapter+1} / 07</span>${names[chapter]}${icon('down')}</button><button class="arrow mobile prev" aria-label="Previous chapter" data-go="${chapter-1}" ${chapter===0?'disabled':''}>${arrow}</button><button class="arrow mobile" aria-label="Next chapter" data-go="${chapter+1}" ${chapter===6?'disabled':''}>${arrow}</button><div class="tabs" id="tablist">${names.map((v,i)=>`<button data-go="${i}" ${chapter===i?'aria-current="step"':''}><span class="number">0${i+1}</span>${v}</button>`).join('')}</div>`;
 $('#lesson').innerHTML=`<section class="copy"><div class="eyebrow">${icon('chip')}${label}</div><h2 id="lesson-title" tabindex="-1">${title}</h2><p>${text}</p><p class="take">${take}</p>${details(question,answer)}</section><section class="panel" aria-label="Interactive example">${views[chapter]()}</section>`;
 $('#back').innerHTML=arrow+(chapter===0?'Overview':names[chapter-1]);$('#back').dataset.go=chapter-1;
 $('#next').innerHTML=(chapter===6?'Back to overview':'Next: '+names[chapter+1])+arrow;$('#next').dataset.go=chapter===6?-1:chapter+1;
 $('#progress').textContent=`0${chapter+1} / 07`;
}
function go(i){chapter=Math.max(0,i);render();if(i<0){scrollTo(0,0);$('.header-inner button').focus({preventScroll:true});return;}$('#chapters').scrollIntoView();$('#lesson-title').focus({preventScroll:true});}
function refresh(sel){$('.panel').innerHTML=views[chapter]();const el=$(sel);if(el)el.focus({preventScroll:true});}
function show(id){const [title,body,to]=info[id];$('#dialog-title').textContent=title;$('.dbody').innerHTML=to==null?body:para(body)+`<button class="jump" data-go="${to}">Explore ${names[to]} ${arrow}</button>`;$('dialog').showModal();$('dialog').scrollTop=0;}
function toggleMenu(open){$('.tabs').classList.toggle('open',open);$('.menu').setAttribute('aria-expanded',String(open));}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');
 if(b?.classList.contains('menu')){toggleMenu(!$('.tabs').classList.contains('open'));return;}
 toggleMenu(false);
 if(e.target===$('dialog')||b?.id==='close'){$('dialog').close();return;}
 if(!b)return;
 const {go:dest,key,i,info:id}=b.dataset;
 if(id)show(id);
 else if(dest!=null){$('dialog').close();go(+dest);}
 else if(key){state[key]=+i;refresh(`button[data-key="${key}"][data-i="${i}"]`);}
 else if(b.id==='motion'){paused=!paused;refresh('#motion');}
});
document.addEventListener('change',e=>{const key=e.target.dataset.key;if(key){state[key]=+e.target.value;refresh(`select[data-key="${key}"]`);}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('.tabs.open')){toggleMenu(false);$('.menu').focus();}});
render();