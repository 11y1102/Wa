import { env } from 'cloudflare:workers';
import { todayHK, validDate } from './time';
type Bindings = { DB: D1Database; SHARE_TOKEN: string; INITIAL_PASSWORD_HASH: string; SESSION_SECRET: string };
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2,'0')).join('');
async function digest(s: string) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function equal(a: string, b: string) { const [x,y] = await Promise.all([digest(a),digest(b)]); let n=0; for(let i=0;i<x.length;i++) n |= x.charCodeAt(i)^y.charCodeAt(i); return n===0; }
async function passwordHash(password: string, salt: string) { const key = await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']); return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000}, key,256)); }
async function sign(s: string, secret: string) { const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']); return hex(await crypto.subtle.sign('HMAC',key,enc.encode(s))); }
const json = (data: unknown, status = 200, headers: Record<string,string> = {}) => Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer',...headers}});
const cookie = (value: string, request: Request, age = 28800) => `wa_admin=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(request.url).protocol==='https:'?'; Secure':''}`;
export async function api(request: Request) {
 try {
  const e=env as unknown as Bindings;
  if(!e.DB || !e.SHARE_TOKEN || !e.INITIAL_PASSWORD_HASH || !e.SESSION_SECRET) return json({error:'網站設定未完成，請稍後再試。'},503);
  const token=request.headers.get('X-Share-Token') || '';
  if(!token || !await equal(token,e.SHARE_TOKEN)) return json({error:'請使用有效嘅專用共用連結。'},403);
  const url=new URL(request.url), action=url.pathname.replace('/api/','');
  if(request.method==='POST' && request.headers.get('Origin')!==url.origin) return json({error:'請由網站頁面提交。'},403);
  await e.DB.prepare('INSERT OR IGNORE INTO settings (id,password) VALUES (1,?)').bind(e.INITIAL_PASSWORD_HASH).run();
  const setting=await e.DB.prepare('SELECT password FROM settings WHERE id=1').first<{password:string}>();
  const stored=setting!.password, version=await digest(stored);
  const session=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('wa_admin='))?.slice(9)||'';
  const [exp,nonce,sig]=session.split('.');
  const admin=Number(exp)>Date.now() && !!nonce && !!sig && await equal(sig,await sign(`${exp}.${nonce}.${version}`,e.SESSION_SECRET));
  if(request.method==='GET' && action==='state') {
   const date=url.searchParams.get('date')||'', before=Number(url.searchParams.get('before')||Number.MAX_SAFE_INTEGER);
   if((date && !validDate(date)) || !Number.isSafeInteger(before) || before<1) return json({error:'日期或頁碼無效。'},400);
   const result=await e.DB.batch([
    e.DB.prepare("SELECT COALESCE((SELECT balance FROM ledger ORDER BY seq DESC LIMIT 1),0) AS balance, COALESCE((SELECT -SUM(delta) FROM ledger WHERE kind IN ('use','reversal')),0) AS used, COALESCE((SELECT SUM(delta) FROM ledger WHERE kind='credit'),0) AS credited"),
    e.DB.prepare("SELECT l.*, EXISTS(SELECT 1 FROM ledger r WHERE r.reversal_of=l.seq) AS reversed FROM ledger l WHERE l.seq < ? AND (? = '' OR l.date=?) ORDER BY l.seq DESC LIMIT 31").bind(before,date,date)
   ]);
   return json({...(result[0].results[0] as Record<string,unknown>),admin,records:result[1].results.slice(0,30),hasMore:result[1].results.length>30,today:todayHK()});
  }
  if(request.method!=='POST') return json({error:'找不到此操作。'},404);
  if(Number(request.headers.get('content-length')||0)>4096) return json({error:'資料太長。'},413);
  const raw=await request.text(); if(raw.length>4096) return json({error:'資料太長。'},413);
  let b: Record<string,unknown>; try { b=JSON.parse(raw); if(!b || Array.isArray(b) || typeof b!=='object') throw 0; } catch {return json({error:'提交資料無效。'},400);}
  if(action==='login') {
   const key=await digest(request.headers.get('CF-Connecting-IP')||'local'), now=Date.now();
   const attempt=await e.DB.prepare('INSERT INTO attempts (key,count,until) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN until < ? THEN 1 ELSE count+1 END, until=CASE WHEN until < ? THEN ? ELSE until END RETURNING count').bind(key,now+60000,now,now,now+60000).first<{count:number}>();
   if(attempt!.count>5) return json({error:'嘗試太多次，請一分鐘後再試。'},429);
   const [salt,hash]=stored.split(':');
   if(typeof b.password!=='string' || b.password.length>128 || !await equal(await passwordHash(b.password,salt),hash)) return json({error:'密碼唔正確，請再試。'},401);
   const payload=`${Date.now()+28800000}.${crypto.randomUUID()}`;
   return json({ok:true},200,{'Set-Cookie':cookie(`${payload}.${await sign(`${payload}.${version}`,e.SESSION_SECRET)}`,request)});
  }
  if(action==='logout') return json({ok:true},200,{'Set-Cookie':cookie('',request,0)});
  if(['credit','reverse','password'].includes(action) && !admin) return json({error:'請先登入管理者。'},401);
  if(action==='password') {
   if(typeof b.password!=='string' || b.password.length<8 || b.password.length>128) return json({error:'新密碼需要 8 至 128 個字元。'},400);
   const salt=crypto.randomUUID();
   const updated=await e.DB.prepare('UPDATE settings SET password=? WHERE id=1 AND password=?').bind(`${salt}:${await passwordHash(b.password,salt)}`,stored).run();
   if(!updated.meta.changes) return json({error:'密碼已變更，請重新登入。'},409);
   return json({ok:true},200,{'Set-Cookie':cookie('',request,0)});
  }
  if(!['use','credit','reverse'].includes(action)) return json({error:'找不到此操作。'},404);
  if(typeof b.requestId!=='string' || !/^[0-9a-f-]{36}$/i.test(b.requestId)) return json({error:'提交識別無效，請重新整理。'},400);
  const prior=await e.DB.prepare('SELECT request_id FROM ledger WHERE request_id=?').bind(b.requestId).first();
  if(prior) return json({ok:true,replayed:true});
  const note=typeof b.note==='string'?b.note.trim():''; if(note.length>200) return json({error:'備註最多 200 字。'},400);
  const now=new Date().toISOString(); let result;
  if(action==='reverse') {
   if(!Number.isSafeInteger(b.seq) || Number(b.seq)<1) return json({error:'紀錄無效。'},400);
   result=await e.DB.prepare("INSERT INTO ledger (request_id,kind,date,delta,balance,note,created_at,reversal_of) SELECT ?,'reversal',date,-delta,(SELECT balance FROM ledger ORDER BY seq DESC LIMIT 1)-delta,?,?,seq FROM ledger WHERE seq=? AND kind='use' AND NOT EXISTS(SELECT 1 FROM ledger WHERE reversal_of=?)").bind(b.requestId,note||'管理者撤銷使用紀錄',now,b.seq,b.seq).run();
  } else {
   if(!Number.isSafeInteger(b.minutes) || Number(b.minutes)<1 || Number(b.minutes)>525600) return json({error:'請輸入 1 至 525600 分鐘。'},400);
   const date=action==='credit'?todayHK():b.date; if(!validDate(date)) return json({error:'請選擇今日或過去嘅有效日期。'},400);
   const delta=Number(b.minutes)*(action==='use'?-1:1);
   result=await e.DB.prepare("INSERT INTO ledger (request_id,kind,date,delta,balance,note,created_at) SELECT ?,?,?,?,current+?,?,? FROM (SELECT COALESCE((SELECT balance FROM ledger ORDER BY seq DESC LIMIT 1),0) AS current) WHERE current+? >= 0 AND current+? <= 1000000000").bind(b.requestId,action==='use'?'use':'credit',date,delta,delta,note,now,delta,delta).run();
  }
  if(!result.meta.changes) return json({error:action==='reverse'?'紀錄已撤銷或不存在。':'時間不足或額度超出上限，請更新後再試。'},409);
  return json({ok:true});
 } catch(error) {
  if(String(error).includes('UNIQUE constraint failed')) return json({error:'此操作已完成，請重新整理查看紀錄。'},409);
  console.error('API failure',error instanceof Error?error.message:'unknown');
  return json({error:'暫時未能完成，請稍後重試。'},500);
 }
}
