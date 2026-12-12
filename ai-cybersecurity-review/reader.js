(()=>{
 const bar=document.querySelector('.pub-tools');
 if(!bar)return;
 const feed=bar.querySelector('[type="application/rss+xml"]').href;
 const page=document.querySelector('link[rel="canonical"]')?.href||location.href.split(/[?#]/)[0];
 const title=document.querySelector('h1')?.textContent.trim()||document.title;
 const action=(label,fn,host=bar)=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;host.append(b);return b
 };
 const copy=async(b,value)=>{
  const old=b.textContent;
  try{await navigator.clipboard.writeText(value);b.textContent='Copied';setTimeout(()=>b.textContent=old,1800)}
  catch{window.prompt('Copy this link',value)}
 };
 const dialog=document.createElement('dialog');dialog.className='pub-dialog';dialog.setAttribute('aria-labelledby','pub-heading');document.body.append(dialog);
 function show(label,html){
  dialog.innerHTML='<button class="pub-close" aria-label="Close" type="button">×</button><h2 id="pub-heading"></h2>'+html;
  dialog.querySelector('h2').textContent=label;
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.showModal();
 }
 bar.querySelector('[data-follow]').onclick=e=>{
  e.preventDefault();
  show('Subscribe','<p>Get new stories from <strong></strong> in your inbox or on your phone.</p><div class="pub-feed"><input readonly aria-label="RSS feed address"></div><h3>Email updates</h3><p>Paste the feed address into <a href="https://blogtrottr.com/" target="_blank" rel="noopener noreferrer">Blogtrottr</a>, choose a schedule and confirm your email.</p><h3>Phone notifications</h3><p>Add the feed to <a href="https://feeder.co/" target="_blank" rel="noopener noreferrer">Feeder</a>. In the app, select Settings → Notifications → Mobile for this publication.</p><p class="pub-note">These services manage your subscription. You can also open the <a>RSS feed</a> in your preferred reader.</p>');
  dialog.querySelector('strong').textContent=bar.dataset.name;
  dialog.querySelector('input').value=feed;
  dialog.querySelector('.pub-note a').href=feed;
  action('Copy feed',e=>copy(e.currentTarget,feed),dialog.querySelector('.pub-feed'));
 };
 action('Search',async()=>{
  show('Search stories','<input type="search" aria-label="Search headlines and summaries" placeholder="Search headlines and summaries"><p role="status">Loading stories…</p><div class="pub-list"></div>');
  const input=dialog.querySelector('input'),status=dialog.querySelector('[role=status]'),list=dialog.querySelector('.pub-list');
  input.focus();
  try{
   const r=await fetch(feed,{cache:'no-cache'});if(!r.ok)throw Error();
   const xml=new DOMParser().parseFromString(await r.text(),'application/xml');
   const stories=Array.from(xml.querySelectorAll('item'),item=>({title:item.querySelector('title').textContent,href:item.querySelector('link').textContent.trim(),summary:item.querySelector('description')?.textContent||''})).filter(x=>/^https:\/\//.test(x.href));
   if(!stories.length)throw Error();
   input.oninput=()=>{
    list.replaceChildren();
    const terms=input.value.trim().toLowerCase().split(/\s+/);
    for(const s of stories){
     if(!terms.every(t=>(s.title+' '+s.summary).toLowerCase().includes(t)))continue;
     const a=document.createElement('a');a.href=s.href;a.textContent=s.title;list.append(a)
    }
    const n=list.childElementCount;status.textContent=n?n+(n===1?' story':' stories')+' in the archive':'No matches. Try a shorter search.';
   };input.oninput()
  }catch{status.textContent='Could not load the feed. Please try again.'}
 });
 action('Share',()=>{
  show('Share','<p></p><div class="pub-actions"></div>');
  dialog.querySelector('p').textContent=title;
  const group=dialog.querySelector('.pub-actions'),url=encodeURIComponent(page);
  action('Copy link',e=>copy(e.currentTarget,page),group);
  for(const [label,href] of [['Email','mailto:?subject='+encodeURIComponent(title)+'&body='+url],['LinkedIn','https://www.linkedin.com/sharing/share-offsite/?url='+url],['X','https://twitter.com/intent/tweet?url='+url+'&text='+encodeURIComponent(title)],['Facebook','https://www.facebook.com/sharer/sharer.php?u='+url]]){
   const a=document.createElement('a');a.href=href;a.textContent=label;a.rel='noopener noreferrer';if(label!=='Email')a.target='_blank';group.append(a)
  }
  if(navigator.share)action('More apps',async()=>{try{await navigator.share({title,url:page})}catch(e){if(e.name!=='AbortError')window.prompt('Copy this link',page)}},group);
  action('Print / PDF',()=>{dialog.close();window.print()},group)
 });
})();