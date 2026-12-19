const CSS = `[hidden]{display:none!important}*{box-sizing:border-box}body{margin:0;font:15px system-ui;background:#0e1116;color:#e6e8eb}
header{padding:10px 14px;background:#161b22;display:flex;justify-content:space-between;align-items:center}
h1{font-size:16px;margin:0}main{display:grid;gap:10px;padding:10px;max-width:1100px;margin:auto}
@media(min-width:800px){main.live{grid-template-columns:1.3fr 1fr}}
.card{background:#161b22;border-radius:10px;padding:10px;display:flex;flex-direction:column}
.box{height:320px;overflow:auto;font-size:14px}.box div{padding:4px 0;border-bottom:1px solid #222}
.cap{color:#7ee787}.n{color:#58a6ff;font-weight:600}input,button{font:inherit;padding:9px;border-radius:8px;border:1px solid #30363d;background:#0d1117;color:inherit}
button{background:#238636;border:0;cursor:pointer}button.alt{background:#30363d}iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:8px;background:#000}
.row{display:flex;gap:6px;margin-top:8px}.row input{flex:1}.auth{max-width:340px;margin:40px auto;gap:8px}`;
export const PAGE = `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Hearing Live</title><style>${CSS}</style>
<header><h1>Senate Banking Hearing: Live</h1><span id=who></span></header>
<main id=auth class="card auth"><b>Free sign up to join the live room</b>
<input id=u placeholder="Username"><input id=p type=password placeholder="Password (6+ chars)">
<button onclick="go('signup')">Sign up</button><button class=alt onclick="go('login')">Log in</button><small id=err style=color:#f85149></small></main>
<main id=app class=live hidden>
<div class=card><div id=vid></div><div class=row><button id=tts onclick=toggleTTS()>Turn on voice</button><span id=online style="margin:auto 0 auto 8px;opacity:.7"></span></div><div id=st style="opacity:.7;font-size:12px;margin-top:6px"></div>
<b style=margin-top:10px>Live transcript</b><div class=box id=caps></div></div>
<div class=card><b>Chat room</b><div class=box id=chat style=height:420px></div>
<div class=row><input id=m placeholder="Say something" maxlength=500 onkeydown="if(event.key=='Enter')send()"><button onclick=send()>Send</button></div></div>
<div class=card style="grid-column:1/-1"><b>Both sides <small style=opacity:.6>(AI summary of the latest testimony)</small></b><div id=argt style="opacity:.8;margin:6px 0">Appears after a few minutes of transcript.</div><div id=args style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))"></div><small style="opacity:.6;margin-top:8px">Auto-transcribed and AI-written, so it can contain errors. <a style=color:#58a6ff href=/api/transcript>Download full transcript</a></small></div></main>
<script>
let ws,voice=false;const $=i=>document.getElementById(i);
async function go(k){const r=await fetch('/api/'+k,{method:'POST',body:JSON.stringify({name:$('u').value,password:$('p').value})});const j=await r.json();
if(!r.ok){$('err').textContent=j.error;return}localStorage.tok=j.token;localStorage.nm=j.name;start()}
function start(){if(!localStorage.tok)return;$('auth').hidden=true;$('app').hidden=false;$('who').textContent=localStorage.nm;
ws=new WebSocket((location.protocol=='https:'?'wss://':'ws://')+location.host+'/ws?token='+localStorage.tok);
ws.onclose=()=>setTimeout(start,2000);
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.kind=='init'){$('caps').innerHTML='';$('chat').innerHTML='';embed(m.embed);m.hist.forEach(x=>add(x,false));if(m.args)showArgs(m.args);$('online').textContent=m.online+' online'}
else if(m.kind=='embed')embed(m.embed);else if(m.kind=='args')showArgs(m);else add(m,true)}}
ws=null;let curE='',kick=0;document.addEventListener('pointerdown',()=>{if(!kick&&curE){kick=1;embed(curE)}},{once:true});function embed(u){curE=u||'';$('vid').innerHTML='';if(u&&u.startsWith('https://')){const f=document.createElement('iframe');f.src=u;f.allow='autoplay;fullscreen;encrypted-media;picture-in-picture';f.allowFullscreen=true;$('vid').append(f)}else $('vid').innerHTML='<p style=opacity:.7>No embeddable video yet. <a style=color:#58a6ff target=_blank rel=noopener href=https://www.banking.senate.gov/hearings/protecting-americas-ai-advantage-oversight-of-us-export-controls>Open the official Senate stream</a> in another tab; the live transcript and chat work either way.</p>'}
function add(m,speak){const d=document.createElement('div'),box=m.kind=='cap'?$('caps'):$('chat');
if(m.kind=='cap'){d.className='cap';d.textContent=m.text;if(speak&&voice)say(m.text)}else{const n=document.createElement('span');n.className='n';n.textContent=m.name+': ';d.append(n,document.createTextNode(m.text))}
box.append(d);box.scrollTop=box.scrollHeight}
function showArgs(a){$('argt').textContent='Topic: '+a.topic;const box=$('args');box.innerHTML='';for(const [lab,list,col] of [[a.side_a_label,a.side_a,'#58a6ff'],[a.side_b_label,a.side_b,'#f0883e']]){const d=document.createElement('div');d.style.cssText='background:#0d1117;border-radius:8px;padding:10px;border-top:3px solid '+col;const h=document.createElement('b');h.textContent=lab;d.append(h);for(const t of list){const q=document.createElement('p');q.style.margin='6px 0';q.textContent='• '+t;d.append(q)}box.append(d)}}
function send(){const t=$('m').value.trim();if(t&&ws.readyState==1){ws.send(JSON.stringify({t:'chat',text:t}));$('m').value=''}}
function say(t){const u=new SpeechSynthesisUtterance(t);u.rate=1.05;speechSynthesis.speak(u)}
function toggleTTS(){voice=!voice;$('tts').textContent=voice?'Voice on':'Turn on voice';if(voice)say('Voice on');else speechSynthesis.cancel()}
async function poll(){try{const j=await(await fetch('/api/status')).json();$('st').textContent=j.status+(j.err?' ('+j.err+')':'')}catch{}}
setInterval(poll,15000);poll();
start();
</script>`;
export const OPERATOR = `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Operator</title><style>${CSS}</style>
<main class="card auth" style="max-width:520px"><b>Operator console</b>
<input id=k type=password placeholder="Admin key">
<input id=e placeholder="https:// embed URL of the live video (optional)"><button class=alt onclick=setEmbed()>Set video embed</button>
<hr style=width:100%;border-color:#30363d><small>Open the hearing stream in another browser tab (desktop Chrome). Click start, choose that tab, and tick "Share tab audio". Audio is sent in 10 second chunks to be transcribed.</small>
<button onclick=cap()>Start capturing tab audio</button><button class=alt onclick=stop()>Stop</button>
<input id=t placeholder="Or type/paste a caption line"><button class=alt onclick=manual()>Send line</button><button class=alt onclick="dl('both-sides')">Download Novion training data (both sides)</button><button class=alt onclick="dl('reasoning')">Download reasoning and logic training data</button><button class=alt onclick="dl('transcript')">Download transcript training data</button><pre id=log style="white-space:pre-wrap;font-size:12px"></pre></main>
<script>
const $=i=>document.getElementById(i),H=()=>({'x-admin-key':$('k').value});let run=false,stream;
const log=s=>$('log').textContent=s+'\\n'+$('log').textContent.slice(0,1500);
async function setEmbed(){const r=await fetch('/api/config',{method:'POST',headers:H(),body:JSON.stringify({embed:$('e').value})});log('embed '+r.status)}
async function manual(){const r=await fetch('/api/caption',{method:'POST',headers:{...H(),'content-type':'application/json'},body:JSON.stringify({text:$('t').value})});$('t').value='';log('line '+r.status)}
async function cap(){stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});const a=new MediaStream(stream.getAudioTracks());
if(!a.getAudioTracks().length){log('No audio shared. Tick Share tab audio.');return}run=true;loop(a)}
function loop(a){if(!run)return;const rec=new MediaRecorder(a,{mimeType:'audio/webm'}),ch=[];rec.ondataavailable=e=>ch.push(e.data);
rec.onstop=async()=>{const b=new Blob(ch,{type:'audio/webm'});fetch('/api/caption',{method:'POST',headers:H(),body:b}).then(async r=>log(r.status+' '+((await r.text()).slice(0,80))));};
rec.start();setTimeout(()=>{rec.stop();loop(a)},10000)}
async function dl(k){const r=await fetch('/api/training.jsonl?kind='+k,{headers:H()});if(!r.ok){log('download '+r.status);return}const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());a.download='novion-'+k+'.jsonl';a.click();log('downloaded '+k)}
function stop(){run=false;stream&&stream.getTracks().forEach(t=>t.stop());log('stopped')}
</script>`;
