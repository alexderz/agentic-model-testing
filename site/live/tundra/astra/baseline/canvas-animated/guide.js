const $=id=>document.getElementById(id);
const arrow=`<svg viewBox="0 0 24 24" class="icon"><path d="M5 19 19 5M6 5h13v13"/></svg>`;
const pages=[
 ['Overview','The big picture','35 billion<br>parameters.<br><em>One GPU.</em>'],
 ['Silicon','The silicon mismatch','Skip the<br><em>FP16 detour.</em>'],
 ['FROST','Weight packing','Spend bits<br><em>where they<br>matter.</em>'],
 ['Fidelity','Model fidelity','Count the<br><em>confident<br>flips.</em>'],
 ['Memory','The VRAM budget','Keep experts<br><em>on the GPU.</em>'],
 ['Drafting','Speculative decoding','Guess ahead.<br><em>Verify once.</em>'],
 ['Batching','The crossover','When real<br>requests<br><em>take over.</em>'],
 ['Host','CPU scheduling','Give each<br>worker<br><em>room.</em>']
];
const hash=i=>pages[i][0].toLowerCase();
const num=i=>String(i+1).padStart(2,'0');
const state={profile:1,set:0,draft:0,users:2,cores:1};
let current,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
const metrics=(items)=>`<div class="metrics">${items.map(([v,l])=>`<div class="metric"><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
const choices=(key,items)=>`<div class="choices" role="group" aria-label="Choose comparison">${items.map((l,i)=>`<button class="choice" data-key="${key}" data-index="${i}" aria-pressed="${state[key]===i}">${l}</button>`).join('')}</div>`;
function render(change=true){
 const [short,section,title]=pages[current];
 const [description,drawing,facts]=current===0?[
 'Tundra keeps all 10,240 experts on one RTX 3090. Each token lights up just a subset, using about 3 billion parameters.',stack(),[['220+','Tokens / sec'],['262K','Context'],['24 GB','VRAM']]
 ]:[silicon,packing,fidelity,memory,drafting,batching,host][current-1]();
 $('stage').classList.toggle('intro',!current);
 $('copy').innerHTML=`<div class="eyebrow"><span class="num">${num(current)} <span class="slash">/</span> 08</span> ${section}</div><h1>${title}</h1><p class="lead">${description}</p>${facts?metrics(facts):''}${current?`<button class="detail" id="detail" aria-haspopup="dialog">Field notes ${arrow}</button>`:''}`;
 if(current)$('detail').onclick=()=>panel(section,deepDive(current));
 document.body.classList.toggle('still',paused);
 $('visual').innerHTML=drawing;
 $('visual').querySelectorAll('.choice').forEach(b=>b.onclick=()=>{
  const {key,index}=b.dataset;
  if(state[key]===+index)return;
  state[key]=+index;render(false);$('visual').querySelectorAll('.choice')[index].focus({preventScroll:true});
 });
 if(change){
  for(const el of [$('copy'),$('visual')]){el.classList.remove('enter');void el.offsetWidth;el.classList.add('enter')}
  document.title=`${section} — Tundra GPU field guide`;
  document.querySelectorAll('.station').forEach((b,i)=>{if(i===current)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current')});
  $('prev').disabled=!current;
  $('next').title=current===7?'Back to overview':'Next chapter';$('next').setAttribute('aria-label',$('next').title);
  $('next').innerHTML=`<svg class="icon" viewBox="0 0 24 24"><path d="${current===7?'M3 11 12 3l9 8m-16-1v11h5v-7h4v7h5V10':'M4 12h16m-7-7 7 7-7 7'}"/></svg>`;
  window.scrollTo(0,0);
 }
 $('announce').textContent=`${section}. ${description}`;
}
function panel(title,html){$('paneltitle').textContent=title;$('notes').innerHTML=html;$('panel').showModal();$('panel').scrollTop=0}
$('close').onclick=()=>$('panel').close();
$('panel').onclick=e=>{if(e.target===$('panel')){let r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}};
$('menu').onclick=()=>{
 panel('Chapters',pages.map(([n,l],i)=>`<button class="chapterlink" ${current===i?'aria-current="step"':''}><span>${num(i)}</span>${l}${current===i?arrow:''}</button>`).join(''));
 document.querySelectorAll('.chapterlink').forEach((b,i)=>b.onclick=()=>{$('panel').close();go(i)});
};
function go(i){if(i>=0&&i<pages.length)location.hash=hash(i)}
function route(){current=Math.max(0,pages.findIndex((_,i)=>hash(i)===location.hash.slice(1)));render()}
$('track').innerHTML=pages.map(([name,l],i)=>`<button class="station" aria-label="${num(i)} ${l}">${name}</button>`).join('');
document.querySelectorAll('.station').forEach((b,i)=>b.onclick=()=>go(i));
$('next').onclick=()=>go((current+1)%8);$('prev').onclick=()=>go(current-1);
function sync(){
 if(!paused)document.body.classList.remove('still');
 document.body.classList.toggle('paused',paused);
 $('play').innerHTML=`<svg viewBox="0 0 24 24" class="icon"><path d="${paused?'M7 3.8 20 12 7 20.2Z':'M6 5h4v14H6zM14 5h4v14h-4z'}"/></svg>`;
 $('play').title=paused?'Play animation':'Pause animation';$('play').setAttribute('aria-label',$('play').title);
}
$('play').onclick=()=>{paused=!paused;sync()};$('replay').onclick=()=>{paused=false;sync();render(false)};
addEventListener('keydown',e=>{
 if($('panel').open||e.altKey||e.metaKey||e.ctrlKey)return;
 if(e.key==='ArrowRight')go(current+1);if(e.key==='ArrowLeft')go(current-1);
 if(e.code==='Space'&&e.target===document.body){e.preventDefault();$('play').click()}
});
addEventListener('hashchange',route);sync();
window.addEventListener('DOMContentLoaded',route);
