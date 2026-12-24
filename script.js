const $=s=>document.querySelector(s);
let S={name:'',list:[],char:null},card=0,timer,seq=0,bgTimer;
try{S=JSON.parse(localStorage.getItem('aw26'))||S}catch(e){}
const save=()=>{try{localStorage.setItem('aw26',JSON.stringify(S))}catch(e){}};
const via=u=>'https://wsrv.nl/?url='+encodeURIComponent(u);
const PLACEHOLDER_COVER='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900"><rect width="600" height="900" fill="#12043a"/><path d="M0 700 600 350v550H0" fill="#4b2bd6"/><circle cx="430" cy="210" r="120" fill="#c8ff00"/><text x="50%" y="55%" fill="white" font-family="sans-serif" font-size="54" font-weight="bold" text-anchor="middle">ANIME</text></svg>');
async function backup(q){
  const r=await fetch('https://api.jikan.moe/v4/anime?limit=10&q='+encodeURIComponent(q));
  if(!r.ok)throw r.status;
  return (await r.json()).data.filter(a=>!/^Rx\b/i.test(a.rating||'')&&!(a.genres||[]).some(g=>g.name.toLowerCase()==='hentai')).map(a=>({id:'m'+a.mal_id,title:{english:a.title_english,romaji:a.title,native:a.title_japanese},coverImage:{extraLarge:via(a.images.jpg.large_image_url)},genres:a.genres.map(g=>g.name),duration:parseInt(a.duration)||24,episodes:a.episodes,status:a.status==='Not yet aired'?'NOT_YET_RELEASED':'',startDate:{year:a.year},characters:{nodes:[]}}));
}
async function api(query,variables){
  const r=await fetch('https://graphql.anilist.co',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,variables})});
  if(!r.ok)throw r.status;
  return (await r.json()).data.Page.media;
}
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};

$('#q').oninput=e=>{
  clearTimeout(timer);const s=e.target.value.trim(),id=++seq,box=$('#hits');
  if(s.length<2)return box.replaceChildren();
  timer=setTimeout(async()=>{
    box.textContent='Searching…';
    try{
      const query=`query($s:String){Page(perPage:10){media(search:$s,type:ANIME,sort:SEARCH_MATCH){id isAdult title{english romaji native} coverImage{extraLarge} genres duration episodes status startDate{year} nextAiringEpisode{episode} characters(sort:FAVOURITES_DESC,perPage:8){nodes{name{full} image{large}}}}}}`;
      let found=false,lastError,resultAttempt=-1;
      const terms=[s];
      const words=s.match(/[\p{L}\p{N}]+/gu)||[];
      const longest=words.reduce((a,b)=>b.length>a.length?b:a,'');
      if(longest){
        terms.push(longest);
        if(longest.length>4)terms.push(longest.slice(0,-1));
      }
      const usable=items=>items.filter(a=>a.status!=='NOT_YET_RELEASED'&&!(a.startDate.year>2026)&&!a.genres.some(g=>g.toLowerCase()==='hentai'));
      let m=[];
      for(let i=0;i<terms.length;i++){
        let anilist=[];
        try{anilist=await api(query,{s:terms[i]});found=true}catch(err){lastError=err}
        if(id!==seq)return;
        if(usable(anilist).length)m=usable(anilist);
        else{
          try{m=await backup(terms[i]);found=true}catch(err){lastError=err;m=[]}
        }
        if(id!==seq)return;
        m=usable(m);
        if(m.length){resultAttempt=i;break}
      }
      if(!m.length&&!found&&lastError)throw lastError;
      if(id!==seq)return;
      const titleFor=a=>a.title.english||a.title.romaji||a.title.native;
      const rows=m.slice(0,10).map(a=>{
        const title=titleFor(a);
        return el('button',{className:'row quiet',onclick:()=>add(a,title)},el('img',{src:a.coverImage.extraLarge,alt:'',loading:'lazy',decoding:'async'}),el('span',{textContent:title}));
      });
      if(m.length){
        box.replaceChildren(...(resultAttempt>0?[el('div',{textContent:'Did you mean:'}),...rows]:rows));
      }else{
        const episodes=el('input',{type:'number',inputMode:'numeric',min:0,max:2000,step:1,value:12,ariaLabel:'Episodes watched for '+s,title:'Episodes watched'});
        box.replaceChildren(el('div',{textContent:'No match. Check the spelling or try fewer words.'}),el('div',{className:'row'},el('span',{textContent:'Add “'+s+'” manually'}),episodes,el('button',{textContent:'Add it anyway',onclick:()=>addCustom(s,episodes.value)})));
      }
    }catch(err){if(id===seq)box.textContent=err===429?'Too many searches. Wait a minute and try again.':'Search can’t reach the anime database from here. In a chat preview it is blocked: open the site in your browser or host it.'}
  },500);
};
let manualId=0;
function addCustom(title,episodes){
  const eps=Math.min(2000,Math.max(0,Math.trunc(Number(episodes))||0));
  S.list.push({id:'custom-'+Date.now()+'-'+(++manualId),title,img:PLACEHOLDER_COVER,genres:[],min:24,max:2000,eps,fav:!S.list.length,chars:[]});
  seq++;$('#q').value='';$('#hits').replaceChildren();render();
}
function add(a,title){
  if(!S.list.some(x=>x.id===a.id)){
    const max=a.nextAiringEpisode?a.nextAiringEpisode.episode-1:a.episodes||2000;
    S.list.push({id:a.id,title,img:a.coverImage.extraLarge,genres:a.genres,min:a.duration||24,max,eps:Math.min(12,max),fav:!S.list.length,chars:a.characters.nodes.map(c=>({name:c.name.full,img:c.image.large}))});
  }
  seq++;$('#q').value='';$('#hits').replaceChildren();render();
}
function render(){
  $('#list').replaceChildren(...ranked().map(a=>{
    const row=el('div',{className:'row anime-row'});row.dataset.id=String(a.id);
    const meta=el('div',{className:'anime-meta'},el('img',{src:a.img,alt:'',loading:'lazy',decoding:'async'}),el('span',{className:'anime-title',textContent:a.title}),el('small',{className:'anime-hours',textContent:formatHours(a)}));
    const input=el('input',{type:'number',inputMode:'numeric',step:1,min:0,max:a.max,value:a.eps,ariaLabel:'Episodes of '+a.title+' watched in 2026',title:'Episodes watched in 2026'});
    input.oninput=e=>{
      if(e.target.value==='')return;
      const value=Math.max(0,Math.min(a.max,Math.trunc(Number(e.target.value))||0));
      a.eps=value;e.target.value=value;updateRanking();
    };
    const setEpisodes=value=>{a.eps=Math.max(0,Math.min(a.max,value));render()};
    const controls=el('div',{className:'episode-controls'},
      el('button',{className:'quiet',textContent:'−',ariaLabel:'Decrease episodes for '+a.title,onclick:()=>setEpisodes(a.eps-1)}),
      input,
      el('button',{className:'quiet',textContent:'+',ariaLabel:'Increase episodes for '+a.title,onclick:()=>setEpisodes(a.eps+1)}),
      el('button',{className:'quiet',textContent:'12',ariaLabel:'Set 12 episodes for '+a.title,onclick:()=>setEpisodes(12)}),
      el('button',{className:'quiet',textContent:'24',ariaLabel:'Set 24 episodes for '+a.title,onclick:()=>setEpisodes(24)}),
      el('button',{className:'quiet',textContent:'All',ariaLabel:'Set all '+a.max+' episodes for '+a.title,onclick:()=>setEpisodes(a.max)}),
      el('button',{className:'quiet'+(a.fav?' on':''),textContent:'★',ariaLabel:'Set as favorite',onclick:()=>{S.list.forEach(x=>x.fav=x===a);render()}}),
      el('button',{className:'quiet',textContent:'✕',ariaLabel:'Remove',onclick:()=>{S.list=S.list.filter(x=>x!==a);if(a.fav&&S.list[0])S.list[0].fav=true;if(a.chars.some(c=>c.name===S.char?.name))S.char=null;render()}}));
    row.append(meta,controls);
    return row;
  }));
  renderCharacters();
  $('#make').disabled=!S.list.length;
  save();if(!S.list.length)$('#out').hidden=true;else if(!$('#out').hidden)draw();
}
function renderCharacters(){
  const chars=ranked().flatMap(a=>a.chars.slice(0,6));
  $('#ch').hidden=!chars.length;
  $('#chars').replaceChildren(...chars.map(c=>el('button',{className:'quiet'+(S.char?.name===c.name?' on':''),onclick:()=>{S.char=c;render()}},el('img',{src:c.img,alt:'',loading:'lazy',decoding:'async'}),c.name)));
}
const ranked=()=>[...S.list].sort((a,b)=>b.eps*b.min-a.eps*a.min||b.eps-a.eps);
const hours=a=>a.eps*a.min/60;
const formatNumberHours=value=>`${(Math.round(value*10)/10).toFixed(1)}h`;
const formatHours=a=>formatNumberHours(hours(a));
function updateRanking(){
  const rows=new Map([...$('#list').children].map(row=>[row.dataset.id,row]));
  ranked().forEach(a=>{
    const row=rows.get(String(a.id));
    if(row){row.querySelector('.anime-hours').textContent=formatHours(a);$('#list').append(row)}
  });
  renderCharacters();
  save();
  if(!$('#out').hidden)draw();
}
function stats(){
  const genres={};let eps=0,min=0;
  S.list.forEach(a=>{
    eps+=a.eps;min+=a.eps*a.min;
    a.genres.forEach(name=>{
      const genre=genres[name]||(genres[name]={name,hours:0,count:0});
      genre.hours+=hours(a);genre.count++;
    });
  });
  return{
    eps,hours:Math.round(min/60),
    genres:Object.values(genres).sort((a,b)=>b.hours-a.hours||b.count-a.count||a.name.localeCompare(b.name))
  };
}
const cache={};
function image(src){
  return new Promise(res=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>res(i);i.onerror=()=>res(null);i.src=src});
}
const load=src=>cache[src]||=(async()=>{
  if(src.startsWith('data:'))return await image(src);
  const corsSrc=src+(src.includes('?')?'&':'?')+'cors';
  return await image(corsSrc)||await image(via(src));
})();
async function paint(cv,n){
  const x=cv.getContext('2d'),s=stats(),top=ranked(),lead=top[0],favorite=S.list.find(a=>a.fav)||lead;
  await Promise.all([document.fonts.load('900 80px Unbounded'),document.fonts.load('700 40px "DM Sans"')]);
  const imgs=await Promise.all(top.slice(0,5).map(a=>load(a.img)));
  const chr=S.char&&await load(S.char.img);
  const text=(t,px,py,size,color='#fff',w=920)=>{x.fillStyle=color;x.font=`900 ${size}px Unbounded, sans-serif`;
    while(size>34&&x.measureText(t).width>w){size-=4;x.font=`900 ${size}px Unbounded, sans-serif`}
    if(x.measureText(t).width>w){while(t.length>1&&x.measureText(t+'…').width>w)t=t.slice(0,-1);t+='…'}x.fillText(t,px,py)};
  const box=(c,px,py,w,h)=>{x.fillStyle=c;x.fillRect(px,py,w,h)};
  const pic=(i,px,py,w,h)=>{if(!i)return box('#3b1d8f',px,py,w,h);
    const k=Math.max(w/i.width,h/i.height);x.drawImage(i,(i.width-w/k)/2,(i.height-h/k)/2,w/k,h/k,px,py,w,h)};
  const ranking=(px,py,w,limit=5,size=28,gap=38,color='#fff')=>{
    top.slice(0,limit).forEach((a,i)=>{
      text(`${i+1}. ${a.title}`,px,py+i*gap,size,color,w-145);
      x.fillStyle=color;x.font=`900 ${size}px Unbounded, sans-serif`;x.textAlign='right';x.fillText(formatHours(a),px+w,py+i*gap);x.textAlign='left';
    });
  };
  const genreBars=(genres,px,topY,w,h,gap,size,color='#fff')=>{
    const maxHours=genres[0]?.hours||0;
    genres.forEach((genre,i)=>{
      const y=topY+i*gap;
      box('#12043a',px,y,w,h);
      box('#4b2bd6',px,y,w*(maxHours?genre.hours/maxHours:0),h);
      let labelSize=size;x.fillStyle=color;x.font=`900 ${labelSize}px Unbounded, sans-serif`;
      while(labelSize>8&&x.measureText(genre.name).width>w-150){labelSize--;x.font=`900 ${labelSize}px Unbounded, sans-serif`}
      x.fillText(genre.name,px+18,y+h*.68);
      x.fillStyle=color;x.font=`900 ${size}px Unbounded, sans-serif`;x.textAlign='right';
      x.fillText(formatNumberHours(genre.hours),px+w-18,y+h*.68);x.textAlign='left';
    });
  };
  const alsoWatched=(genres,px,baseline,w)=>{
    const content='Also watched: '+(genres.length?genres.map(g=>g.name).join(', '):'none');
    let size=32,lines=[];
    const wrap=fontSize=>{
      x.font=`700 ${fontSize}px "DM Sans", sans-serif`;
      const words=content.split(/\s+/),out=[];let line='';
      for(const word of words){
        const candidate=line?line+' '+word:word;
        if(line&&x.measureText(candidate).width>w){out.push(line);line=word}else line=candidate;
      }
      if(line)out.push(line);
      return out;
    };
    do{
      lines=wrap(size);
      if(baseline+(lines.length-1)*size*1.12+size*.35<=1865)break;
      size--;
    }while(size>8);
    box('#12043a',70,1794,940,92);
    x.fillStyle='#fff';x.font=`700 ${size}px "DM Sans", sans-serif`;
    lines.forEach((line,i)=>x.fillText(line,px,baseline+i*size*1.12));
  };
  const who=S.name?S.name+'’s':'My';
  if(n===0){
    pic(imgs[0],0,0,1080,1920);
    const g=x.createLinearGradient(0,900,0,1920);g.addColorStop(0,'#12043a00');g.addColorStop(.5,'#12043af2');g.addColorStop(1,'#12043a');box(g,0,900,1080,1020);
    box('#c8ff00',60,70,700,90);text(who+' #1 of 2026',90,132,40,'#12043a',640);
    text(lead.title,70,1300,88,'#fff',940);
    text(`${lead.eps} episodes this year · ${formatHours(lead)} watched`,70,1370,38,'#c8ff00');
    const leadGenres=s.genres.filter(g=>lead.genres.includes(g.name)).slice(0,3).map(g=>g.name);
    text(leadGenres.join(', '),70,1435,32);
    text('My favorite',70,1520,34,'#c8ff00');text(favorite.title,70,1570,40,'#fff',940);
    text('Top anime',70,1650,30,'#c8ff00');ranking(70,1700,940,5,28,34);
  }else if(n===1){
    box('#ff2bd6',0,0,1080,1920);
    x.save();x.translate(540,520);x.rotate(-.2);for(let i=0;i<7;i++)box(i%2?'#12043a':'#c8ff00',-800,-430+i*120,1600,60);x.restore();
    text(S.name?S.name+"'s 2026":'My 2026',70,150,56,'#12043a');
    box('#12043a',70,220,940,440);
    text(String(s.hours),120,500,220,'#c8ff00',840);
    text(s.hours===1?'hour of anime':'hours of anime',120,600,56,'#fff',840);
    text(`${s.eps} episodes`,70,750,56,'#12043a');
    text('Top anime',70,850,40,'#12043a');
    box('#12043a',70,875,940,320);
    ranking(90,920,900,5,28,60,'#fff');
    text('Top genres',70,1270,40,'#12043a');
    genreBars(s.genres.slice(0,5),70,1310,940,84,98,36);
    alsoWatched(s.genres.slice(5),90,1820,900);
  }else{
    box('#c8ff00',0,0,1080,1920);
    x.fillStyle='#ff2bd6';x.beginPath();x.arc(1080,260,520,0,7);x.fill();
    x.fillStyle='#00c2ff';x.beginPath();x.arc(0,900,330,0,7);x.fill();
    box('#12043a',210,120,700,940);pic(imgs[0],180,90,700,940);
    if(chr){x.save();x.beginPath();x.arc(850,960,170,0,7);x.clip();pic(chr,680,790,340,340);x.restore();
      box('#12043a',60,1070,960,80);text('Favorite: '+S.char.name,90,1123,36,'#fff',900)}
    const ink='#12043a';
    text('Top anime',70,1240,40,ink);text('Top genres',600,1240,40,ink);
    ranking(70,1315,490,5,28,68,ink);
    genreBars(s.genres.slice(0,5),600,1270,420,54,68,22,ink);
    text('Hours watched',70,1700,38,ink);text(String(s.hours),70,1820,110,ink,500);
    text('Anime',600,1760,52,ink);text('Wrapped 2026',600,1825,42,ink,420);
  }
  text('Noor_FromX',70,n===1?1895:1885,30,n===2?'#12043a':'#fff',940);
}
const names=['Favorite','Stats','Final card'];
let job=Promise.resolve();
function draw(){
  [...$('#tabs').children].forEach((b,i)=>b.className='quiet'+(i===card?' on':''));
  return job=job.then(()=>paint($('#c'),card)).catch(console.error);
}
$('#tabs').append(...names.map((t,i)=>el('button',{textContent:t,onclick:()=>{card=i;draw()}})));
async function download(n){
  const cv=el('canvas',{width:1080,height:1920});await paint(cv,n);
  cv.toBlob(b=>{const a=el('a',{href:URL.createObjectURL(b),download:`anime-wrapped-2026-${n+1}.png`});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)});
}
$('#make').onclick=async()=>{card=2;$('#out').hidden=false;await draw();$('#out').scrollIntoView({behavior:'smooth'})};
$('#dl').onclick=()=>download(card);
$('#all').onclick=async()=>{for(let i=0;i<3;i++)await download(i)};
$('#name').value=S.name;$('#name').oninput=e=>{S.name=e.target.value;save();if(!$('#out').hidden)draw()};
render();

api(`{Page(perPage:12){media(type:ANIME,sort:TRENDING_DESC,isAdult:false){bannerImage coverImage{large}}}}`).then(m=>{
  const posters=m.map(a=>a.coverImage.large);$('#wall div').append(...[...posters,...posters].map(src=>el('img',{src,alt:'',loading:'lazy',decoding:'async'})));
  const pics=m.map(a=>a.bannerImage).filter(Boolean),layers=document.querySelectorAll('#bg div');let i=0;
  if(!pics.length)return;
  const next=()=>{const l=layers[i%2];l.style.backgroundImage=`url("${pics[i%pics.length]}")`;l.classList.add('on');layers[(i+1)%2].classList.remove('on');i++};
  next();
  const start=()=>{if(document.visibilityState==='visible'&&!bgTimer&&!matchMedia('(prefers-reduced-motion: reduce)').matches)bgTimer=setInterval(next,9000)};
  const stop=()=>{clearInterval(bgTimer);bgTimer=null};
  document.body.classList.toggle('hidden',document.hidden);
  document.addEventListener('visibilitychange',()=>{document.body.classList.toggle('hidden',document.hidden);if(document.hidden)stop();else start()});
  start();
}).catch(()=>{});
