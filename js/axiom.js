/* Axiom — the little ASCII companion under the clock, plus the time/date.
   Self-contained: no frameworks, no external data. Two pieces:
     clock(el)      the time on top, the date under it (12:00PM / Friday March 4th)
     macTerm(box)   Axiom itself, drawn in ASCII on a small character stage and alive:
                    it floats and bobs, blinks and looks about (at the pointer, or along
                    what you're typing in the search box), and every few seconds changes
                    mood (idle, waving, asleep). A click cheers it up. Three stacked
                    layers: a starfield behind, sparks/motes, and Axiom itself in a
                    drifting multi-colour gradient. Only ticks while it's on screen. */
(function(){
  'use strict';
  var $ = function(s, c){ return (c || document).querySelector(s); };

  /* -------- the time and date -------- */
  function clock(el){
    if(!el) return;
    var ch = el.children, t = ch[0], d = ch[1];
    var say = function(){
      if(!el.isConnected){ clearInterval(id); return; }
      var n = new Date(), h = n.getHours(), k = n.getDate(),
          th = (k > 10 && k < 14) ? 'th' : (['th','st','nd','rd'][k % 10] || 'th'),
          a = (h % 12 || 12) + ':' + String(n.getMinutes()).padStart(2, '0') + (h < 12 ? 'AM' : 'PM'),
          b = n.toLocaleDateString('en-US', {weekday:'long'}) + ' ' +
              n.toLocaleDateString('en-US', {month:'long'}) + ' ' + k + th;
      if(t.textContent !== a) t.textContent = a;
      if(d.textContent !== b) d.textContent = b;
    };
    var id = setInterval(say, 1000);
    say();
  }

  /* -------- Axiom -------- */
  var macTermTimer = null;
  function macTerm(box, small){
    if(!box) return; if(macTermTimer) clearTimeout(macTermTimer);
    var stage = $('.mt-body', box), L = {bg:$('.mt-bg',box), fx:$('.mt-fx',box), art:$('.mt-art',box)}, title = $('.mt-title', box) || {};
    var W = small?34:64, H = small?14:15, R = Math.random, rnd = function(a,b){ return a+R()*(b-a); }, pick = function(a){ return a[Math.floor(R()*a.length)]; }, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var EYE = {c:'( o )',l:'(o  )',r:'(  o)',u:'( ° )',d:'( . )',blink:'(---)',happy:'( ^ )',wide:'( O )',sleep:'( - )',scan:'(=o=)',x:'( x )',star:'( * )',love:'( @ )'};
    var MOOD = {idle:'idle',happy:'happy',scan:'scanning',hunt:'hunting',dance:'dancing',wave:'saying hi',sleep:'asleep',glitch:'glitch?!'};
    var LEN = {idle:[5,8],happy:[2.5,4],scan:[4,6],hunt:[5,9],dance:[4,6.5],wave:[2.5,3.5],sleep:[6,9],glitch:[.5,.9]};
    var S = {mood:'idle',until:0,x:W/2,tx:W/2,look:'c',lookAt:0,blinkAt:0,blinkEnd:0,shard:null,eat:0,zAt:0,px:null,pxAt:0,last:'idle'};
    var parts = [], stars = Array.from({length:small?0:30}, function(){ return {x:R()*W,y:R()*H,v:rnd(.03,.12),ch:pick(['.','·','.','+','`','.'])}; }), rain = [];
    var fs = 0, bw = 0, bh = 0, ratio = .6;
    var grid = function(){ return Array.from({length:H}, function(){ return Array(W).fill(' '); }); };
    var put = function(g,x,y,s){ x=Math.round(x); y=Math.round(y); if(y<0||y>=H) return; for(var i=0;i<s.length;i++){ var c=x+i; if(c>=0&&c<W) g[y][c]=s[i]; } };
    var burst = function(x,y,n,chs,sp){ for(var i=0;i<n;i++){ var a=R()*Math.PI*2, v=rnd(.4,1)*(sp||1); parts.push({x:x,y:y,vx:Math.cos(a)*v*1.8,vy:Math.sin(a)*v*.7,ch:pick(chs),life:rnd(.5,1.1)}); } };
    var setMood = function(m,now){ S.mood=m; S.until=now+(small&&m==='idle'?rnd(14,32):rnd(LEN[m][0],LEN[m][1]))*1000; title.textContent='axiom — '+MOOD[m];
      if(m==='hunt') S.shard={x:Math.round(rnd(6,W-8)),y:Math.round(rnd(1,H-3)),born:now};
      if(m==='happy') burst(S.x,5,14,['*','+','·','*']);
      if(m==='glitch') S.tx=S.x; };
    var nextMood = function(now){ var m; do m=pick(small?['idle','idle','wave','sleep']:['idle','idle','happy','scan','hunt','dance','wave','sleep','glitch']); while(m===S.last); S.last=m; setMood(m,now); };
    // fit the stage: the font size that fills the window with the grid
    var fit = function(){ if(small) return; var r=stage.getBoundingClientRect(); if(r.width===bw&&r.height===bh) return; bw=r.width; bh=r.height;
      var probe=document.createElement('span'); probe.textContent='MMMMMMMMMM'; probe.style.cssText='position:absolute;visibility:hidden;font-size:100px;white-space:pre';
      L.art.appendChild(probe); ratio=probe.getBoundingClientRect().width/1000||.6; probe.remove();
      fs=Math.max(7,Math.min((bw-24)/(W*ratio),(bh-16)/(H*1.12))); stage.style.setProperty('--mt-fs',fs.toFixed(2)+'px'); };
    stage.onpointermove = function(e){ var r=stage.getBoundingClientRect(); S.px=(e.clientX-r.left)/r.width*W; S.pxAt=Date.now(); };
    if(small){ var see = function(x,y){ var r=stage.getBoundingClientRect(); S.px=(x-r.left)/r.width*W; S.py=(y-r.top)/r.height*H; S.pxAt=Date.now(); };
      var watch = function(e){ if(!box.isConnected){ document.removeEventListener('pointermove',watch); document.removeEventListener('input',watch); return; }
        if(e.type==='pointermove') return see(e.clientX,e.clientY); var i=e.target, r=i.getBoundingClientRect(); if(S.mood==='sleep') setMood('idle',Date.now()); if(i.value) see(Math.min(r.right,r.left+i.value.length*9),r.top); };   // (typing: it wakes up and reads along)
      document.addEventListener('pointermove',watch,{passive:true}); document.addEventListener('input',watch); }
    stage.onclick = function(){ setMood(pick(['happy','wave','dance']),Date.now()); burst(S.x,5,22,['*','+','·','°']); };
    stage.title = 'Axiom — click to cheer it up';

    var frame = function(now){ var t=now/1000, bg=grid(), fx=grid(), art=grid(), m=S.mood;
      if(now>=S.until) nextMood(now);
      // where it is: drift toward a target, bob up and down (each mood its own rhythm)
      if(m==='idle'&&!small&&R()<.008) S.tx=rnd(19,W-19);
      if(m==='dance') S.tx=W/2+(small?0:7)*Math.sin(t*2.2);
      if(m==='hunt'&&S.shard) S.tx=Math.max(19,Math.min(W-19,S.shard.x));
      if(m==='sleep') S.tx=S.x;
      S.x+=(S.tx-S.x)*(m==='hunt'?.09:.05);
      var bob=m==='happy'?-Math.abs(Math.sin(t*6))*1.6:m==='sleep'?Math.sin(t*.9)*.6:m==='dance'?-Math.abs(Math.sin(t*4.4)):Math.sin(t*1.7)*.8;
      var cx=Math.round(S.x)+(m==='glitch'?Math.round(rnd(-2,2)):0), top=Math.round(2+bob), ey=top+4;
      // the eyes: blinks, glances, the pointer, the shard, the beam
      if(now>=S.blinkAt){ S.blinkEnd=now+130; S.blinkAt=now+rnd(1800,5200); }
      if(now>=S.lookAt){ S.look=pick(['c','c','l','r','u','d']); S.lookAt=now+rnd(700,2200); }
      var look=S.look; if(S.px!=null&&now-S.pxAt<2500) look=S.px<cx-6?'l':S.px>cx+6?'r':small&&S.py>H?'d':'c';
      var beam=m==='scan'?Math.round((Math.sin(t*2.4)*.5+.5)*(W-1)):-1;
      if(beam>=0) look=beam<cx-6?'l':beam>cx+6?'r':'c';
      if(m==='hunt'&&S.shard) look=Math.abs(S.shard.x-cx)<4?'wide':S.shard.x<cx?'l':'r';
      var e1=EYE[look], e2=EYE[look];
      if(m==='happy'||m==='dance'||m==='wave') e1=e2=EYE.happy;
      if(m==='sleep') e1=e2=EYE.sleep;
      if(m==='glitch') { e1=EYE.x; e2=pick([EYE.x,EYE.star,EYE.wide]); }
      if(m==='scan'&&Math.abs(beam-cx)<5) e1=e2=EYE.scan;
      if(S.eat>now) e1=e2=EYE.love;
      if(now<S.blinkEnd&&m!=='sleep'&&m!=='glitch') e1=e2=EYE.blink;
      if(m==='idle'&&look==='u'&&R()<.002) burst(cx,top,3,['?']);
      // the mouth
      var k=Math.floor(t*6)%2;
      var mouth={idle:' vv ',happy:'\\__/',scan:' -- ',hunt:k?' oo ':' () ',dance:k?'\\__/':' vv ',wave:'\\__/',sleep:' ~~ ',glitch:pick(['?!#%','#@&!','%$?!'])}[m];
      if(S.eat>now) mouth=k?'<  >':' -- ';
      // the arms: out (breathing), up, down
      var n=3+Math.round((Math.sin(t*1.8)*.5+.5)*3), tipL=pick(['<','<','<','{']), tipR=tipL==='{'?'}':'>';
      var poseL='out', poseR='out';
      if(m==='happy') poseL=poseR='up';
      if(m==='sleep') poseL=poseR='down';
      if(m==='dance'){ var s=Math.floor(t*2.2)%2; poseL=s?'up':'down'; poseR=s?'down':'up'; }
      if(m==='wave') poseR=Math.floor(t*3.2)%2?'up':'out';
      // stars drifting left, twinkling; now and then a column of binary rain
      stars.forEach(function(s){ s.x-=s.v; if(s.x<0){ s.x=W-1; s.y=R()*H; } if(R()<.01) s.ch=pick(['.','·','+','*','`']); put(bg,s.x,s.y,s.ch); });
      if(!small&&R()<.05) rain.push({x:Math.floor(R()*W),y:-1,v:rnd(.25,.6),len:Math.floor(rnd(3,7))});
      for(var ri=rain.length-1;ri>=0;ri--){ var dd=rain[ri]; dd.y+=dd.v; for(var j=0;j<dd.len;j++) put(bg,dd.x,dd.y-j,j===0?pick(['0','1']):pick(['0','1',' ',' '])); if(dd.y-dd.len>H) rain.splice(ri,1); }
      if(beam>=0) for(var yb=0;yb<H;yb++) put(bg,beam,yb,yb%2?'|':':');
      // Axiom
      var crest={idle:pick(['..','::','..','**']),happy:pick(['**','++']),scan:k?'!!':'  ',hunt:'**',dance:pick(['**','++','..']),wave:'..',sleep:'  ',glitch:pick(['#%','!?'])}[m];
      var arm=function(len,tip,side){ return side<0?tip+'-'.repeat(len-1):'-'.repeat(len-1)+tip; };
      var rows=[crest,'/\\',".------'  '------.",'/ .--------------. \\',null,'\\ |     '+mouth+'     | /',"\\'--------------'/","'----.  .----'",'\\/',pick(["''",'""','::',"'`",'||'])];
      rows.forEach(function(s,i){ if(s===null) return; put(art,cx-s.length/2,top+i,s); });
      var core='|  | '+e1+'  '+e2+' |  |', x0=cx-11; put(art,x0,ey,core);
      if(poseL==='out') put(art,x0-n,ey,arm(n,tipL,-1)); else if(poseL==='up'){ put(art,x0-1,ey-1,'\\'); put(art,x0-2,ey-2,'\\'); put(art,x0-3,ey-3,'*'); } else { put(art,x0-1,ey+1,'/'); put(art,x0-2,ey+2,'/'); put(art,x0-3,ey+3,'o'); }
      if(poseR==='out') put(art,x0+22,ey,arm(n,tipR,1)); else if(poseR==='up'){ put(art,x0+22,ey-1,'/'); put(art,x0+23,ey-2,'/'); put(art,x0+24,ey-3,'*'); } else { put(art,x0+22,ey+1,'\\'); put(art,x0+23,ey+2,'\\'); put(art,x0+24,ey+3,'o'); }
      if(m==='glitch') art.forEach(function(r){ r.forEach(function(c,i){ if(c!==' '&&R()<.09) r[i]=pick(['#','%','&','@','$','/','\\','!','?']); }); });
      // thruster exhaust, Zz, notes, the shard
      if(R()<.6) parts.push({x:cx+rnd(-1,1),y:top+10,vx:rnd(-.15,.15),vy:rnd(.25,.5),ch:pick(['.',"'",'`','·']),life:rnd(.3,.6)});
      if(m==='sleep'&&now>=S.zAt){ parts.push({x:cx+3,y:top-1,vx:.25,vy:-.12,ch:pick(['z','Z']),life:2.4}); S.zAt=now+700; }
      if(m==='dance'&&R()<.12) parts.push({x:cx+pick([-14,14]),y:top+rnd(0,4),vx:rnd(-.2,.2),vy:-.18,ch:pick(['♪','♫']),life:1.6});
      if(m==='hunt'&&S.shard){ var sh=S.shard; put(fx,sh.x-1,sh.y,k?'<>':'><'); if(R()<.3) put(fx,sh.x+rnd(-2,2),sh.y+rnd(-1,1),'·');
        if(Math.abs(cx-sh.x)<=2){ burst(sh.x,sh.y,16,['*','+','·','1','0']); S.eat=now+900; S.shard=null; setTimeout(function(){ if(S.mood==='hunt') setMood('happy',Date.now()); },900); } }
      // three motes orbiting it (behind when on the far side)
      var front=new Set();
      if(m!=='sleep'&&!small) for(var i=0;i<3;i++){ var a=t*(m==='happy'||m==='dance'?2.6:1.5)+i*2.094, ox=Math.round(cx+Math.cos(a)*17), oy=Math.round(ey+Math.sin(a)*4.2);
        if(oy<0||oy>=H||ox<0||ox>=W) continue; var near=Math.sin(a)>0; if(near){ put(fx,ox,oy,pick(['*','+','*'])); art[oy][ox]=' '; front.add(oy*W+ox); } else if(art[oy][ox]===' ') put(fx,ox,oy,'·'); }
      for(var pi=parts.length-1;pi>=0;pi--){ var p=parts[pi]; p.x+=p.vx; p.y+=p.vy; p.life-=.08; if(p.life<=0){ parts.splice(pi,1); continue; } put(fx,p.x,p.y,p.ch); }
      // what Axiom covers hides the stars and sparks behind it (the motes passing in front stay)
      art.forEach(function(r,y){ var a=r.findIndex(function(c){ return c!==' '; }), b=W-1-[].slice.call(r).reverse().findIndex(function(c){ return c!==' '; }); if(a>=0) for(var x=a;x<=b;x++) bg[y][x]=' '; if(a>=0) for(var x2=a;x2<=b;x2++) if(!front.has(y*W+x2)) fx[y][x2]=' '; });
      L.bg.textContent=bg.map(function(r){ return r.join(''); }).join('\n'); L.fx.textContent=fx.map(function(r){ return r.join(''); }).join('\n'); L.art.textContent=art.map(function(r){ return r.join(''); }).join('\n');
    };
    var tick = function(){ macTermTimer=null; if(!box.isConnected) return;
      if(box.offsetParent){ fit(); frame(Date.now()); }
      macTermTimer=setTimeout(tick,still?1000:small?100:80); };
    setMood('idle',Date.now()); S.until=Date.now()+rnd(2500,4000); tick();
  }

  /* -------- mount -------- */
  function start(){
    clock($('.tci-clock'));
    var ax = $('.tci-axiom'); if(ax) macTerm(ax, true);
  }
  if(document.readyState !== 'loading') start();
  else document.addEventListener('DOMContentLoaded', start);
})();
