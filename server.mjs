import http from 'node:http'
import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,createCipheriv,createDecipheriv,scryptSync,timingSafeEqual} from 'node:crypto'
import {fileURLToPath} from "node:url"
process.chdir(fileURLToPath(new URL(".",import.meta.url)))
fs.mkdirSync('data',{recursive:true,mode:0o700})
if(!fs.existsSync('data/key'))fs.writeFileSync('data/key',randomBytes(32),{mode:0o600,flag:'wx'})
const key=fs.readFileSync('data/key'),db=new DatabaseSync('data/vault.db'),sql=q=>db.prepare(q)
db.exec(`CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY,hash TEXT);
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,owner TEXT,name TEXT,size INTEGER,body BLOB,token TEXT UNIQUE,expires INTEGER,pass TEXT);`)
const sessions=new Map(),rand=()=>randomBytes(24).toString('hex')
function hash(p,s=rand()){return s+scryptSync(p,s,32).toString('hex')}
function check(p,h){return timingSafeEqual(Buffer.from(hash(p,h.slice(0,48))),Buffer.from(h))}
function encrypt(b){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv)
 return Buffer.concat([iv,c.update(b),c.final(),c.getAuthTag()])
}
function decrypt(b){
 const d=createDecipheriv('aes-256-gcm',key,b.slice(0,12))
 d.setAuthTag(b.slice(-16))
 return Buffer.concat([d.update(b.slice(12,-16)),d.final()])
}
const port=Number(process.env.PORT||3000),hosts=['localhost:'+port,'127.0.0.1:'+port]
let count=0
setInterval(()=>{count=0;for(const [k,v] of sessions)if(v.until<Date.now())sessions.delete(k)},60000).unref()
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
 const fail=(message,status=400)=>{res.statusCode=status;res.end(message)}
 const send=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))}
 try{
 const path=req.url,host=req.headers.host
 if(!hosts.includes(host))return fail('Local access only',403)
 if(req.method==='GET'&&['/','/app.js'].includes(path)){
 res.setHeader('Content-Type',path==='/'?'text/html; charset=utf-8':'text/javascript')
 return res.end(fs.readFileSync(path==='/'?'index.html':'app.js'))}
 if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-vault']!=='1')return fail('Forbidden',403)
 let chunks=[],size=0
 for await(const b of req){size+=b.length;if(size>(path==='/upload'?10485760:8192))return fail('Request too large');chunks.push(b)}
 const raw=Buffer.concat(chunks),a=path==='/upload'?{}:JSON.parse(raw.toString())
 const sid=req.headers.cookie?.match(/(?:^|; )vault=(\w+)/)?.[1],s=sessions.get(sid),email=s?.until>Date.now()?s.email:null
 const pass=String(a.pass||'')
 if(['/login','/register','/open'].includes(path)&&++count>40)return fail('Wait one minute and retry.',429)
 if(path==='/login'||path==='/register'){
 const e=String(a.email).trim().toLowerCase()
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)||e.length>200||pass.length<8)return fail('Enter a valid email and at least 8 password characters.')
 const u=sql('SELECT hash FROM users WHERE email=?').get(e)
 if(path==='/register'){
 if(u)return fail('Account exists. Sign in instead.')
 sql('INSERT INTO users VALUES(?,?)').run(e,hash(pass))
 }else if(!u||!check(pass,u.hash))return fail('Incorrect email or password.')
 const id=rand();sessions.delete(sid);sessions.set(id,{email:e,until:Date.now()+28800000})
 res.setHeader('Set-Cookie','vault='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800')
 return send(true)}
 if(path==='/logout'){sessions.delete(sid);return send(true)}
 if(path==='/list')return send({email,files:email?sql('SELECT id,name,size,token,expires,pass IS NOT NULL locked FROM files WHERE owner=? ORDER BY rowid DESC').all(email):[]})
 function download(f){
 const data=decrypt(f.body)
 res.setHeader('Content-Type','application/octet-stream')
 res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(f.name))
 res.end(data)}
 if(path==='/open'){
 const f=sql('SELECT * FROM files WHERE token=? AND expires>?').get(a.token,Date.now())
 if(!f)return fail('Link expired or revoked.')
 if(f.pass&&!check(pass,f.pass))return fail('Enter the correct link password.')
 return download(f)}
 if(!email)return fail('Please sign in again.',401)
 if(path==='/upload'){
 const name=decodeURIComponent(req.headers['x-name']||''),ext=name.split('.').pop().toLowerCase()
 const sig={pdf:'255044462d',png:'89504e470d0a1a0a',jpg:'ffd8ff',jpeg:'ffd8ff'}[ext]
 if(!raw.length||name.length>160||/[\\/\x00-\x1f]/.test(name)||!name.includes('.')||!(ext==='txt'?!raw.includes(0)&&!raw.toString().includes('�'):typeof sig==='string'&&raw.subarray(0,8).toString('hex').startsWith(sig)))return fail('Choose a valid PDF, PNG, JPEG or UTF-8 text file.')
 sql('INSERT INTO files VALUES(?,?,?,?,?,NULL,NULL,NULL)').run(rand(),email,name,size,encrypt(raw))
 return send(true)}
 const f=sql('SELECT * FROM files WHERE owner=? AND id=?').get(email,a.id)
 if(!f)return fail('File unavailable.',404)
 if(path==='/download')return download(f)
 if(path==='/share'){
 if(![1,24,168].includes(a.hours)||pass&&pass.length<8)return fail('Use at least 8 characters for the link password.')
 const token=rand()
 sql('UPDATE files SET token=?,expires=?,pass=? WHERE id=?').run(token,Date.now()+a.hours*3600000,pass?hash(pass):null,f.id)
 return send(token)}
 if(path==='/delete')sql('DELETE FROM files WHERE id=?').run(f.id)
 else if(path==='/revoke')sql('UPDATE files SET token=NULL,expires=NULL,pass=NULL WHERE id=?').run(f.id)
 else return fail('Unknown action')
 send(true)
 }catch{fail('Could not process request.')}
}).listen(port,'127.0.0.1',()=>console.log('Open http://127.0.0.1:'+port))
