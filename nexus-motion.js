/* NEXUS PRO LEAGUE — visible motion atmosphere + dynamic section reveals */
(function(){
 'use strict';
 if(window.__NPL_MOTION_V1__)return;window.__NPL_MOTION_V1__=true;
 const reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!reduce&&!document.getElementById('npl-motion-atmosphere')){
  const layer=document.createElement('div');layer.id='npl-motion-atmosphere';layer.setAttribute('aria-hidden','true');
  layer.innerHTML='<span class="npl-orb"></span><span class="npl-orb"></span><span class="npl-orb"></span>';
  document.body.prepend(layer);
 }
 const selectors='.view.active .card,.view.active .panel,.view.active .home-feature,.view.active .tournament-card,.view.active .stat-card,.view.active .award-card';
 function reveal(root){
  if(reduce||!('IntersectionObserver'in window))return;
  const nodes=[];
  if(root.matches&&root.matches(selectors))nodes.push(root);
  if(root.querySelectorAll)nodes.push(...root.querySelectorAll(selectors));
  nodes.forEach(el=>{if(el.dataset.nplMotionSeen)return;el.dataset.nplMotionSeen='1';el.classList.add('npl-motion-ready');});
 }
 if(!reduce&&'IntersectionObserver'in window){
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
   if(entry.isIntersecting){entry.target.classList.add('npl-motion-visible');observer.unobserve(entry.target);}
  }),{threshold:.08,rootMargin:'0px 0px -24px 0px'});
  const scan=root=>{if(root.matches&&root.matches(selectors))observer.observe(root);root.querySelectorAll&&root.querySelectorAll(selectors).forEach(el=>observer.observe(el));};
  scan(document);
  new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1)scan(node);}))).observe(document.body,{childList:true,subtree:true});
 }
 window.addEventListener('pageshow',()=>{const layer=document.getElementById('npl-motion-atmosphere');if(layer&&!document.body.contains(layer))document.body.prepend(layer);},{passive:true});
})();