const $=s=>document.querySelector(s),main=$('#main'),modal=$('#modal')
let timer
function note(t){clearTimeout(timer);$('#notice').textContent=t;timer=setTimeout(()=>$('#notice').textContent='',4500)}
window.onunhandledrejection=e=>{if(modal.open)$('#error').textContent=e.reason.message;else note(e.reason.message)}
async function api(action,data={},file){
 const r=await fetch('/'+action,{method:'POST',headers:{'x-vault':'1',...(file?{'x-name':encodeURIComponent(file.name)}:{})},body:file||JSON.stringify(data)})
 if(!r.ok)throw Error(await r.text())
 if(r.headers.has('content-disposition')){
 const a=document.createElement('a');a.download=decodeURIComponent(r.headers.get('content-disposition').split("''")[1]);a.href=URL.createObjectURL(await r.blob());a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);return}
 return r.json()}
function btn(parent,title,fn){const b=document.createElement('button');b.textContent=title;b.onclick=fn;parent.append(b)}
function auth(register=false){
 main.innerHTML=`<section><span class="tag">PRIVATE FILE STORAGE</span><h1>${register?'Create your vault':'Welcome back'}</h1><p>Store encrypted files and share them with time-limited links.</p><form>Email<input required type=email autocomplete=username>Password<input required type=password minlength=8 placeholder="At least 8 characters" autocomplete="${register?'new':'current'}-password"><button class="primary">${register?'Create account':'Sign in'}</button></form><p></p></section>`
 btn($('section'),register?'Sign in instead':'Create an account',()=>auth(!register))
 $('form').onsubmit=async e=>{e.preventDefault();await api(register?'register':'login',{email:$('input').value,pass:$('[type=password]').value});dashboard()}}
function popup(html){modal.innerHTML=html+'<p id="error" role="alert"></p>';btn(modal,'Close',()=>modal.close());if(!modal.open)modal.showModal()}
function link(token){
 popup('<h2>Share link</h2><p>Open on this computer in another browser or private window. Send the password separately if you set one.</p><input readonly aria-label="Share URL"><button class="primary">Copy link</button>')
 const input=$('dialog input');input.value=location.origin+'/#'+token
 $('dialog button').onclick=async e=>{input.select();await navigator.clipboard.writeText(input.value);e.target.textContent='Copied'}}
function share(id){
 popup('<h2>Create a link</h2><p>A new link replaces any previous link for this file.</p><form>Expires after<select><option value="1">1 hour</option><option selected value="24">24 hours</option><option value="168">7 days</option></select>Link password (optional)<input type=password autocomplete=new-password minlength=8 placeholder="At least 8 characters"><button class="primary">Create link</button></form>')
 $('dialog form').onsubmit=async e=>{e.preventDefault();const token=await api('share',{id,hours:+$('select').value,pass:$('dialog input').value});link(token);dashboard()}}
async function dashboard(){
 const {email,files}=await api('list')
 $('#account').textContent=email;$('#logout').hidden=!email
 if(!email)return auth()
 main.innerHTML=`<div class="hero"><small>PERSONAL VAULT &nbsp; / &nbsp; AES-256-GCM</small><h1>My files</h1><p>${files.length} stored · ${files.filter(f=>f.expires>Date.now()).length} active links</p><button>＋ Upload file</button><input hidden type=file accept=".pdf,.txt,.png,.jpg,.jpeg"><p>PDF, TXT, PNG or JPEG · Up to 10 MB each</p></div><h2>All files</h2>`
 const picker=$('main input')
 $('.hero button').onclick=()=>picker.click()
 picker.onchange=async()=>{const file=picker.files[0];picker.value='';if(!file)return;if(file.size>10485760)return note('Maximum size is 10 MB.');await api('upload',{},file);dashboard();note('File encrypted and saved.')}
 if(!files.length)main.insertAdjacentHTML('beforeend','<article>Your vault is empty. Upload your first file to get started.</article>')
 for(const f of files){
 const row=document.createElement('article'),active=f.expires>Date.now()
 row.innerHTML='<div><b></b><small></small></div>'
 row.querySelector('b').textContent=f.name
 row.querySelector('small').textContent=Math.ceil(f.size/1024)+' KB · '+(active?(f.locked?'Password required · ':'')+'Expires '+new Date(f.expires).toLocaleString():f.token?'Expired':'Private')
 const id=f.id
 btn(row,'Download',()=>api('download',{id}))
 btn(row,'Share',()=>share(id))
 if(active){btn(row,'View link',()=>link(f.token));btn(row,'Revoke',async()=>{await api('revoke',{id});dashboard()})}
 btn(row,'Delete',async()=>{if(confirm('Permanently delete '+f.name+' and its link?')){await api('delete',{id});dashboard()}})
 main.append(row)}}
$('#logout').onclick=async()=>{await api('logout');location.reload()}
function start(){
 const token=location.hash.slice(1)
 if(!token)return dashboard()
 $('#account').textContent='';$('#logout').hidden=true
 main.innerHTML='<section><span class="tag">VAULTSHARE TRANSFER</span><h1>Shared file</h1><p>Only download files from people you trust.</p><form>Link password (if required)<input type=password><button class="primary">Download file</button></form><p><a href="/">My vault</a></p></section>'
 $('form').onsubmit=async e=>{e.preventDefault();await api('open',{token,pass:$('input').value})}}
window.onhashchange=()=>location.reload()
start()
