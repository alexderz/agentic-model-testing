const $ = s => document.querySelector(s);
const scene = $('#scene'), action = $('#action'), dialog = $('dialog');
const pages = [
 ['Big AI, tiny backpack','How does Tundra fit a huge AI on one graphics card?',
  '<strong>Hi, I’m Pip!</strong> My backpack is like the card’s memory. These ice blocks hold what the AI learned. They’re too big to fit!', 'Shrink the blocks','start'],
 ['Tiny codes, fast math','Tundra’s packing trick is called FROST. Long numbers get short codes.',
  'The card can do math fast with tiny codes. They lose a little detail, so I keep more where mistakes matter most.', 'Pack the bag','compressed'],
 ['Keep helpers close','The AI has 10,240 helpers. Only a few help with each bit of text.',
  'All the helpers fit in my fast backpack! The big word book stays in the computer’s roomier memory. Its main chip takes care of pictures.', 'Try a guess','loaded'],
 ['Guess, then check','A little helper guesses a few words ahead. The big AI checks them all in one go.',
  'In our example, the big AI would say “Snow is cold and white.” Look at the helper’s guess. Which word needs fixing?', 'Check the guess','draft'],
 ['A whole flock of friends','Should we answer one friend at a time or work on lots of answers together?', '', 'Quiz me','race'],
 ['Pip’s pop quiz','', '', 'Check answer','quiz']
];
const notes = [
 ['What’s in the backpack?',`Tundra is software that helps an AI run on a graphics card, or GPU. The backpack is the GPU’s fast local memory (VRAM). The ice blocks stand for the numbers the model learned, called weights.`,`The example is Qwen4-35B-A3B on a 24 GB RTX 3090. About 3 billion of its 35 billion parameters are active for each token, a piece of text such as a word or part of one. The card also needs space for conversation history and working memory.`],
 ['What does FROST shrink?',`FROST packs the expert weights into small codes. A learned lookup table turns the codes into numbers close to the originals. On the RTX 3090, Tundra unpacks them in fast shared memory for 8-bit integer math, instead of expanding them into 16-bit floats in each thread’s workspace.`,`FROST3 packs 128 weights into 60 bytes. FROST4 uses 74. FROST3.5 mixes them: the expert’s final output gets extra precision because its errors travel into later layers. Always-used shared layers keep higher precision.`,`The trade-off is real. On 24,249 test positions, the smaller FROST3.5 changed 162 confident top choices versus the reference model. FROST4 changed 94, compared with 125 for the conventional UD-IQ4_XS format. Fewer changes mean closer agreement, not necessarily better answers.`],
 ['Where does everything go?',`Tundra keeps all 10,240 experts on the GPU while generating. A 10.73 GB word-pattern table lives in system RAM. The CPU processes images, but the resulting image tokens still take up context space.`,`With FROST3.5, the card held the full 262,144-token conversation window. Near that limit it had about 569 MB free, just above the 512 MB safety margin. It generated 189.6 tokens per second after reading 261,888 tokens.`,`With the larger FROST4, older conversation notes can move to system RAM instead of displacing experts. Inactive chats can also wait there without writing to disk. Giving separate AI services their own CPU cores avoids fights over the same resources.`],
 ['Does guessing change the answer?',`The small DFlash-2 model drafts a few tokens. The full model checks them in one pass, reusing the same weights. It keeps the matching start, corrects the first mismatch and discards any guesses after it. The snow sentence is an illustration.`,`In the Qwen FROST3.5 short test, drafting raised speed from 176.6 to 238.2 tokens per second. When always choosing the most likely token, all 1,920 tokens across 36 test pairs matched with and without drafting. That compares the same packed model, not the uncompressed original.`,`On a different model, Muse-Glimmer, PASTree-16 checks a tree of possible continuations. On that runner, filtering the choices with top_p = 0.95 forced a slower path, about 41 instead of 157 to 167 tokens per second.`],
 ['When does a batch win?',`These are seconds until all requests finish on Muse-Glimmer-1.5-30B, not Qwen. Each has a shared cached start and 192 new output tokens. The single slot uses tree guessing. A batch uses real requests together, with fast prompt processing and no drafting.`,`With 4 requests, the single slot finished in 4.62 s versus 5.61 s for 8 slots. With 8, it took 9.16 s versus 7.08 s for 8 slots. With 16, it took 18.38 s versus 10.04 s for 16 slots. The illustration uses the faster tested batch size for each group.`,`At 16 requests, total output rose from 167.2 to 306.1 tokens per second across all users. Faster prompt processing costs about 6 GB of workspace. Combining it with single-slot drafting left only 290 MB free, below the safety margin.`],
 ['What should I remember?',`The memory budget and the speed limit are connected. Pack weights carefully, keep frequently needed experts close, and use the computer’s other memory for less urgent work.`,`One conversation can leave the math units waiting for data, so guesses give them useful work. A crowd already supplies plenty of work. The crossover depends on the model, settings and workload. More than 220 tokens per second was measured in specific runs, not every situation.`]
];
const questions = [
 ['What helps those big ice blocks fit in my backpack?', ['Short codes','Longer names'],0,'FROST packs the numbers into short codes and keeps extra detail where it counts.'],
 ['Who gets the last word when a little helper guesses?', ['The helper','The big AI'],1,'The big AI checks the guesses. It can keep the good ones and fix a mistake.'],
 ['In our race, how did 16 friends finish fastest?', ['One by one','Together'],1,'All those friends gave the card enough work to do at once. A batch won the race!']
];
let page=0, checked=false, count=4, round=0, answer=null, right=false;
const img=(name,cls='')=>`<img alt="" src="assets/${name}.png" class="${cls}">`;
const shade=cls=>`<div class="shadow ${cls}"></div>`;
const sparks=(n=5)=>Array.from({length:n},(_,i)=>`<i class="spark s${i+1}"></i>`).join('');
const flock=n=>`<div class="group">${img('happy').repeat(Math.min(n,8))}</div>`+(n>8?`<div class="group rear">${img('pip').repeat(n-8)}</div>`:'');
function options(label,values,selected){
 return `<div role="radiogroup" aria-label="${label}" class="segment">${values.map((v,i)=>`<label><input type="radio" name="choice" value="${i}" ${i===selected?'checked':''}><span>${v}</span></label>`).join('')}</div>`;
}
function say(text,button){
 $('#words').innerHTML=text;
 $('#action span').textContent=button;
}
function announce(extra=''){
 $('#announce').textContent=[extra,$('#words').textContent,$('#action span').textContent].join(' ');
}
function race(){
 const [one,many]=({4:['4.62','5.61'],8:['9.16','7.08'],16:['18.38','10.04']})[count];
 $('.result').innerHTML=`<span>One by one: ${one} s</span><span>Together: ${many} s</span>`;
 $('#friends').innerHTML=flock(count);
 const msg = count===4?'<strong>One by one wins!</strong> With four friends, guessing ahead is faster. A bigger flock changes the race. Try eight friends.':count===8?'<strong>Together wins!</strong> Eight questions keep the card busy without guessing. It can answer in a group called a batch.':'<strong>Together wins!</strong> With sixteen friends, the whole flock finishes in about 10 seconds instead of 18.';
 say(msg,pages[4][3]);
}
function quiz(){
 const [prompt,choices]=questions[round];
 $('#lead').textContent=prompt;
 scene.innerHTML=shade('under')+img('pip','pip')+`<div class="shelf">${options('Your answer',choices,null)}</div><div class="mystery" aria-hidden="true"><i></i><i></i><i></i></div>`+flock([3,5,7][round])+sparks(1);
 say(`<strong>Question ${round+1} of ${questions.length}.</strong> ${['Pick the trick we used to make room for everything.','What happens if a guess doesn’t match?','Think about what happened when the whole flock showed up.'][round]}`,'Check answer');
 action.disabled=true;
}
function show(i){
 page=i;checked=false;round=0;answer=null;right=false;action.disabled=false;
 const [title,lead,text,label,cls]=pages[i];
 $('#title').textContent=title;$('#lead').textContent=lead;say(text,label);
 scene.className=cls;
 scene.innerHTML=shade('under')+img('pip','pip');
 if(i<3)scene.insertAdjacentHTML('beforeend',shade('middle')+img('pack','bag')+shade('end'));
 if(i<2)scene.insertAdjacentHTML('beforeend',`<div class="blocks">${img('ice').repeat(6)}</div>`+sparks()+(i?img('ice','bigdemo')+'<svg class="down" aria-hidden="true"><use href="#arrow"/></svg>':''));
 if(i===2)scene.insertAdjacentHTML('beforeend',`<div class="tiny">${img('happy').repeat(3)}</div>`+img('sled','sled')+sparks(3));
 if(i===3)scene.insertAdjacentHTML('beforeend','<div class="shelf guess">Snow is<div class="tokens"><span>cold</span><span>and</span><span>hot</span></div></div>'+sparks(1));
 if(i===4){
  scene.insertAdjacentHTML('beforeend',`<div class="shelf">${options('Number of friends',['4 friends','8 friends','16 friends'],[4,8,16].indexOf(count))}<div class="result"></div></div><div id="friends"></div>`);race();
 }
 if(i===5) quiz();
 $('#back').disabled=i===0;$('#next').disabled=i===pages.length-1;
 [...$('#steps').children].forEach((b,k)=>{b.classList.toggle('done',k<i);if(k===i)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current')});
 announce(`${i+1} of ${pages.length}. ${title}. ${$('#lead').textContent}`);
}
scene.addEventListener('change',e=>{
 const n=Number(e.target.value);
 if(page===4){count=[4,8,16][n];race();announce($('.result').textContent)}
 else if(page===5){answer=n;action.disabled=false;}
});
action.onclick=()=>{
 if(page===3&&!checked){
  checked=true;$('.tokens').classList.add('checked');$('.tokens').innerHTML='<span>cold ✓</span><span>and ✓</span><span>white</span>';
  $('.pip').src='assets/happy.png';
  say('<strong>Two right, one fix!</strong> The big AI kept “cold and” and changed “hot” to “white.” It only needed one trip to the backpack to check all three.','Invite friends');announce();return;
 }
 if(page===5){
  if(right){
   if(++round===questions.length){count=4;show(0);return}
   answer=null;right=false;quiz();announce($('#lead').textContent);return;
  }
  right=answer===questions[round][2];
  if(right){
   $('.pip').src='assets/happy.png';$('.mystery').classList.add('won');scene.querySelectorAll('input').forEach(el=>el.disabled=true);
   say(`<strong>${round===2?'All three right!':'That’s it!'}</strong> ${questions[round][3]}`,round===2?'Play again':'Next question');
  }else{
   say(`<strong>Try again.</strong> ${['Long names take up more room. Which choice uses less space?','A little helper is fast, but it can guess wrong. Who checks its work?','Sixteen friends can keep the card busy without waiting in line.'][round]}`,'Check answer');
   action.disabled=true;
  }
  announce();return;
 }
 show(page+1);
};
$('#steps').innerHTML=pages.map(([title],i)=>`<button type="button" aria-label="Page ${i+1}: ${title}" title="${title}" data-index="${i}"></button>`).join('');
$('#steps').onclick=e=>{if(e.target.matches('button'))show(+e.target.dataset.index)};
$('#next').onclick=()=>show(page+1);$('#back').onclick=()=>show(page-1);
function open(title,content){
 $('#dialog-title').textContent=title;$('#detail').innerHTML=content;dialog.showModal();dialog.scrollTop=0;$('#detail').scrollTop=0;
}
$('#chapters').onclick=()=>open('Chapters',pages.map(([title],i)=>`<button data-index="${i}" ${i===page?'aria-current="step"':''}><span>${i+1}</span>${title}</button>`).join(''));
$('#detail').onclick=e=>{const item=e.target.closest('button');if(item){dialog.close();show(+item.dataset.index)}};
$('#notes').onclick=()=>open('Grown-up notes',notes.map(([name,...body],i)=>`<details ${i===page?'open':''}><summary>${name}</summary>${body.map(p=>`<p>${p}</p>`).join('')}</details>`).join('')+'<small>Source: How Tundra Optimizes Ampere GPUs (RTX 3090 / SM86). Results reported for Tundra v0.3.0. Illustrations are not to scale.</small>');
$('.close').onclick=()=>dialog.close();dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
document.addEventListener('keydown',e=>{
 if(dialog.open||e.target.matches('input')||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.key==='ArrowLeft'&&page>0)show(page-1);
 if(e.key==='ArrowRight'&&page<pages.length-1)show(page+1);
});
show(0);
