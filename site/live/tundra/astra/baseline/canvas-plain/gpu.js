// Orthographic illustration. The top, grille and bracket share the same local coordinates.
(() => {
  const series = (n, draw) => Array.from({length:n},(_,i)=>draw(i)).join('');
  const gradient = (name,colors,angle='x2="0" y2="1"')=>`<linearGradient id="${name}" ${angle}>${colors.split(' ').map((col,i,arr)=>`<stop offset="${i/(arr.length-1)}" stop-color="#${col}"/>`).join('')}</linearGradient>`;
  const screw = (x,y,r=3)=>`<g transform="translate(${x} ${y})"><circle r="${r+1}" fill="#181b1c"/><circle r="${r}" fill="url(#rim)"/><path d="M-1.5 -1.5L1.5 1.5 M-1.5 1.5L1.5 -1.5" stroke="#171919" stroke-width="1.4"/></g>`;
  const fan = (x)=>`<g transform="translate(${x} 103)">
    <circle r="94" fill="#0e1010" stroke="#111314" stroke-width="3"/>
    <circle r="93" fill="url(#rim)"/><circle r="90.5" fill="#1a1b1d"/><circle r="88.5" fill="url(#grooves)" stroke="#070909" stroke-width="3"/>
    <g class="rotor">${series(13,i=>`<g transform="rotate(${i*360/13})"><path d="M-11 -27Q-17 -50 5 -83Q24 -87 44 -71Q9 -65 3 -28Z" fill="#060808"/><path d="M-11 -24Q-20 -44 4 -84Q25 -85 43 -73Q9 -70 3 -25Z" fill="url(#blade)" stroke="#0d0f10"/><path d="M-11 -28Q-18 -45 4 -84Q23 -85 40 -74" fill="none" stroke="#838688" stroke-width="1.1"/><path d="M-8 -29Q-12 -48 6 -78Q18 -81 35 -74Q4 -70 -2 -29" fill="none" stroke="#212426"/></g>`)}
    <circle r="32" fill="#0d0f10"/><circle r="30" fill="url(#hub)" stroke="#616568" stroke-width="1.2"/>${series(8,i=>`<circle r="${18+1.35*i}" fill="none" stroke="#151718" opacity=".54" stroke-width=".5"/>`)}<circle r="17" fill="#1e2021"/><path d="M-11 8L-1 -10H4L-6 8ZM-2 8L5 -5L12 8H7L5 4L3 8Z" fill="#ff6633"/></g></g>`;
  document.getElementById('gpu').innerHTML = `<svg aria-hidden="true" viewBox="0 0 640 420" xmlns="http://www.w3.org/2000/svg">
  <defs>
    ${gradient('rim','909496 f2f2ee b6babe 616567 d5d8d9 f4f5f1 85898c','x2=".94" y2=".4"')}
    ${gradient('rail','525558 17191b 25282a 161819 0c0f10')}
    ${gradient('bevel','ececeb a5abad 797e81 9ea2a4 676c70 35383a','x2=".6" y2="1"')}
    ${gradient('plate','c9cccd acafb3 74787d bbbebf','x2="1" y2=".24"')}
    ${gradient('blade','111315 2f3235 53575a 323638 121517','x1="0" y1="1" x2=".8" y2="0"')}
    ${gradient('hub','505354 333638 16181a 34383a','x2=".8" y2=".8"')}
    ${gradient('top','292b2d 17191a 474b4e 222426 3a3e41','x2="1" y2=".8"')}
    <pattern id="grooves" patternUnits="userSpaceOnUse" width="4" height="8"><path d="M0 0H4V8H0Z" fill="#101214"/><path d="M1 0V8" stroke="#606265" stroke-width="1"/></pattern>
    <pattern id="fins" patternUnits="userSpaceOnUse" width="4.3" height="46"><path d="M0 0H5V46H0Z" fill="#0e1011"/><path d="M1 0V46" stroke="#55595d" stroke-width="1.55"/><path d="M1 0V46" stroke="#9da1a1" stroke-width=".5"/></pattern>
    <pattern id="vents" patternUnits="userSpaceOnUse" width="11" height="10"><rect x="1" y="1" width="8.6" height="7.6" rx="2" fill="#1b1c1d"/><path d="M1.6 7H9" stroke="#858989"/></pattern>
    <filter id="shade" x="-30%" y="-60%" width="160%" height="230%"><feGaussianBlur stdDeviation="12"/></filter>
  </defs>
  <g fill="#25221c" filter="url(#shade)"><path d="M48 260L498 130L607 259L148 391Z" opacity=".18"/><path d="M97 292L521 154L578 253L156 380Z" opacity=".18"/></g>
  <!-- PCIe edge and side frame -->
  <g transform="matrix(.94 -.268 0 1 147 310)">
   <path d="M47 48H249V70H94V65H88V70H47Z" fill="#151717"/><path d="M49 64H86M96 64H246" stroke="#c28a36" stroke-width="10" stroke-dasharray="2 1.2"/>
   <path d="M0 0H482V51L475 57H0Z" fill="#101214"/><path d="M3 2H476V47H3Z" fill="url(#fins)"/>
   <path d="M2 6V2H480V18H462L438 42H383L369 52H133L98 15H67V7Z" fill="url(#rail)"/>
   <path d="M0 0H485V6H0ZM0 47H474L480 41V50L473 56H0Z" fill="url(#bevel)"/>
   <path d="M1 45H469L480 37M132 46L101 15H58" fill="none" stroke="#090b0b" stroke-width="4"/>
   <path d="M117 8L151 43H341L373 8" fill="#191b1d" stroke="#2e3133"/>
   <text x="245" y="34" text-anchor="middle" font-size="22" letter-spacing=".2" font-family="Arial,sans-serif" font-weight="1000" fill="#efefeb">GEFORCE RTX</text>
   ${series(3,i=>`<path d="M${337+9*i} 41l27 -30h6l-27 30Z" fill="#ff6029"/>`)}
   <path d="M399 14H449V36H399Z" fill="#090b0c" stroke="#515456"/>${series(12,i=>`<rect x="${402+7.6*(i%6)}" y="${17+9*Math.floor(i/6)}" width="6" height="6" rx="1" fill="#292c2e" stroke="#111"/>`)}
   ${screw(125,19,2.1)}${screw(384,28,2.1)}${screw(12,51,2)}${screw(466,51,2)}
  </g>
  <!-- vented bracket -->
  <g transform="matrix(.51 .665 0 1 42 173)">
    <path d="M0 0H206V55H0Z" fill="#27292a"/><path d="M3 3H201V52H3Z" fill="url(#fins)"/>
    <path d="M-21 -4H203V53H-6V43H-21V26H-6V13H-21Z" fill="url(#plate)" stroke="#777d7e" stroke-width="1.7"/>
    <rect x="3" y="1" width="192" height="25" fill="url(#vents)"/>
    ${series(4,i=>`<g transform="translate(${8+47*i} 30)"><rect width="39" height="17" rx="2" fill="#575a5b"/><path d="M2 2H37V11L32 15H2Z" fill="#101112" stroke="#c4c7c7" stroke-width="2"/><path d="M7 9H30" stroke="#766851" stroke-width="2.3"/></g>`)}
    ${screw(1,39,2)}${screw(196,38,2)}
  </g>
  <g transform="matrix(.94 -.268 .51 .665 42 173)">
    <path d="M0 0H473L486 12V194Q486 206 474 206H0Z" fill="#0c0e0f" stroke="#111" stroke-width="1.5"/>
    <rect x="3" y="-3" width="481" height="206" rx="13" fill="url(#rim)" stroke="#6d7071"/>
    <rect x="8" y="2" width="471" height="196" rx="11" fill="url(#top)" stroke="#e6e6e3"/>
    <path d="M13 10H468V193H13Z" fill="url(#grooves)"/>
    <path d="M134 3H344L239 93ZM135 201H342L239 114Z" fill="#1c1e20"/>
    ${series(38,i=>`<path d="M${170+i*3.8} 6v${Math.min(i,37-i)*3.55+2} M${170+i*3.8} 196v-${Math.min(i,37-i)*3.55+2}" stroke="#595d60" stroke-width="1.5"/>`)}
    <path d="M145 0H177L243 77L310 0H342L259 102L342 200H307L243 126L177 200H145L226 102Z" fill="#131517"/>
    <path d="M152 -2H173L243 84L314 -2H334L253 102L337 201H311L243 119L175 201H149L233 102Z" fill="url(#bevel)" stroke="#e2e4e4"/>
    <path d="M153 198L314 0H331L171 198Z" fill="url(#rim)"/>
    <path d="M234 92L246 77H256L244 92Z M217 113L229 98H239L227 113Z M202 132L214 117H224L212 132Z" fill="#ff6027" transform="translate(12 -3)"/>
    <path d="M13 28V10H67L58 19H24V30Z M469 175V192H415L424 184H458V175Z" fill="#ff6027"/>
    ${fan(111)}${fan(374)}
    ${[21,196,288,465].map(x=>screw(x,32)+screw(x,171)).join('')}
    <path d="M4 200H473L482 193" stroke="#e5e6e4" stroke-width="2" fill="none"/>
  </g>
  </svg>`;
})();