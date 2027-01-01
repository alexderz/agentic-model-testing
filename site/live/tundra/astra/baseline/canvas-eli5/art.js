// The stage is drawn in a 1100 × 420 picture-book spread.
const times=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const group=(x,y,inner,s=1,r=0)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${inner}</g>`;
const text=(x,y,str,size=24,color='#152943')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}">${str}</text>`;
const rect=(x,y,w,h,fill,r=6,sw=3.5)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke-width="${sw}"/>`;
const ellipse=(x,y,rx,ry,fill,sw=0)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke-width="${sw}"/>`;
const snow=(x,y,s=1,c='#fff')=>group(x,y,`<use href="#ice" stroke="${c}" stroke-width="3.5"/>`,s);
const star=(x,y,s=1,c='#ffcf45')=>group(x,y,`<path class="twinkle" d="M0 -18Q2 -3 14 0Q2 2 0 18Q-2 2 -14 0Q-2 -3 0 -18Z" fill="${c}" stroke-width="2.8"/>`,s);
const shadow=(x,y,w,h=13)=>ellipse(x,y,w,h,'#a2d6ec');
function pine(x,y,s,light=false){return group(x,y,`<g stroke="${light?'#588ab2':'#254669'}" stroke-width="3.5">
 <path fill="#9b654b" d="M-6 -30H6V1Q0 5 -6 1Z"/>
 <path fill="${light?'#77bbce':'#2d97a0'}" d="M-12 -110L-47 -26Q-50 -15 -28 -21Q-18 -8 -4 -18Q12 -4 23 -19Q50 -12 46 -26L9 -114Z"/>
 <path fill="#dcf6ff" d="M-22 -79Q-38 -48 -47 -37Q-55 -23 -30 -29Q-17 -16 -4 -27Q9 -15 20 -29Q57 -19 43 -40L19 -87Z"/>
 <path fill="${light?'#85c9d2':'#2fa2a4'}" d="M-5 -132L-38 -64Q-44 -54 -23 -57Q-15 -45 0 -55Q16 -43 25 -57Q44 -53 37 -66L6 -133Z"/>
 <path fill="#f9feff" d="M-6 -133Q-18 -101 -37 -79Q-52 -59 -23 -66Q-9 -55 0 -65Q10 -54 22 -67Q47 -60 35 -80L6 -132Z"/>
 <path fill="${light?'#85c9d2':'#2fa2a4'}" d="M0 -153L-27 -98Q-32 -85 -12 -91Q-1 -81 10 -92Q32 -86 26 -99Z"/>
 <path fill="white" d="M-5 -157Q0 -170 6 -156L26 -110Q32 -96 10 -103Q-1 -91 -12 -101Q-34 -94 -25 -111Z"/></g>`,s)}
function mountain(x,y,s){return group(x,y,`<path fill="#86c7ee" d="M-205 225L-13 8Q-2 -6 10 7L210 225Z"/><path stroke="none" fill="#5fa6dd" d="M0 7L-7 80L25 106L12 118L95 221H204Z"/><path fill="#fbfeff" d="M-13 8Q-2 -6 10 7L99 105L52 82L44 98L10 71L-13 102L-26 80L-58 104L-53 83L-105 112Z"/><path stroke="none" fill="#c3e9ff" d="M1 6L91 99L51 78L43 94L9 67L-3 83L7 43Z"/>`,s)}
function cloud(x,y,s){return group(x,y,`<path fill="white" stroke="none" d="M-84 0C-105 -1 -91 -20 -68 -20C-67 -41 -43 -53 -25 -42C-13 -91 61 -78 58 -31C78 -39 97 -25 97 -11C121 -12 118 0 107 0Z"/>`,s)}
function landscape(){return `<defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#7ecfff"/><stop offset=".9" stop-color="#dbf5ff"/></linearGradient>
 <linearGradient id="ground" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#dcf4ff"/></linearGradient>
 <pattern id="dots" patternUnits="userSpaceOnUse" width="6" height="6"><circle cx="2" cy="2" r="1.15" stroke="none" fill="#2985c2"/></pattern>
 </defs>
 <path fill="url(#sky)" stroke="none" d="M0 -150h1100V320H0z"/>
 <g transform="translate(991 77)">${times(12,i=>`<path stroke="#fff9d2" stroke-width="6" transform="rotate(${i*30})" d="M0 -53v-10"/>`)}${ellipse(0,0,39,39,'#ffda56',4)}<path d="M-26 -7Q-22 -22 -9 -25" fill="none" stroke="#fff2a0" stroke-width="6"/></g>
 ${cloud(63,101,1.01)}${cloud(817,72,.72)}${cloud(1054,140,1.12)}${cloud(454,133,.74)}${cloud(148,157,.52)}
 <g stroke="#528ac1" stroke-width="2.6">${mountain(73,116,.92)}${mountain(195,172,.74)}${mountain(377,124,1.1)}${mountain(691,134,.95)}${mountain(1059,167,.68)}${mountain(966,127,.95)}</g>
 <path fill="#bfebff" stroke="#65a2cd" stroke-width="2.5" d="M-10 265Q123 207 282 266Q415 215 595 262Q833 293 938 255Q1040 203 1110 252V358H-10Z"/>
 <path fill="url(#dots)" opacity=".23" stroke="none" d="M0 269Q123 210 282 270Q578 268 800 280Q1040 214 1100 252V355H0Z"/>
 ${pine(147,290,.53,true)}${pine(198,296,.33,true)}${pine(888,286,.51,true)}${pine(926,280,.66,true)}${pine(20,282,.73,true)}
 <path fill="#e3f8ff" stroke="#6194c6" stroke-width="2.5" d="M-10 295Q112 250 245 285T468 283Q812 279 960 267Q1030 260 1110 274V410H-10Z"/>
 ${pine(79,327,1.12)}${pine(144,331,.75)}${pine(993,323,.83)}${pine(1068,329,1.28)}
 <path fill="url(#ground)" stroke="#366793" stroke-width="3" d="M-10 304Q19 293 45 310Q88 304 121 323Q212 294 338 309Q521 282 682 302Q852 318 942 305Q997 311 1030 304Q1094 286 1110 303V594H-10Z"/>
 <path stroke="none" fill="#ccefff" d="M0 386Q94 411 237 393T420 405Q241 415 160 439H0ZM1100 375Q1046 356 956 388T694 421H1100Z"/>
 <g stroke="#83bfdc" stroke-width="3" fill="none"><path d="M30 360q20 -5 41 -2m8 0h8m833 21h20m8 -1q29 -4 42 0M179 345h14m10 0h5M433 395q23 4 56 0m12 -1h13m-222 0h27M19 324h15m940 5h18m9 0h6m-399 126q26 3 55 -1"/></g>
 ${[[143,38,.57],[452,56,.8],[844,156,.64],[196,227,.64],[1070,42,.5],[36,187,.56],[908,211,.48],[521,-19,.85],[309,-18,.65],[782,-40,.64]].map(a=>snow(...a)).join('')}
 ${times(52,i=>ellipse((i*177+7)%1100,(i*i*9+23*i+12)%296-52,2+i%3,2+i%3,'#ffffffda'))}`}

// Pip, with a ribbed bobble hat, waving flipper and trailing scarf.
function pip(x,y,s=1,happy=false){return group(x,y,`${shadow(0,0,121,14)}
 <path fill="#ff755e" d="M-59 -114Q-102 -99 -131 -128L-145 -113L-141 -93Q-110 -70 -64 -90Z"/>
 <path fill="#e44040" d="M-61 -112Q-109 -91 -128 -60L-102 -42Q-89 -63 -53 -78Z"/>
 <path fill="none" stroke-width="6" stroke="#ffae65" d="M-122 -118l-11 24m26 16l23 14"/>
 <path fill="none" stroke-width="3" d="M-128 -59l-4 7m11 -3l-5 8m12 -4l-4 8m11 -3l-4 7"/>
 <path fill="#ffb62c" d="M-19 -28Q-64 -34 -76 -7Q-80 7 -43 6Q-10 7 -5 -4ZM18 -28Q65 -31 76 -6Q80 6 40 6Q6 7 7 -5Z"/>
 <g class="flap"><path fill="#233c5f" d="M59 -114C89 -118 110 -155 121 -144C137 -128 103 -72 63 -73Z"/><path fill="#426086" stroke="none" d="M86 -112Q113 -134 119 -140Q124 -126 86 -112Z"/></g>
 <path fill="#223954" d="M-71 -105Q-98 -136 -78 -191Q-58 -240 10 -237Q81 -230 87 -165Q94 -127 71 -101C90 -45 73 -7 1 -7Q-105 -5 -71 -105Z"/>
 <path fill="#fffdf3" stroke="none" d="M-48 -106C-96 -134 -55 -211 8 -170C75 -214 112 -121 54 -105C90 -48 64 -14 8 -12Q-70 -13 -48 -106Z"/>
 <path fill="#233c5f" d="M-62 -98Q-96 -90 -94 -53Q-86 -19 -51 -62"/>
 <path d="M-80 -62q-1 -11 9 -19" stroke="#476687" fill="none" stroke-width="5"/>
 <g class="blink">${happy?'<path d="M-30 -143q9 -17 18 0m41 0q9 -17 18 0" fill="none" stroke-width="6"/>':[-20,40].map(i=>ellipse(i,-145,6.7,10.1,'#13243a')+ellipse(i+1.7,-149,2.25,2.25,'white')).join('')}</g>
 ${ellipse(-41,-131,12,6,'#ffab92')}${ellipse(59,-131,12,6,'#ffab92')}
 <path fill="#ffb72f" stroke-width="3.5" d="M-5 -132Q8 -149 25 -134Q27 -131 21 -127L13 -121Q10 -119 6 -121L-4 -128Z"/>
 <path fill="#ff574c" d="M-74 -114Q-5 -90 67 -114Q84 -118 81 -96Q81 -80 39 -77Q-22 -67 -77 -89Q-92 -98 -74 -114Z"/>
 <path d="M-55 -105l-6 20m19 -17l-5 20M44 -104l3 21m10 -24l3 21" fill="none" stroke="#ffad6c" stroke-width="6"/>
 <g transform="rotate(-8 0 -189)">
 <path fill="#ffb722" d="M-79 -195Q-74 -269 3 -266Q67 -264 76 -191Z"/>
 <path d="M-47 -209Q-44 -245 -19 -257M-12 -205Q-12 -239 -4 -255M20 -205Q20 -240 9 -255M50 -205Q42 -243 23 -252" fill="none" stroke="#ec891a" stroke-width="4"/>
 <path fill="#ffd243" d="M-16 -264Q-29 -278 -14 -285Q-12 -300 4 -294Q19 -300 22 -285Q37 -275 21 -264Q11 -255 -16 -264Z"/>
 <path fill="#ffda4e" d="M-86 -205Q-85 -214 -69 -215Q-6 -224 70 -212Q90 -210 86 -189Q86 -177 74 -178Q3 -190 -75 -179Q-94 -176 -86 -205Z"/>
 <path stroke="#ec9b21" stroke-width="3.8" d="M-73 -204l-1 17m12 -19l-1 17m12 -18v16m12 -17v13m11 -14v12m64 -10v12m11 -11v13m11 -12v15m11 -14v17"/>
 ${rect(-18,-217,42,34,'#3478ea',8,3)}${snow(3,-200,.73)}</g>`,s)}
function say(x,y,words,s=1){return group(x,y,`<g class="pop"><path fill="#fffefa" d="M-76 -31H70Q100 -30 100 0Q100 30 68 31H43L45 49L22 31H-76Q-103 28 -103 0Q-103 -28 -76 -31Z"/>${text(-1,9,words,27)}</g>`,s,-5)}

function fan(x,y){return group(x,y,`${ellipse(0,0,54,54,'#d7f7ff',3.5)}${ellipse(0,0,49,49,'#152943',2)}<g class="turn">${times(9,i=>`<path transform="rotate(${40*i})" fill="#527698" stroke-width="2" d="M0 -11Q-14 -18 -11 -43Q4 -49 14 -42Q2 -35 7 -12Z"/>`)}</g>${ellipse(0,0,18,18,'#9bebff',3)}${snow(0,0,.73,'#183559')}`)}
function gpu(x,y,s=1,on=false){return group(x,y,`<g class="${on?'fast':''}">
 ${shadow(172,145,207,15)}
 ${rect(29,108,264,37,'#20756e',3)}${rect(57,130,90,21,'#ffcb43',2,3)}${rect(155,130,120,21,'#ffcb43',2,3)}
 <path stroke="#af650e" stroke-width="2.5" d="${times(8,i=>`M${64+i*11} 136v11`)}${times(10,i=>`M${163+i*11} 136v11`)}"/>
 <path fill="#839bc0" d="M2 16H-16V-6H-32V-14H-7V4H2L8 140H-7V39H-16V26H2Z"/>
 <path fill="#168c93" d="M6 2L29 -12H334L359 5V108L339 129H6Z"/>
 <path fill="#8ff6e1" d="M6 2L29 -12H334L359 5L338 19Z"/>
 <path fill="#47d6c6" d="M0 16L14 2H325L340 17V114L324 129H17L0 112Z"/>
 <path fill="none" stroke="#a4faeb" stroke-width="5" d="M6 24l14 -14H320l13 13"/>
 <path fill="none" stroke="#1ca99f" stroke-width="6" d="M7 106l14 16H320l12 -12"/>
 <path stroke-width="3" fill="none" d="M124 3L146 23H193L215 3M126 127l22 -21h44l22 21M350 23v70"/>
 ${[12,326].map(i=>[22,108].map(j=>ellipse(i,j,3,3,'#153a58')).join('')).join('')}
 ${fan(69,65)}${fan(270,65)}
 ${rect(126,40,88,51,'#152943',8,2)}${text(170,59,'RTX 3090',15,'#fff')}${text(170,82,'24 GB',23,'#ffd95e')}
 <path d="M155 98h30" stroke="${on?'#fff773':'#196263'}" stroke-width="5"/>
 </g>`,s)}
const colors=[['#ffab4a','#ffda74','#ed7832'],['#ff7766','#ffac8a','#e45450'],['#a995ff','#d6c3ff','#8167d7'],['#ffda52','#fff091','#f7a529'],['#48d6c5','#99f6dc','#22afa5'],['#67b0ff','#a4dcff','#4482e4']];
function box(x,y,w,h,i,angle=0,mark='01'){const [main,light,shade]=colors[i];return group(x,y,`<g stroke-width="3.3">
 <path fill="${shade}" d="M0 0L${w} 0l14 -8v-${h}H12L0 -${h}Z"/>
 <path fill="${light}" d="M0 -${h}l14 -9h${w}l-14 9Z"/>
 ${rect(0,-h,w,h,main,3,3.3)}
 <path fill="none" stroke="${light}" d="M5 -6V-${h-5}H${w-6}"/>
 <path stroke-width="2.4" fill="#fff0ba" d="M${w*.36} -${h}l14 -9h18l-14 9v16l-5 -3 -5 3 -4 -3 -4 3Z"/>
 ${mark==='flake'?snow(w/2,-h/2+6,.78,'#152943'):mark==='arrows'?group(w/2,-h/2+7,'<path d="M-13 12h26M-7 6V-11l-5 6m5 -6l5 6M7 6V-11l-5 6m5 -6l5 6" fill="none"/>',.86):text(w/2,-h/2+14,mark,Math.min(22,w*.29))}</g>`,1,angle)}
function stack(){const boxes=box(478,206,107,63,0,0,'001')+box(585,206,105,64,2,0,'101')+box(691,206,95,66,1,0,'arrows')+box(515,142,87,58,4,-4,'10')+box(610,139,92,58,3,0,'011')+box(704,133,77,56,5,7,'01')+box(559,75,80,52,1,-9,'arrows')+box(650,77,76,54,0,5,'11'); return `<g transform="translate(0 20.6) scale(1 .9)">${boxes}</g>`}
function pileScene(done,small){return `${gpu(469,218,1,done)}${done?`<g class="shrink">${stack()}</g><g class="reveal">${times(4,i=>box(506+i*67,205,52,40,i,0,'flake'))}${star(505,126,1.25)}${star(737,111,1.25)}${star(773,150,.72)}${group(623,104,`${ellipse(0,0,42,42,'#42d59d',4)}<path d="M-19 1l14 14L20 -12" stroke="#fff" stroke-width="11" fill="none"/>`)}</g>`:stack()}
 ${!small?`${shadow(857,360,66,10)}${box(812,355,80,69,done?4:3,7,done?'flake':'100')}${group(841,105,`<path d="M62 46Q46 85 -15 57m8 17l-10 -18 22 -4" fill="none" stroke-width="3.3"/>${text(34,-2,done?'Short':'35 billion',25)}${text(34,25,done?'codes!':'numbers',25)}`,1,5)}`:''}
 ${pip(small?342:304,355,small?.87:.92,done)}${say(small?325:188,small?28:65,done?'It fits!':'Will it fit?',small?1.1:1)}
 ${star(438,151,.9)}${star(411,124,.52)}${!small?star(180,173,.84)+star(888,242,.75):''}
 ${done?'':`<path d="M519 63l-16 -14m28 4l-6 -20M751 46l15 -17m-6 29l20 -6" fill="none"/>`}`}
