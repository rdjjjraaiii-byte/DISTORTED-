// DISTORTED DOWNLOADER frontend
// API base: same origin. Run server.js from this package for real extraction/downloads.
const API_BASE = '';
const state = { mode: 'video', info: null, selectedHeight: 1080, jobId: null, poller: null, history: [] };
const $ = id => document.getElementById(id);
const toast = message => { const el=$('toast'); el.textContent=message; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),2600); };
const setStatus = (message, pct=null) => { $('statusText').textContent=message.toUpperCase(); if(pct!==null){$('progressBar').style.width=Math.max(0,Math.min(100,pct))+'%';$('progressPct').textContent=Math.round(pct)+'%';} };
function prettyDuration(seconds){ if(!seconds)return '—'; const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=Math.floor(seconds%60); return h?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`; }
function prettyNumber(n){return n==null?'—':Number(n).toLocaleString();}
function renderQualities(heights){
  const list=$('qualityList'); list.innerHTML='';
  const available=[...new Set((heights||[]).filter(Boolean).map(Number))].sort((a,b)=>a-b);
  const choices=available.length?available:[360,720,1080];
  choices.forEach(h=>{const b=document.createElement('button');b.className='quality';b.dataset.quality=h;b.textContent=h>=2160?'4K':`${h}p`;if(h===state.selectedHeight)b.classList.add('selected');b.onclick=()=>selectQuality(h);list.appendChild(b);});
  if(!choices.includes(state.selectedHeight)){state.selectedHeight=choices[choices.length-1];selectQuality(state.selectedHeight);}
}
function selectQuality(height){state.selectedHeight=Number(height);document.querySelectorAll('.quality').forEach(b=>b.classList.toggle('selected',Number(b.dataset.quality)===state.selectedHeight));}
async function analyze(){
  const url=$('urlInput').value.trim();
  if(!url){toast('Paste a video link first.');return;}
  try{new URL(url);}catch{toast('That link does not look valid.');return;}
  $('analyzeBtn').disabled=true;$('analyzeBtn').innerHTML='<span>◌</span> ANALYZING...';setStatus('Analyzing link',0);
  try{
    const response=await fetch(`${API_BASE}/api/analyze`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not analyze this link.');
    state.info=data; $('videoTitle').textContent=data.title||'Video ready';$('videoUploader').textContent=data.uploader||data.channel||'Unknown creator';
    $('videoMeta').textContent=`◉ ${prettyNumber(data.view_count)} views  ·  ◷ ${prettyDuration(data.duration)}`;
    $('platform').innerHTML=`<span class="platform-dot"></span>${(data.extractor||data.platform||'VIDEO').toString().toUpperCase()}`;
    $('duration').textContent=prettyDuration(data.duration);
    if(data.thumbnail){$('thumbnail').src=data.thumbnail;$('thumbnail').hidden=false;$('thumbPlaceholder').hidden=true;}else{$('thumbnail').hidden=true;$('thumbPlaceholder').hidden=false;}
    renderQualities(data.qualities||data.availableHeights||[]);
    $('downloadBtn').disabled=false;setStatus('Ready to download',0);toast('Video analyzed. Choose a quality.');
  }catch(err){setStatus('Analysis failed',0);toast(err.message);}
  finally{$('analyzeBtn').disabled=false;$('analyzeBtn').innerHTML='<span>⇩</span> ANALYZE LINK <b>///</b>';}
}
async function startDownload(){
  if(!state.info){toast('Analyze a link first.');return;}
  $('downloadBtn').disabled=true;setStatus('Starting download',0);
  try{
    const response=await fetch(`${API_BASE}/api/download`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:$('urlInput').value.trim(),quality:state.selectedHeight,mode:state.mode,format:$('formatSelect').value})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not start download.');
    state.jobId=data.jobId;pollJob();
  }catch(err){setStatus('Download failed',0);toast(err.message);$('downloadBtn').disabled=false;}
}
async function pollJob(){
  clearTimeout(state.poller);
  try{
    const response=await fetch(`${API_BASE}/api/progress/${encodeURIComponent(state.jobId)}`);const job=await response.json();if(!response.ok)throw new Error(job.error||'Could not read download status.');
    setStatus(job.status||'Downloading',job.progress||0);
    if(job.state==='finished'){
      clearTimeout(state.poller);setStatus('Download complete',100);toast('Your video is ready.');
      const a=document.createElement('a');a.href=`${API_BASE}/api/file/${encodeURIComponent(state.jobId)}`;a.download=job.filename||'distorted-video';document.body.appendChild(a);a.click();a.remove();
      state.history.unshift({title:state.info?.title||job.filename||'Video',filename:job.filename||'',date:new Date().toLocaleString()});
      $('downloadBtn').disabled=false;return;
    }
    if(job.state==='error'){throw new Error(job.error||'Download failed.');}
    state.poller=setTimeout(pollJob,1000);
  }catch(err){setStatus('Download failed',0);toast(err.message);$('downloadBtn').disabled=false;}
}
async function pasteLink(){try{const text=await navigator.clipboard.readText();if(text){$('urlInput').value=text;toast('Link pasted.');}else toast('Clipboard is empty.');}catch{toast('Clipboard permission unavailable. Paste into the field.');}}
function showView(view){
  document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  const panel=$('secondaryPanel');if(view==='home'){panel.hidden=true;return;}
  panel.hidden=false;const titles={queue:'BATCH QUEUE',history:'DOWNLOAD HISTORY',library:'VIDEO LIBRARY',storage:'STORAGE MANAGER',settings:'SETTINGS'};
  $('secondaryTitle').textContent=titles[view]||view.toUpperCase();const content=$('secondaryContent');content.innerHTML='';
  if(view==='history'||view==='library'){if(!state.history.length){content.textContent='No completed downloads in this session yet.';}else state.history.forEach(item=>{const row=document.createElement('div');row.className='history-item';row.textContent=`${item.title} — ${item.date}`;content.appendChild(row);});}
  else if(view==='settings')content.textContent='Downloads are processed by the backend configured in server.js. Choose a supported quality after analyzing a public video link.';
  else if(view==='storage')content.textContent='Downloaded files are saved by the backend in its downloads folder. Use your app builder or device file manager to access them.';
  else content.textContent='Your queue is empty.';
}
$('analyzeBtn').addEventListener('click',analyze);$('downloadBtn').addEventListener('click',startDownload);$('pasteBtn').addEventListener('click',pasteLink);$('clipboardCard').addEventListener('click',pasteLink);
$('urlInput').addEventListener('keydown',e=>{if(e.key==='Enter')analyze();});
document.querySelectorAll('.tab').forEach(tab=>tab.addEventListener('click',()=>{state.mode=tab.dataset.mode;document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t===tab));$('optionNote').textContent=state.mode==='audio'?'Audio-only download selected.':'Video download selected.';}));
document.querySelectorAll('.quality').forEach(b=>b.addEventListener('click',()=>selectQuality(b.dataset.quality)));
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));
$('settingsTop').addEventListener('click',()=>showView('settings'));$('closeSecondary').addEventListener('click',()=>showView('home'));
setStatus('Ready to analyze',0);
