const el = id => document.getElementById(id);
function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
async function start() {
  const response = await fetch('./evidence.json', {cache:'no-cache'});
  if (!response.ok) throw Error('Dataset unavailable');
  const {records, sources} = await response.json();
  const byId = new Map(records.map(r => [r.id,r]));
  const totals = new Map();
  for (const s of sources) {
    s.topics = [...new Set([...s.tags, ...s.records.flatMap(id => byId.get(id).tags)])];
    s.search = [s.publisher,s.title,...s.topics,...s.records.map(id => byId.get(id).title)].join(' ').toLowerCase();
    for (const tag of s.topics) totals.set(tag,(totals.get(tag)||0)+1);
  }
  let topic = '', selected = '';
  const tags = [...totals].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
  const cloud = el('cloud');
  for (const [tag,count] of tags) {
    const b = element('button',tag+' ');
    b.append(element('small',String(count)));
    b.dataset.tag = tag;
    b.style.fontSize = (0.85+0.82*count/tags[0][1])+'rem';
    b.setAttribute('aria-label',tag+', '+count+' sources');
    b.onclick = () => {topic = topic===tag?'':tag; selected=''; render();};
    cloud.append(b);
  }
  function render() {
    const query=el('query').value.trim().toLowerCase(), status=el('status').value;
    const allowed = id => !status || byId.get(id).status===status;
    const hits=sources.filter(s=>(!topic || s.topics.includes(topic)) && (!status || s.records.some(allowed)) && s.search.includes(query));
    const groups=records.map(r=>({r,number:hits.filter(s=>s.records.includes(r.id)).length})).filter(g=>g.number && allowed(g.r.id)).sort((a,b)=>b.number-a.number);
    if (!groups.some(g=>g.r.id===selected)) selected='';
    const visible=hits.filter(s=>!selected || s.records.includes(selected)).sort((a,b)=>b.date.localeCompare(a.date)||a.publisher.localeCompare(b.publisher));
    for(const b of cloud.children) b.setAttribute('aria-pressed',String(b.dataset.tag===topic));
    el('counts').textContent=groups.length+' campaign records · '+visible.length+' of '+sources.length+' sources'+(topic?' · '+topic:'');
    el('selection').textContent=selected?byId.get(selected).summary:'Select a campaign to isolate its reporting. Dates refer to publication.';
    const panel=el('campaigns'); panel.replaceChildren();
    for(const {r,number} of groups) {
      const b=element('button',null,'record-button');
      b.setAttribute('aria-pressed',String(selected===r.id));
      b.append(element('span',r.title),element('small',r.status+' · '+number+' linked '+(number===1?'source':'sources')));
      const bar=element('span',null,'meter');bar.style.width=(100*number/groups[0].number)+'%';b.append(bar);
      b.onclick=()=>{selected=selected===r.id?'':r.id;render();panel.querySelector('[data-id="'+r.id+'"]').focus();};
      b.dataset.id=r.id;panel.append(b);
    }
    if(!groups.length)panel.append(element('p','No matching campaign records.'));
    const archive=el('articles'); archive.replaceChildren();archive.scrollTop=0;
    for(const s of visible) {
      const row=element('div',null,'article-line'), a=element('a',s.title);a.href=s.url;
      row.append(element('small',[s.publisher,s.date].filter(Boolean).join(' · ')),a,element('small',s.topics.join(' · ')));archive.append(row);
    }
    if(!visible.length)archive.append(element('p','No matching sources. Clear the filters to see the full archive.'));
  }
  el('query').oninput=()=>{selected='';render();};el('status').onchange=()=>{selected='';render();};
  el('clear').onclick=()=>{topic='';selected='';el('query').value='';el('status').value='';render();};render();
}
start().catch(()=>{el('counts').textContent='The index could not load. Reload the page or use the dataset link below.';});