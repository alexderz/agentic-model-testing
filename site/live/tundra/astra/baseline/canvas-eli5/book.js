const $=q=>document.querySelector(q);
const icon=id=>`<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${id}"/></svg>`;
const races={4:[4.62,5.62],8:[9.16,7.08],16:[18.38,10.04]};
function raceCopy(n){return n===4?'Four friends ask Pip for stories. Guessing ahead for one friend at a time finishes first. What if eight friends ask at once?':`With ${n} friends, working together wins! The card can use the same numbers for several stories at once. Now it has real work to do instead of guessing ahead.`}
const pages=[
 {name:'Pack small',draw:pileScene,button:'Pack the boxes',undo:'Unpack',icon:'pack',
  title:['Big brain, tiny card','Short codes save space'],
  copy:['Pip’s story-writing AI is made of 35 billion numbers. His graphics card has just 24 GB of room. Can a program called Tundra pack them all in?',
  'Imagine a tiny sticker that means “about 10” for both 9 and 11. Tundra uses short codes like that. The numbers get a little less exact, but now they fit!'],
  alt:['Pip the penguin eyes a wobbly pile of number boxes on an RTX 3090.','The pile shrinks into tiny coded boxes on the card.'],
  notes:`<h2 id="noteTitle">How FROST packs the numbers</h2>
  <p>Tundra is software for running AI models. Here the model is Qwen4-35B-A3B. Its learned numbers are <b>weights</b>. Most belong to specialized helpers called experts.</p>
  <p>FROST stores approximate values using compact blocks and learned lookup tables. For 128 expert weights, FROST3 needs 60 bytes and FROST4 needs 74. FROST3.5 mixes them: it spends extra bits on the output of each expert, where errors travel into later layers.</p>
  <p><b>Smaller isn’t always better.</b> Across 24,249 positions, FROST4 changed 94 confident predictions relative to the high-precision reference. FROST3.5 changed 162, but shrank the main model file from 20.46 to 18.28 GB.</p>
  <p>On the RTX 3090, Tundra decodes these blocks in fast shared memory and feeds the card’s INT8 math units. Skipping the usual expansion to 16-bit numbers in registers leaves more room to work.</p>`},
 {name:'Pick helpers',draw:helperScene,button:'Wake helpers',undo:'Let them nap',icon:'bolt',
  title:['Who knows about snow?','Just the right helpers'],
  copy:['Imagine the AI has 10,240 little helpers. Each knows how to do a different job. Does Pip need to wake them all to write the next bit of a story?',
  'Nope! The AI picks just a few helpers for each little piece of a word. The rest can nap right on the card. Less work means a faster answer.'],
  alt:['Twelve little robots stand in for the AI’s many sleeping helpers.','Three robots light up while the others snooze.'],
  notes:`<h2 id="noteTitle">A few experts at a time</h2><p>This is a <b>mixture of experts</b>. There are 256 experts in each of 40 layers. A learned router picks a small subset in each layer for each token (a word, piece of a word or symbol). The robots are an illustration, not the routing ratio. Experts don’t have assigned school subjects.</p>
  <p>Only about <b>3 billion of 35 billion parameters</b> are active per token, including the shared parts that always run. Tundra keeps those shared layers at higher precision and keeps all 10,240 experts in graphics memory during generation. Otherwise a newly selected expert might need a slow trip from the computer’s main memory.</p>`},
 {name:'Make room',draw:memoryScene,button:'Move the books',undo:'Move back',icon:'move',
  title:['Room for the story?','A shelf next door'],
  copy:['Pip needs space to keep track of the story so far. But the AI also uses a big set of look-up books. Where can those books go?',
  'Tundra puts the books in the computer’s own memory, called RAM. The card keeps the helpers close and has room for story notes, even for a very long chat.'],
  alt:['Reference books occupy the shelf over the card. The RAM shelf is empty.','The books move to RAM. Story notes now sit on the card.'],
  notes:`<h2 id="noteTitle">What lives where?</h2><p>The “books” are a 10.73 GB table of word-pattern lookups, kept in system RAM. The CPU handles images, too. The card holds the experts, shared layers, draft model and working buffers. The story notes are the <b>KV cache</b>, saved calculations about earlier tokens.</p>
  <p>With FROST3.5, a 262,144-token window fits with the cache on the GPU. Reported peak usage: <b>23,553 of 24,122 MB</b> available, leaving 569 MB free, just above the 512 MB safety margin. The bigger FROST4 can keep older notes in pinned RAM instead.</p>
  <p>Inactive chats can also park in RAM rather than on disk. In one example, restoring a chat reduced the wait for the first new token from 0.909 to 0.215 seconds.</p>`},
 {name:'Guess ahead',draw:guessScene,button:'Check the guess',undo:'Guess again',icon:'check',
  title:['Can Pip slide on cake?','One check, three words'],
  copy:['A tiny helper guesses a few words ahead. The big AI can check them together instead of fetching its numbers for each word. What will it keep?',
  'The big AI keeps “slide on” but swaps “cake” for “ice.” In one test, guessing helped it write about 238 word pieces in a second instead of 177!'],
  alt:['A draft reads “Pip can slide on cake.”','The first two guesses get checks. Ice replaces cake.'],
  notes:`<h2 id="noteTitle">Guessing without giving up control</h2><p>When writing for one person, the card often waits for weights to arrive from its own memory. The 212 MB DFlash-2 draft model proposes a few tokens. The main model checks them in one pass, reusing weights. It keeps the matching prefix, corrects the first miss and discards guesses after it.</p>
  <p>In one FROST3.5 test, generation rose from <b>176.6 to 238.2 tokens per second</b>. With the model always choosing the most likely token, drafting gave identical output in 36 prompt pairs. That comparison is drafting on versus off, not compressed versus uncompressed.</p>
  <p>On a different model, Muse-Glimmer, PASTree-16 checks several possible continuations together. On that specific runner, filters such as top-p 0.95 turn off the fast draft path, cutting throughput to about 41 tokens per second.</p>`},
 {name:'Team up',draw:raceScene,title:['A race to finish','A race to finish'],
  notes:`<h2 id="noteTitle">When does teamwork win?</h2><p>Here the model switches to <b>Muse-Glimmer-1.5-30B</b>. Each friend gets 192 output tokens. The bars show seconds until <b>everyone</b> finishes, not how long one person waits for the first token. Shorter is better.</p>
  <p>One at a time uses tree drafting. Together uses continuous batching with fast prompt processing and no drafting, using 8 slots for 8 friends and 16 slots for 4 or 16. At 16 requests, batching raises total throughput from <b>167.2 to 306.1 tokens/s</b>. That’s shared across the group.</p>
  <p>Fast prompt processing takes about 6 GB of working space here. Combining it with the single-slot drafter left only 290 MB free, below the 512 MB margin. Tundra also keeps separate services on different CPU cores so they don’t have to fight for a turn.</p>`}
];
let current=0, friends=4;
const tried=pages.map(()=>false), narrow=matchMedia('(max-width:760px)');
const steps=$('.steps'), dialog=$('dialog');
steps.innerHTML=pages.map((p,i)=>`<button aria-label="Page ${i+1}: ${p.name}"><b>${i+1}</b><span>${p.name}</span></button>`).join('');
$('#background').innerHTML=landscape();
function paint(){
 const p=pages[current], done=tried[current], n=Number(done);
 $('#art').setAttribute('viewBox',narrow.matches?'195 -52 700 524':'0 0 1100 420');
 $('#actors').innerHTML=p.draw(done,narrow.matches);
 $('#art').setAttribute('aria-label',p.alt?p.alt[n]:`For ${friends} friends, one at a time takes ${races[friends][0]} seconds and together takes ${races[friends][1]} seconds.`);
 $('#eyebrow').textContent=`TRICK ${current+1} OF ${pages.length}`;
 $('h1').textContent=p.title[n];
 $('#explain').textContent=p.copy?p.copy[n]:raceCopy(friends);
 const toggle=$('#action');
 toggle.hidden=!p.button;
 if(p.button){toggle.innerHTML=icon(done?'again':p.icon)+(done?p.undo:p.button);toggle.classList.toggle('done',done)}
 $('#race').hidden=!!p.button;
 document.querySelectorAll('#race button').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.n)===friends));
 [...steps.children].forEach((b,i)=>{
   if(i===current)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
   b.classList.toggle('past',i<current);
 });
 $('#back').disabled=current===0;
 $('#back').setAttribute('aria-label','Back');
 $('#next').innerHTML=current===pages.length-1?'Again'+icon('again'):'Next'+icon('arrow');
}
function jump(i){
 if(i===pages.length){i=0;friends=4;tried.fill(false)}
 current=i;paint();
 if(document.querySelector('article').getBoundingClientRect().top<0)window.scrollTo(0,0);
}
[...steps.children].forEach((b,i)=>b.onclick=()=>jump(i));
$('#action').onclick=()=>{tried[current]=!tried[current];paint()};
$('#next').onclick=()=>jump(current+1);
$('#back').onclick=()=>jump(current-1);
$('#notesOpen').onclick=()=>{$('#noteText').innerHTML=pages[current].notes;dialog.showModal();dialog.scrollTop=0};
$('#close').onclick=()=>dialog.close();
dialog.onclick=e=>{
 if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}};
for(const b of document.querySelectorAll('#race button'))b.onclick=()=>{friends=Number(b.dataset.n);paint()};
narrow.addEventListener('change',paint);
paint();

function scenePip(small,done,speech){return pip(small?331:287,356,small?.77:.88,done)+say(small?326:182,small?48:69,speech,small?1.08:1.04)+star(small?410:402,144,.76)}
function helperScene(done,small){
 const bots=times(12,i=>{
  const awake=done&&[1,7,8].includes(i);
  return group(68+i%4*100,73+Math.floor(i/4)*94,`<g class="${awake?'wake':''}">${rect(-44,-41,88,82,awake?'#fff596':'#31537b',13,3)}
  <path d="M0 -15v-11"/>${ellipse(0,-28,6,6,awake?'#ff954e':'#a7b8cf',3)}
  ${rect(-31,-18,62,48,awake?colors[i%5][0]:'#a8c4d5',13,3)}${rect(-24,-10,48,27,'#152943',10,2)}
  ${awake?ellipse(-10,3,4,7,'#fff')+ellipse(10,3,4,7,'#fff'):'<path d="M-16 4q5 6 10 0m12 0q5 6 10 0" stroke="#b3e1ef" stroke-width="3" fill="none"/>'}</g>`)
 });
 return scenePip(small,done,done?'Hi, team!':'Who’s up?')+group(small?435:461,small?48:23,`${shadow(218,335,243)}${rect(10,8,432,330,'#1c7e86',25,4)}${rect(0,0,432,330,'#4ddac6',25,4)}${bots}<path d="M171 312h90" stroke-width="8" stroke="#166270"/>${star(444,26,.98)}${star(5,295,.8)}`,small?.95:1)
}
function memoryScene(done,small){
 const books=times(4,i=>group(i*33,0,`${rect(0,-75+i%2*9,31,75-i%2*9,colors[i][0],3,3)}<path d="M6 -50h19M6 -10h19" stroke="white"/>`));
 const notes=times(3,i=>group(26+i*34,0,`${rect(-23,-68,57,68,'#fffcf0',4,3)}<path d="M-11 -50h31m-31 12h31m-31 12H9" stroke="#6daae0"/>`,1,i*8-8));
 return scenePip(small,done,done?'More room!':'No room!')+group(small?433:450,small?56:36,`${shadow(225,319,248)}
 ${rect(0,114,213,203,'#25929b',16)}${rect(236,114,213,203,'#8d6add',16)}
 ${rect(0,0,213,296,'#73e3cc',16)}${rect(236,0,213,296,'#c3afff',16)}
 ${text(106,44,'Card',34)}${text(343,44,'RAM',34)}
 ${[0,236].map(x=>rect(x+14,60,185,107,'#f9f7e9',6)+rect(x+14,183,185,96,'#304c70',6)).join('')}
 ${group(done?278:42,165,`<g class="pop">${books}</g>`)}
 ${done?group(46,165,`<g class="reveal">${notes}</g>`):''}
 ${gpu(34,202,.41,done)}${rect(269,211,150,45,'#6ad9ae',4)}${times(4,i=>rect(278+i*35,220,27,20,'#243658',2,2)+rect(280+i*35,248,23,7,'#ffcd46',1,1))}
 ${star(454,50)}${star(-3,175,.8)}`,small?.93:1)
}
function guessScene(done,small){
 const words=['slide','on',done?'ice':'cake'];
 const slips=words.map((w,i)=>group([4,167,273][i],102,`<g class="${done?'wake':''}" style="animation-delay:${i*.12}s">${rect(0,0,[150,91,145][i],87,done?'#8ee9c2':'#ffdc75',16,4)}${text([75,45,72][i],56,w,38)}${done?group([75,45,72][i],-7,`${ellipse(0,0,19,19,i===2?'#ffdc75':'#32c797',3)}<path d="M-8 0l6 6L8 -5" fill="none" stroke-width="4"/>`):''}</g>`)).join('');
 return scenePip(small,done,done?'Much better!':'Cake?!')+group(small?437:468,small?61:38,`${shadow(210,323,218)}${rect(-10,16,445,293,'#497aed',26,4)}${rect(-19,5,445,292,'#fffdf5',26,4)}${text(198,65,'Pip can …',40)}${slips}
 ${done?`<g class="reveal">${text(342,253,'cake',33,'#6c5362')}<path d="M296 245l90 -8" stroke="#e4523b" stroke-width="6"/>${text(141,252,'Kept both!',26)}</g>`:text(202,253,'A little helper’s guess',28)}
 ${star(-14,75,.93)}${star(433,269,.95)}`,small?.96:1)
}
function raceScene(_,small){
 const figures=races[friends];
 const rows=figures.map((t,i)=>group(0,0,`${text(205,102+i*105,`${i?'Together':'One at a time'}: ${t.toFixed(2)} s`,28)}<g class="bar">${rect(18,118+i*105,375*t/Math.max(...figures),42,i?'#4edac0':'#ffbd56',11,3)}</g>`)).join('');
 return scenePip(small,true,friends+' friends!')+group(small?451:479,small?56:28,`${shadow(207,331,242)}${rect(20,188,36,142,'#cb773d')}${rect(360,188,36,142,'#cb773d')}${rect(-17,0,449,299,'#f9b555',17,4)}${rect(-6,10,427,276,'#fffef6',10,3)}${text(205,53,'Time to finish',32)}${rows}${star(-14,67)}${star(438,231,.8)}`,small?.94:1)
}
