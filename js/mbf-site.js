// TEST 6W.1. Content is data only. No arbitrary markup, inline script or template evaluation.
(()=>{
 'use strict';
 const feed='https://mbf-site-feed-test.mbftopeka.workers.dev';
 const home=document.querySelector('[data-mbf-rotation]'),staff=document.querySelector('[data-mbf-staff]');
 if(!home&&!staff)return;
 const el=(p,t,cls='',text='')=>{const e=document.createElement(t);e.className=cls;e.textContent=text;p.append(e);return e};
 function photo(i,x){
  i.alt=x.alt;i.src=x.image.startsWith('/Church Photos/')?x.image:feed+'/image/'+x.image;
 }
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let paused=reduced.matches,hover=false,timer,items=[],idx=0,ms=6000,stamp='',last=0,loading=false;
 const prev=home?.querySelector('.slider-previous'),next=home?.querySelector('.slider-next'),toggle=home?.querySelector('.slider-pause');
 function reset(){
  clearTimeout(timer);
  if(!home||paused||hover||document.hidden||items.length<2||home.contains(document.activeElement))return;
  timer=setTimeout(()=>show(idx+1),ms);
 }
 function show(n){
  if(!items.length)return;
  idx=(n+items.length)%items.length;
  items.forEach((a,i)=>{a.classList.toggle('active',i===idx);a.inert=i!==idx;a.setAttribute('aria-hidden',String(i!==idx))});
  reset();
 }
 function controls(){
  for(const b of [prev,next,toggle])b.hidden=items.length<2;
  toggle.querySelector('span').textContent=paused?'▶':'❚❚';
  toggle.setAttribute('aria-label',paused?'Play featured items':'Pause featured items');
  home.closest('.featured').hidden=!items.length;
 }
 if(home){
  prev.onclick=()=>show(idx-1);next.onclick=()=>show(idx+1);
  toggle.onclick=()=>{paused=!paused;controls();if(!paused){hover=false;toggle.blur()}reset()};
  home.addEventListener('mouseenter',()=>{hover=true;reset()});
  home.addEventListener('mouseleave',()=>{hover=false;reset()});
  home.addEventListener('focusin',reset);home.addEventListener('focusout',()=>setTimeout(reset,0));
  home.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();show(idx+(e.key==='ArrowRight'?1:-1))}});
  reduced.addEventListener('change',()=>{if(reduced.matches){paused=true;controls();reset()}});
 }
 function rotation(d){
  const current=items[idx]?.dataset.slide;
  clearTimeout(timer);items.forEach(a=>a.remove());items=[];
  home.closest('.featured').querySelector('h2').textContent=d.settings.title;
  ms=d.settings.seconds*1000;
  for(const x of d.slides){
   const slide=document.createElement('article');slide.className='featured-slide';slide.dataset.slide=x.id;
   const box=el(slide,x.link?'a':'div','featured-slide-link');
   if(x.link)box.href=x.link;
   const image=el(box,'img');
   image.onerror=()=>{if(!items.includes(slide))return;slide.remove();items=items.filter(a=>a!==slide);controls();show(0);stamp=''};
   photo(image,x);home.insertBefore(slide,next);items.push(slide);
  }
  controls();show(Math.max(0,items.findIndex(a=>a.dataset.slide===current)));
 }
 function people(list){
  staff.replaceChildren();
  if(!list.length)el(staff,'p','','Please contact the church office for leadership information.');
  list.forEach((x,i)=>{
   const card=el(staff,'article','leadership-profile'+(i%2?' leadership-profile-reverse':''));
   const img=el(el(card,'div','leadership-photo'),'img');img.loading='lazy';photo(img,x);
   const text=el(card,'div','leadership-content');
   el(text,'p','leadership-role',x.role);el(text,'h2','',x.name);
   const bio=el(text,'div','leadership-bio');
   for(const line of x.bio.split(/\n\s*\n/))el(bio,'p','',line);
   if(x.email1||x.email2){
    const actions=el(text,'div','leadership-actions');
    for(const j of [1,2])if(x['email'+j]){
     const a=el(actions,'a','page-button leadership-contact');a.href='mailto:'+x['email'+j];
     el(a,'i','fa-solid fa-envelope').setAttribute('aria-hidden','true');a.append(x['label'+j]);
    }
   }
  });
 }
 function sections(list){
  const welcome=document.querySelector('.welcome'),grid=document.querySelector('.church-life-grid');
  const w=list.find(x=>x.id==='section-0');
  welcome.hidden=!w;
  if(w){
   const content=welcome.querySelector('.welcome-content');content.querySelector('h2').textContent=w.name;
   content.querySelector('p').textContent=w.bio;photo(welcome.querySelector('img'),w);
  }
  grid.replaceChildren();
  for(const x of list.filter(x=>x!==w)){
   const card=el(grid,'article','church-life-card');
   photo(el(card,'img','church-life-image'),x);
   el(card,'h3','',x.name);el(card,'p','',x.bio);
   if(x.link)el(card,'a','','Learn More').href=x.link;
  }
  grid.closest('.church-life').hidden=!grid.children.length;
 }
 function unavailable(){
  stamp='';clearTimeout(timer);
  if(home){home.closest('.featured').hidden=true;document.querySelector('.welcome').hidden=true;document.querySelector('.church-life').hidden=true}
  if(staff)staff.textContent='Leadership profiles are temporarily unavailable. Please contact the church office.';
 }
 async function refresh(){
  if(loading||document.hidden)return;
  loading=true;
  try{
   const r=await fetch(feed+'/site.json',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});
   if(!r.ok)throw Error();
   const data=await r.json();
   if(!Number.isInteger(data.revision)||!['slides','staff','sections'].every(k=>Array.isArray(data[k])))throw Error();
   const version=data.revision+'|'+data.day;
   if(version!==stamp){
    if(home){rotation(data);sections(data.sections)}
    if(staff)people(data.staff);
    stamp=version;
   }
   last=Date.now();
  }catch{if(!last||Date.now()-last>90000)unavailable()}
  finally{loading=false}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(Date.now()-last>90000)unavailable();refresh()}reset()});
 refresh();setInterval(refresh,30000);
})();
