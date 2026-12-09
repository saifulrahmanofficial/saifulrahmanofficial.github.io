/* ============================================================
   Mail & IP Store — multi-page store front-end
   Data layer: Supabase REST (public anon key, by design).
   The catalogue (categories / products / payment methods),
   users, orders, deposits and transactions all live in
   Supabase. The store starts EMPTY — whatever is in the
   database is what renders; there is no local fallback
   catalogue. Only the session (email), the currency choice
   and the demo-tool extras (OTP/Gmail Codes/iCloud pages)
   are kept in localStorage.
   ============================================================ */
const SB_URL = 'https://xvwbybmfawfohojnsvph.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh2d2J5Ym1mYXdmb2hvam5zdnBoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3ODk0NDYsImV4cCI6MjExMjM2NTQ0Nn0.Bw25pOGx6LVyD8RHYBnQ83EJSdY5s0o7smpkCYoUCxE';
const ADMIN_EMAIL = 'saifulrahmanofficial2008@gmail.com';
const SESSION_KEY = 'mailipstore_session';
const DEMO_KEY = 'mailipstore_demo_v3';

let SITE_NAME = 'Mail & IP Store';
let SUPPORT_TG = 'https://t.me/mailipstoreofficialssaport_bot';

/* ---------------- Supabase REST helpers ----------------
   Requests carry the signed-in user's token when there is a
   real Auth session, otherwise the public anon key. On the
   admin page, once the password gate unlocks, requests are
   routed through the admin-api Edge Function, which checks
   the admin token and acts with full database rights. */
const SB_H = { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };
let AUTH = null; /* { email, access_token, refresh_token, expires_at } */
try{ const s = JSON.parse(localStorage.getItem(SESSION_KEY)); if(s && s.email && s.access_token) AUTH = s; }catch(e){}
let ADM_TOKEN = null; /* admin-api token — memory only, set by the admin gate */
function saveAuth(){
  try{
    if(AUTH) localStorage.setItem(SESSION_KEY, JSON.stringify(AUTH));
    else localStorage.removeItem(SESSION_KEY);
  }catch(e){}
}
async function authReq(path, body, token, method){
  try{
    const r = await fetch(SB_URL + '/auth/v1/' + path, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + (token || SB_KEY), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    const t = await r.text();
    return { ok: r.ok, status: r.status, data: t ? JSON.parse(t) : null };
  }catch(e){ return { ok:false, status:0, data:null }; }
}
let _refreshing = null;
async function ensureToken(){
  if(!AUTH) return null;
  if(AUTH.expires_at && Date.now() < AUTH.expires_at - 30000) return AUTH.access_token;
  if(!AUTH.refresh_token) return AUTH.access_token;
  if(!_refreshing){
    _refreshing = authReq('token?grant_type=refresh_token', { refresh_token: AUTH.refresh_token }).then(res=>{
      _refreshing = null;
      if(res.ok && res.data && res.data.access_token){
        AUTH = { email: AUTH.email, access_token: res.data.access_token, refresh_token: res.data.refresh_token || AUTH.refresh_token, expires_at: Date.now() + (res.data.expires_in || 3600) * 1000 };
        saveAuth();
        return AUTH.access_token;
      }
      AUTH = null; saveAuth(); S.user = null;
      return null;
    });
  }
  return _refreshing;
}
async function sbReq(path, opts){
  opts = opts || {};
  const method = opts.method || 'GET';
  if(ADM_TOKEN){
    try{
      const r = await fetch(SB_URL + '/functions/v1/admin-api', {
        method: 'POST',
        headers: SB_H,
        body: JSON.stringify({ action:'rest', token: ADM_TOKEN, path: path, method: method, body: opts.body, prefer: (opts.headers && opts.headers.Prefer) || '' })
      });
      if(!r.ok) return null;
      const t = await r.text();
      return t ? JSON.parse(t) : null;
    }catch(e){ return null; }
  }
  const tok = await ensureToken();
  try{
    const r = await fetch(SB_URL + '/rest/v1/' + path, {
      method: method,
      headers: Object.assign({}, { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + (tok || SB_KEY), 'Content-Type': 'application/json' }, opts.headers || {}),
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    });
    if(!r.ok) return null;
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }catch(e){ return null; }
}
const sbList = (table, q) => sbReq(table + '?' + (q || 'select=*')).then(r => Array.isArray(r) ? r : []);
async function sbOne(table, q){ const r = await sbList(table, q); return r[0] || null; }
const sbInsert = (table, body) => sbReq(table, { method:'POST', body:body, headers:{ 'Prefer':'return=representation' } });
const sbPatch = (table, q, body) => sbReq(table + '?' + q, { method:'PATCH', body:body, headers:{ 'Prefer':'return=representation' } });
const sbDelete = (table, q) => sbReq(table + '?' + q, { method:'DELETE' });
const enc = encodeURIComponent;

/* ---------------- settings (Supabase row id=1) ---------------- */
let SETTINGS = { id:1, site_name:'Mail & IP Store', support_telegram:'', banner_small:'MAIL & IP STORE PROVIDES OTPS FOR ALL TYPES OF GMAIL SERVICE', banner_title:'Mail & IP Store-এ সব ধরনের Gmail সার্ভিসের OTP পাওয়া যাচ্ছে।' };
function tgUrl(v){
  v = String(v || '').trim();
  if(!v) return SUPPORT_TG;
  if(/^https?:\/\//.test(v)) return v;
  return 'https://t.me/' + v.replace(/^@/, '').replace(/\/+$/, '');
}
function applySettings(){
  SITE_NAME = SETTINGS.site_name || 'Mail & IP Store';
  SUPPORT_TG = tgUrl(SETTINGS.support_telegram);
  document.querySelectorAll('.site-name').forEach(e => e.textContent = SITE_NAME);
  if(document.title) document.title = document.title.replace(/Mail & IP Store/g, SITE_NAME);
}
async function loadSettings(){
  const row = await sbOne('settings', 'id=eq.1&select=*');
  if(row) SETTINGS = row;
  applySettings();
}

/* ---------------- currency display (AUDIT2: Currency) ----------------
   Display-only conversion; charging always stays in BDT. */
const CURRENCIES = [
  {code:'BDT', sym:'৳', per100:100, name:'Bangladeshi Taka'},
  {code:'USD', sym:'$', per100:0.79, name:'US Dollar'},
  {code:'EUR', sym:'€', per100:0.74, name:'Euro'},
  {code:'GBP', sym:'£', per100:0.62, name:'British Pound'},
  {code:'INR', sym:'₹', per100:74.20, name:'Indian Rupee'},
  {code:'PKR', sym:'PKR ', per100:222, name:'Pakistani Rupee'},
  {code:'AED', sym:'AED ', per100:2.94, name:'UAE Dirham'},
  {code:'SAR', sym:'SAR ', per100:3.01, name:'Saudi Riyal'},
  {code:'MYR', sym:'MYR ', per100:3.32, name:'Malaysian Ringgit'},
  {code:'SGD', sym:'SGD ', per100:1.04, name:'Singapore Dollar'},
  {code:'IDR', sym:'IDR ', per100:14720, name:'Indonesian Rupiah'},
  {code:'PHP', sym:'₱', per100:51.45, name:'Philippine Peso'},
  {code:'NGN', sym:'NGN ', per100:1084.81, name:'Nigerian Naira'},
];
let CUR = 'BDT';
try{ CUR = localStorage.getItem('mailipstore_currency') || 'BDT'; }catch(e){}
if(!CURRENCIES.find(c=>c.code===CUR)) CUR = 'BDT';
function curObj(){ return CURRENCIES.find(c=>c.code===CUR) || CURRENCIES[0]; }
function curRate(){ const c=curObj(); if(c.code==='BDT') return 1; if(c.code==='USD') return 127; return 100/c.per100; }
function fmtConv(v){ if(v>=1) return v.toFixed(2); let s=v.toFixed(4).replace(/0+$/,'').replace(/\.$/,''); const d=(s.split('.')[1]||''); if(d.length===0) s+='.00'; else if(d.length===1) s+='0'; return s; }
function fmtPrice(n){ if(CUR==='BDT') return fmt(n); return curObj().sym + fmtConv(Number(n)/curRate()); }
function fmtWallet(){ if(CUR==='BDT') return fmt(S.balance); return curObj().sym + (S.balance/curRate()).toFixed(2); }
function fmtPer100(c){ return c.sym + Number(c.per100).toLocaleString('en-US',{minimumFractionDigits:(c.per100<10||!Number.isInteger(c.per100))?2:0, maximumFractionDigits:2}); }
function setCurrency(code){ CUR=code; try{ localStorage.setItem('mailipstore_currency', code); }catch(e){} location.reload(); }

/* ---------------- catalogue (Supabase) ----------------
   CATS / PRODS / METHS are live views of the database tables.
   They start empty and are filled by loadCatalogue() /
   loadMethods(). Nothing renders from local data. */
let CATS = [];
let PRODS = [];
let METHS = [];
const catName = s => (CATS.find(c=>c.slug===s)||{}).name || s;
const bySlug = s => PRODS.find(p=>p.slug===s);
const byId = id => PRODS.find(p=>String(p.id)===String(id));
const methodByKey = k => METHS.find(m=>m.key===k) || METHS[0];

function slugify(name){ return String(name||'product').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'product'; }
function iconFor(cat){
  const c = String(cat||'');
  if(c.indexOf('gmail-otp')===0) return '🔢';
  if(c.indexOf('icloud')===0) return '☁️';
  if(c.indexOf('facebook')===0) return '📘';
  if(c.indexOf('owl-proxy')===0 || c.indexOf('proxy')>=0) return '🌐';
  if(c.indexOf('vpn')===0) return '🛡️';
  if(c.indexOf('outlook-domain')===0) return '🌍';
  if(c.indexOf('gmail')===0 && c.indexOf('edu')<0) return '📧';
  if(c.indexOf('edu')>=0 || c.indexOf('gmail-edu')===0 || c.indexOf('10-minute-edu')===0) return '🎓';
  return '✉️';
}
function mapProduct(r){
  return {
    id: r.id,
    slug: slugify(r.name) + '-' + String(r.id).slice(0,8),
    cat: r.category_slug,
    name: r.name,
    price: Number(r.price) || 0,
    stock: Number(r.stock_count) || 0,
    domain: r.domain || '',
    delivery: r.delivery || '',
    preorder: !!r.preorder,
    icon: iconFor(r.category_slug),
    bullets: Array.isArray(r.bullets) ? r.bullets : null,
    features: Array.isArray(r.features) ? r.features : null,
    perAccount: true,
    stockLines: Array.isArray(r.stock_lines) ? r.stock_lines : []
  };
}
function mapMethod(r){
  const name = r.name || '';
  const low = (name + ' ' + (r.gateway || '')).toLowerCase();
  const gwAction = low.indexOf('bkash') >= 0 && low.indexOf('merchant') >= 0 ? 'Make Payment'
    : low.indexOf('binance') >= 0 ? 'Pay'
    : low.indexOf('usdt') >= 0 || low.indexOf('tron') >= 0 ? 'Transfer' : 'Send Money';
  const ussd = low.indexOf('bkash') >= 0 ? '*247#' : low.indexOf('nagad') >= 0 ? '*167#' : low.indexOf('rocket') >= 0 ? '*322#' : 'app';
  const min = Number(r.min_amount) || 0;
  return {
    id: r.id, key: r.key, name: name, number: r.number || '', gwNumber: r.number || '',
    min: min, logo: r.logo_url || '', gateway: r.gateway || '', sort: r.sort,
    gwTitle: r.gateway || name,
    err: name + ' takes at least ৳' + min + '.',
    gwAction: gwAction, ussd: ussd
  };
}
async function loadCatalogue(){
  const [cats, prods] = await Promise.all([
    sbList('categories', 'select=*&order=sort.asc'),
    sbList('products', 'select=*&order=created_at.asc')
  ]);
  CATS = cats.map(c => ({ id:c.id, name:c.name, slug:c.slug, sort:c.sort }));
  PRODS = prods.map(mapProduct);
}
async function loadMethods(){
  const rows = await sbList('payment_methods', 'select=*&order=sort.asc');
  METHS = rows.map(mapMethod);
}

/* ---------------- OTP demo data (demo tools — local, unchanged) ---------------- */
const OTP_SERVICES = ['Facebook','Google','WhatsApp','Telegram','TikTok','Instagram','YouTube','PayPal','LinkedIn','Yahoo','Binance','ChatGPT','X (Twitter)','Snapchat','Steam','Viber','Discord','Messenger','OpenAI','Signal','Coinbase','Line','Crypto.com','Bigo Live','Microsoft'];
const OTP_CATS = ['★ Popular','All','Online Service','Popular','Social','AI & Tech','Shopping','Gaming','Finance','Dating'];
const OTP_SMS_POPULAR = ['Amazon','Discord','Facebook','Google/Gmail/Youtube','Instagram','Netflix','Steam','Telegram','Tinder','Twitter','Uber','Viber','WeChat','WhatsApp'];
const OTP_SMS_ALL = [['Any Other',2],['163COM',10],['1688',13],['1and1',2],['1xbet',2],['32Red',2],['3Fun',39],['4FunLite',2],['51exch',14],['51game',20],['99acres',9],['99app',2],['A23',7],['Aadhar',14],['Abbott',2],['Ace2Three',13],['Acima',26],['Acko',13],['AdaKami',2],['Adani',7],['Adidas',2],['Aditya birla',12],['Adobe',2],['AfreecaTV',2],['AGIBANK',2],['AgriDevelop',13]];
const OTP_EMAIL_POPULAR = [['Amazon',3],['Apple',5],['Discord',2],['Facebook',4],['Instagram',5],['Microsoft',4],['Snapchat',3],['Steam',4],['Telegram',2],['Tiktok',2],['Twitter',2]];
const OTP_COUNTRIES = [['Bangladesh','🇧🇩',2],['Vietnam','🇻🇳',2],['Afghanistan','🇦🇫',2],['Albania','🇦🇱',2],['Egypt','🇪🇬',2],['Indonesia','🇮🇩',2.5],['Philippines','🇵🇭',3],['Kazakhstan','🇰🇿',3],['India','🇮🇳',3.5],['Pakistan','🇵🇰',4],['United States','🇺🇸',8],['United Kingdom','🇬🇧',12],['Germany','🇩🇪',15],['Canada','🇨🇦',18],['Australia','🇦🇺',20]];

/* ---------------- session + user state ---------------- */
function fmt(n){ return '৳' + Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2, maximumFractionDigits:2}); }
function todayStr(d){ return (d||new Date()).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}); }
function monthYear(iso){ if(!iso) return '—'; const d=new Date(iso); return d.toLocaleDateString('en-GB',{month:'short',year:'numeric'}); }
function fakeEmail(dom){ const n = Math.random().toString(36).slice(2,10); return 'demo.'+n+'@'+(dom||'hotmail.com'); }
function fakePass(){ return 'Demo@'+Math.random().toString(36).slice(2,8)+'1'; }
function fakeToken(){ return 'M.C5'+Math.floor(Math.random()*90+10)+'_DEMO_'+Math.random().toString(36).slice(2,14).toUpperCase(); }

function deliveredItem(product){
  const c = product.cat;
  if(c==='icloud-facebook-20-min-otp-warranty') return fakeEmail('icloud.com');
  if(c==='owl-proxy') return 'proxy.owl-demo.net:8080:demo_user-country-'+['BD','US','IN','SG'][Math.floor(Math.random()*4)]+':'+fakePass();
  if(c==='gmail-edu-short-live'||c==='10-minute-edu') return fakeEmail('edu.example.edu')+'|'+fakePass();
  if(c==='hotmail-outlook'||c==='outlook-domain'||c==='outlook-edu')
    return fakeEmail(product.domain && product.domain.includes('.') ? product.domain : 'hotmail.com')+'|'+fakePass()+'|'+fakeToken()+'|'+fakeEmail('gmail.com');
  if(c==='gmail-otp') return fakeEmail('gmail.com')+'|CODE-'+Math.floor(100000+Math.random()*899999);
  return fakeEmail(product.domain && product.domain.includes('.') ? product.domain : 'gmail.com')+'|'+fakePass();
}

/* Demo-tool extras only (Gmail Codes addresses, iCloud
   demo inbox, referrals, API key). NOT catalogue / money data. */
function seedDemo(){
  const now = Date.now(), day = 86400000;
  return {
    coins: 0,
    codeHistory:[
      {id:551, email:'demo.student@edu.example.edu', code:'483920', status:'Already Read', time:new Date(now-5*3600000).toISOString()},
      {id:550, email:'demo.student@edu.example.edu', code:'771204', status:'Already Read', time:new Date(now-26*3600000).toISOString()},
    ],
    gcAddresses:[
      {email:'demo.student@edu.example.edu', product:'Gmail OTP - Facebook', code:'483920', purchased:new Date(now-5*3600000).toISOString()},
      {email:'demo.user@gmail.com', product:'Gmail OTP - Telegram', code:'771204', purchased:new Date(now-26*3600000).toISOString()},
      {email:'demo.mail@edu.example.edu', product:'Gmail OTP - TikTok', code:'905317', purchased:new Date(now-2*day).toISOString()},
    ],
    icloud:[{id:38835, address:fakeEmail('icloud.com'), code:'71411', status:'Closed', bought:new Date(now-2*day).toISOString(), emails:1}],
    referrals:[], refCode:'DEMO143',
    apiKey:'mk_live_DEMO••••••••••••4f2a',
  };
}
function loadDemo(){
  try{ const d = JSON.parse(localStorage.getItem(DEMO_KEY)); if(d && 'refCode' in d) return d; }catch(e){}
  const d = seedDemo(); try{ localStorage.setItem(DEMO_KEY, JSON.stringify(d)); }catch(e){}
  return d;
}
function readSession(){
  return AUTH ? { email: AUTH.email } : null;
}
let S = Object.assign({
  user: readSession(),
  balance: 0,
  memberSince: '—',
  orders: [], deposits: [], transactions: [],
}, loadDemo());
function save(){ try{ const d = {}; ['coins','codeHistory','gcAddresses','icloud','referrals','refCode','apiKey'].forEach(k => d[k] = S[k]); localStorage.setItem(DEMO_KEY, JSON.stringify(d)); }catch(e){} }
function setSession(email){
  /* Kept for the logout callers: setSession(null) signs out for real. */
  if(email) return;
  const tok = AUTH && AUTH.access_token;
  AUTH = null; saveAuth(); S.user = null;
  if(tok) authReq('logout', {}, tok, 'POST');
}
function isAdmin(){ return !!(S.user && S.user.email === ADMIN_EMAIL); }
function requireAuth(){ if(!S.user){ location.href='login.html'; return false; } return true; }
function toast(msg){ let t=document.querySelector('.toast'); if(!t){ t=document.createElement('div'); t.className='toast'; document.body.appendChild(t);} t.textContent=msg; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),2200); }
function copyText(txt,msg){ if(navigator.clipboard) navigator.clipboard.writeText(txt).catch(()=>{}); toast(msg||'Copied'); }
function download(name, content, type){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([content],{type:type||'text/plain'})); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); }

/* ---------------- loading state ---------------- */
function showLoading(){
  if(document.getElementById('sb-loading')) return;
  const d = document.createElement('div');
  d.id = 'sb-loading'; d.className = 'sb-loading';
  d.innerHTML = '<div class="sb-spin"></div><div>Loading…</div>';
  document.body.appendChild(d);
}
function hideLoading(){ const d = document.getElementById('sb-loading'); if(d) d.remove(); }

/* ---------------- user data (Supabase, per signed-in email) ---------------- */
function resolveCatSlug(categoryName){
  const c = CATS.find(x => x.name === categoryName);
  return c ? c.slug : (categoryName || '');
}
function mapOrder(r){
  return { id:r.id, email:r.email, pid:r.product_id, name:r.product_name, cat:resolveCatSlug(r.category_name), catNameRaw:r.category_name,
    qty:r.qty, unit:Number(r.unit_price)||0, total:Number(r.total)||0, status:r.status, date:r.created_at,
    items:Array.isArray(r.items) ? r.items : [] };
}
function mapDeposit(r){
  return { id:r.id, email:r.email, amount:Number(r.amount)||0, method:r.method, trx:r.trx_id, status:r.status, date:r.created_at };
}
function mapTx(r){
  return { id:r.id, email:r.email, type:r.type, desc:r.description, method:r.method, amount:Number(r.amount)||0, status:r.status, date:r.created_at, bal:null };
}
async function fetchUserRow(email){
  return sbOne('app_users', 'email=eq.' + enc(email) + '&select=*');
}
async function loadUserData(){
  if(!S.user) return;
  const e = enc(S.user.email);
  const [u, o, d, t] = await Promise.all([
    fetchUserRow(S.user.email),
    sbList('orders', 'email=eq.' + e + '&select=*&order=created_at.desc'),
    sbList('deposits', 'email=eq.' + e + '&select=*&order=created_at.desc'),
    sbList('transactions', 'email=eq.' + e + '&select=*&order=created_at.desc')
  ]);
  if(u){ S.balance = Number(u.balance) || 0; S.memberSince = monthYear(u.created_at); }
  S.orders = o.map(mapOrder);
  S.deposits = d.map(mapDeposit);
  S.transactions = t.map(mapTx);
}
async function setUserBalance(email, newBalance){
  await sbPatch('app_users', 'email=eq.' + enc(email), { balance: Math.round(Number(newBalance)*100)/100 });
  if(S.user && S.user.email === email) S.balance = Math.round(Number(newBalance)*100)/100;
}

/* ---------------- shared chrome ---------------- */
function renderAdminChrome(){
  applySettings();
  const hdr = document.getElementById('app-header');
  if(hdr){
    hdr.innerHTML = `
    <div class="adm-topbar"><div class="adm-topbar-inner">
      <span class="adm-brand"><img src="assets/logo.webp" alt=""><span>${SITE_NAME}</span><em>ADMIN</em></span>
      <span class="spacer"></span>
      <a class="adm-store-link" href="index.html">View Store →</a>
    </div></div>`;
  }
}
function renderChrome(active){
  applySettings();
  const hdr = document.getElementById('app-header');
  if(hdr){
    hdr.innerHTML = `
    <div class="topbar"><div class="topbar-inner">
      <a class="logo" href="dashboard.html"><img class="logo-img" src="assets/logo.webp" alt=""><span class="logo-full">${SITE_NAME}</span><span class="logo-short">M&amp;IP Store</span></a>
      <div class="spacer"></div>
      <button class="wallet-pill" onclick="location.href='deposit.html'"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7H4a2 2 0 0 1 0-4h14v4"/><path d="M4 7v10a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1"/><circle cx="16.5" cy="13.5" r="1.1" fill="currentColor" stroke="none"/></svg> ${fmtWallet()}</button>
      <button class="currency-btn" id="cur-btn" title="Show prices in another currency"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.9 5.7 3.9 9s-1.4 6.4-3.9 9c-2.5-2.6-3.9-5.7-3.9-9S9.5 5.6 12 3z"/></svg> ${CUR} ▾</button>
      <div class="acct-wrap">
        <button class="acct-btn" id="acct-btn">${S.user ? S.user.email : ''} ▾</button>
        <div class="acct-menu" id="acct-menu">
          <a href="profile.html">Profile</a>
          <a href="deposit-history.html">Deposit History</a>
          <a href="transactions.html">Transactions</a>
          <a href="#" id="logout-link">Logout</a>
        </div>
      </div>
    </div></div>
    <nav class="iconnav"><div class="iconnav-inner">
      ${[['dashboard.html','<span class="nicon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/></svg></span> Dashboard'],['deposit.html','<span class="nicon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/></svg></span> Deposit'],['orders.html','<span class="nicon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/></svg></span> Orders'],['gmail-codes.html','<span class="nicon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3 7 9 6 9-6"/></svg></span> Gmail Codes'],['transactions.html','<span class="nicon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2.5 21 6.5l-4 4"/><path d="M3 12.5v-1a5 5 0 0 1 5-5h13"/><path d="m7 21.5-4-4 4-4"/><path d="M21 11.5v1a5 5 0 0 1-5 5H3"/></svg></span> Transactions']].map(([h,l])=>`<a href="${h}" class="${active===h?'active':''}">${l}</a>`).join('')}
    </div></nav>
    <nav class="mnav">
      ${[['dashboard.html','Home','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>'],['deposit.html','Deposit','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><ellipse cx="12" cy="5.5" rx="7.5" ry="3"/><path d="M4.5 5.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/><path d="M4.5 11.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/></svg>'],['orders.html','Orders','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M2.5 3.5h2l2.6 12h10.9l2.2-9.5H6"/></svg>'],['gmail-codes.html','Codes','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3 7 9 6 9-6"/></svg>']].map(([h,l,ic])=>`<a href="${h}" class="${active===h?'active':''}">${ic}<span>${l}</span></a>`).join('')}
    </nav>
    <div class="mmenu" id="mmenu">
      <div class="mm-email"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="9.6" r="3.4"/><path d="M5.6 19.4c1.2-3 3.6-4.5 6.4-4.5s5.2 1.5 6.4 4.5"/></svg><span>${S.user ? S.user.email : ''}</span></div>
      <div class="mm-grid">
      ${[['dashboard.html','Dashboard','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>'],['deposit.html','Deposit','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><ellipse cx="12" cy="5.5" rx="7.5" ry="3"/><path d="M4.5 5.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/><path d="M4.5 11.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/></svg>'],['orders.html','Orders','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M2.5 3.5h2l2.6 12h10.9l2.2-9.5H6"/></svg>'],['gmail-codes.html','Gmail Codes','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3 7 9 6 9-6"/></svg>'],['transactions.html','Transactions','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2.5 21 6.5l-4 4"/><path d="M3 12.5v-1a5 5 0 0 1 5-5h13"/><path d="m7 21.5-4-4 4-4"/><path d="M21 11.5v1a5 5 0 0 1-5 5H3"/></svg>'],['accounts.html','My Accounts','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8\" cy="15.5" r="4.5"/><path d="m11.2 12.3 8.3-8.3M17 5l3 3M14.5 7.5l2.5 2.5"/></svg>'],['deposit-history.html','Deposit History','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 1 2.5 6"/><path d="M3.5 12H7M3.5 12l2.3-2.3M12 7.5V12l3 2"/></svg>'],['profile.html','Profile','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="8" r="3.6"/><path d="M3.8 20.2c.9-3.1 3.3-4.7 6.2-4.7 1.2 0 2.3.3 3.2.8"/><circle cx="17.8" cy="17.8" r="3.2"/><path d="M17.8 15.9v1.9l1.4 1"/></svg>']].map(([h,l,ic])=>`<a href="${h}" class="${active===h?'active':''}">${ic}<span>${l}</span></a>`).join('')}
      </div>
      <button class="mm-logout" id="mmenu-logout"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></svg>Logout</button>
    </div>`;
    document.getElementById('acct-btn').onclick = e=>{
      e.stopPropagation();
      if(window.matchMedia('(max-width:760px)').matches){
        const mm=document.getElementById('mmenu'); const was=mm.classList.contains('open');
        mm.classList.toggle('open'); e.currentTarget.classList.toggle('open', !was);
      } else {
        document.getElementById('acct-menu').classList.toggle('open');
      }
    };
    document.addEventListener('click', ()=>{ const m=document.getElementById('acct-menu'); if(m) m.classList.remove('open'); const mm=document.getElementById('mmenu'); if(mm){ mm.classList.remove('open'); const b=document.getElementById('acct-btn'); if(b) b.classList.remove('open'); } });
    document.getElementById('logout-link').onclick = e=>{ e.preventDefault(); setSession(null); location.href='index.html'; };
    const _ml=document.getElementById('mmenu-logout'); if(_ml) _ml.onclick = ()=>{ setSession(null); location.href='index.html'; };
    /* currency modal (AUDIT2: Currency) */
    let cm=document.getElementById('cur-modal');
    if(!cm){
      cm=document.createElement('div'); cm.id='cur-modal'; cm.className='cur-modal'; cm.style.display='none';
      cm.innerHTML=`<div class="cur-box"><h3 style="margin-bottom:.2rem">Show prices in</h3><p class="muted small">For reference only. You always pay in BDT (৳).</p><input id="cur-search" type="search" placeholder="Search currency" style="margin-top:.7rem"><div class="cur-cols"><span>CURRENCY</span><span>৳100 IS ABOUT</span></div><div id="cur-list"></div><p class="muted small" style="margin-top:.7rem">USD uses the site rate. Other rates from 9 Dec 2026.</p></div>`;
      document.body.appendChild(cm);
      cm.addEventListener('click',e=>{ if(e.target===cm) cm.style.display='none'; });
    }
    function drawCurList(){
      const q=((document.getElementById('cur-search')||{}).value||'').toLowerCase();
      const listEl=document.getElementById('cur-list'); if(!listEl) return;
      listEl.innerHTML = CURRENCIES.filter(c=>!q||c.code.toLowerCase().includes(q)||c.name.toLowerCase().includes(q)).map(c=>`<div class="cur-row ${c.code===CUR?'sel':''}" data-cur="${c.code}"><span><b>${c.code}</b> - ${c.name}${c.code==='BDT'?' <span class="badge blue">YOU PAY IN THIS</span>':''}</span><span>${fmtPer100(c)}</span></div>`).join('') || '<p class="muted small">No currency matches.</p>';
      listEl.querySelectorAll('[data-cur]').forEach(r=>r.onclick=()=>setCurrency(r.dataset.cur));
    }
    const _cs=document.getElementById('cur-search'); if(_cs && !_cs.dataset.wired){ _cs.dataset.wired='1'; _cs.addEventListener('input',drawCurList); }
    document.getElementById('cur-btn').onclick = e=>{ e.stopPropagation(); cm.style.display='flex'; drawCurList(); };
  }
  const ftr = document.getElementById('app-footer');
  if(ftr){
    ftr.innerHTML = `<footer><div class="container">
      <span>© 2026 ${SITE_NAME}. All rights reserved.</span><div class="spacer" style="flex:1"></div>
      <a href="about.html">About</a><a href="terms.html">Terms</a><a href="privacy.html">Privacy</a><a href="${SUPPORT_TG}" target="_blank" rel="noopener">Support</a>
    </div></footer>
    <a class="tg-float" href="${SUPPORT_TG}" target="_blank" rel="noopener" title="Telegram Support"><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M21.9 4.4 18.8 19c-.23 1.03-.84 1.28-1.7.8l-4.7-3.47-2.27 2.18c-.25.25-.46.46-.95.46l.34-4.87 8.86-8c.39-.34-.08-.53-.6-.19L6.6 13.1 1.88 11.63c-1.03-.32-1.05-1.03.21-1.52l18.43-7.1c.85-.32 1.6.19 1.38 1.39z"/></svg></a>`;
  }
  if(CUR!=='BDT' && !document.querySelector('.cur-strip')){
    const _main=document.querySelector('main .container');
    if(_main){
      const _c=curObj();
      const _strip=document.createElement('div'); _strip.className='cur-strip';
      _strip.innerHTML=`<span>Prices shown in ${_c.code} are approximate (1 ${_c.code} ≈ ৳${curRate().toFixed(2)}). You're charged in BDT.</span><button class="btn light" style="border:1px solid var(--border)" id="cur-bdt">Show in BDT</button>`;
      _main.insertBefore(_strip, _main.firstChild);
      document.getElementById('cur-bdt').onclick=()=>setCurrency('BDT');
    }
  }
}
function guestChrome(){
  const hdr=document.getElementById('app-header');
  if(hdr) hdr.innerHTML=`<div class="topbar"><div class="topbar-inner"><a class="logo" href="index.html"><img class="logo-img" src="assets/logo.webp" alt="">${SITE_NAME}</a><div class="spacer"></div><a class="btn light" href="login.html">Login</a><a class="btn" style="background:#059669" href="login.html?mode=register">Create Account</a></div></div>`;
  const ftr=document.getElementById('app-footer');
  if(ftr) ftr.innerHTML=`<footer><div class="container"><span>© 2026 ${SITE_NAME}. All rights reserved.</span><div style="flex:1"></div><a href="about.html">About</a><a href="terms.html">Terms</a><a href="privacy.html">Privacy</a><a href="${SUPPORT_TG}" target="_blank" rel="noopener">Support</a></div></footer>`;
}

/* ---------------- product grid ---------------- */
function cardTheme(cat){
  const c = String(cat||'');
  if(c==='hotmail-outlook') return 'th-pink';
  if(c==='outlook-edu' || c==='icloud-facebook') return 'th-purple';
  if(c==='proxy') return 'th-green';
  if(c==='vpn') return 'th-orange';
  return 'th-blue';
}
function productCard(p){
  const lines = [].concat(p.bullets||[], p.features||[]);
  const checksHtml = (lines.length ? lines : ['High Quality','Instant Delivery','Secure Access']).map(b=>`<div class="ck-line"><span class="ck"></span><span>${b}</span></div>`).join('');
  return `<div class="pcard ${cardTheme(p.cat)}">
    <div class="phead"><div class="picon">${p.icon}</div><h4>${p.name}</h4></div>
    <div class="price">${fmtPrice(p.price)}</div>
    ${p.perAccount?'<div class="peracct">per account</div>':''}
    <div class="checks">${checksHtml}</div>
    <div class="stock">
      <div class="srow"><span>Stock:</span><span class="sval">${p.stock.toLocaleString()} available</span></div>
      ${p.domain?`<div class="srow dom"><span>Maybe domain:</span><span class="dval">${p.domain}</span></div>`:''}
    </div>
    ${p.preorder?'<span class="badge amber">Pre-order</span>':''}
    <button class="btn-buy ${p.preorder?'pre':''}" onclick="location.href='product.html?slug=${p.slug}'">${p.preorder?'Pre-order':'Buy Now'}</button>
    <a class="vdetails" href="product.html?slug=${p.slug}">View details →</a>
  </div>`;
}
function emptyState(msg){
  return `<div class="card" style="grid-column:1/-1;text-align:center;padding:2rem 1rem"><div style="color:#9db8dd"><svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-5l-2 3h-6l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z"/></svg></div><h3 style="margin:.4rem 0">No products yet</h3><p class="muted">${msg || 'Products will appear here as soon as they are added to the store.'}</p></div>`;
}
function renderGrid(el, list){ el.innerHTML = list.length ? list.map(productCard).join('') : emptyState(); }
function pillIcon(slug){
  if((slug||'').includes('gmail')) return '<span class="pill-ic g">G</span>';
  if((slug||'').includes('edu')) return '<span class="pill-ic"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20.6 13.4 11 3.8A2 2 0 0 0 9.6 3.2H4a1 1 0 0 0-1 1v5.6c0 .5.2 1 .6 1.4l9.6 9.6a2 2 0 0 0 2.8 0l4.6-4.6a2 2 0 0 0 0-2.8zM6.5 8A1.5 1.5 0 1 1 8 6.5 1.5 1.5 0 0 1 6.5 8z"/></svg></span>';
  return '<span class="pill-ic"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z"/></svg></span>';
}
function renderPills(el, activeCat){
  el.innerHTML = `<button class="pill ${!activeCat?'active':''}" data-cat="">${pillIcon('')}All</button>` +
    CATS.map(c=>`<button class="pill ${activeCat===c.slug?'active':''}" data-cat="${c.slug}">${pillIcon(c.slug)}${c.name}</button>`).join('');
  el.querySelectorAll('.pill').forEach(b=>b.onclick=()=>{ location.search = b.dataset.cat ? '?cat='+b.dataset.cat : ''; });
}

/* ---------------- pages ---------------- */
const PAGE = document.body.dataset.page || '';

if(PAGE==='home'){
  (async()=>{
    showLoading();
    await Promise.all([loadSettings(), loadCatalogue()]);
    applySettings();
    const params = new URLSearchParams(location.search);
    let cat = params.get('cat')||'', q = params.get('q')||'';
    const grid = document.getElementById('home-grid');
    const list = PRODS.filter(p=>(!cat||p.cat===cat)&&(!q||p.name.toLowerCase().includes(q.toLowerCase())));
    renderGrid(grid, list.slice(0,24));
    renderPills(document.getElementById('home-pills'), cat);
    const si = document.getElementById('home-search'); if(si){ si.value=q; si.addEventListener('input',()=>{ const u=new URLSearchParams(location.search); const v=si.value.trim(); v?u.set('q',v):u.delete('q'); history.replaceState(null,'','?'+u.toString()); const l=PRODS.filter(p=>(!cat||p.cat===cat)&&(!v||p.name.toLowerCase().includes(v.toLowerCase()))); renderGrid(grid,l.slice(0,24)); }); }
    document.getElementById('live-deposits').innerHTML = [['a•••@gmail.com','bKash Merchant',500,'2 min ago'],['r•••@yahoo.com','Nagad Personal',100,'6 min ago'],['s•••@gmail.com','Binance Pay',1000,'11 min ago']].map(r=>`<div class="feed-item"><span class="favatar">${(r[0]||'?').charAt(0).toUpperCase()}</span><span class="fmain"><span class="fname">${r[0]}</span><span class="fsub">${r[1]} · ${r[3]}</span></span><span class="fright"><b class="famt">${fmtPrice(r[2])}</b><span class="badge green">Approved</span></span></div>`).join('');
    document.getElementById('live-purchases').innerHTML = [['m•••@gmail.com','iCloud Email OTP',3.81],['t•••@hotmail.com','Trusted Hotmail ×50',30],['k•••@gmail.com','Owl Proxy - 1Gb',45]].map(r=>`<div class="feed-item"><span class="favatar">${(r[0]||'?').charAt(0).toUpperCase()}</span><span class="fmain"><span class="fname">${r[0]}</span><span class="fsub">${r[1]}</span></span><span class="fright"><b class="famt">${fmtPrice(r[2])}</b><span class="badge blue">Completed</span></span></div>`).join('');
    const recent = (await sbList('orders', 'select=*&order=created_at.desc&limit=5')).map(mapOrder);
    document.getElementById('home-orders').innerHTML = recent.map(o=>`<tr><td><a class="ord-link" href="order.html?id=${o.id}">#${o.id}</a></td><td>${o.name}</td><td>${o.qty}</td><td>${fmtPrice(o.total)}</td><td><span class="badge green">${o.status}</span></td><td>${todayStr(new Date(o.date))}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No orders yet.</td></tr>';
    hideLoading();
  })();
}

if(PAGE==='login'){
  (async()=>{
    await loadSettings();
    let mode='login';
    const REDIR='?redirect_to=' + encodeURIComponent(location.origin + location.pathname);
    const msgBox=document.getElementById('auth-msg');
    function showMsg(t, kind){
      if(!msgBox) return;
      const s={ error:['#fdf0f0','#f0b8b8','#b42318'], success:['#ecfdf3','#9fe8bf','#027a48'], info:['#eff6ff','#bfdbfe','#1d4ed8'] }[kind||'error'];
      msgBox.style.cssText='display:block;background:'+s[0]+';border:1px solid '+s[1]+';color:'+s[2]+';border-radius:8px;padding:10px 12px;margin:0 0 14px;font-size:14px;line-height:1.45';
      msgBox.textContent=t;
      msgBox.scrollIntoView({ block:'nearest', behavior:'smooth' });
    }
    function hideMsg(){ if(msgBox) msgBox.style.display='none'; }
    const sw=document.getElementById('auth-switch'), title=document.getElementById('auth-title'), sub=document.getElementById('auth-sub'), btn=document.getElementById('auth-btn');
    function setMode(m){ mode=m; title.textContent = m==='login' ? 'Sign In' : 'Create Account'; sub.textContent = m==='login' ? 'Welcome back. Enter your details to continue.' : 'It only takes a moment to get started.'; btn.innerHTML = '<svg width="19" height="19" viewBox="0 0 512 512" fill="currentColor" style="vertical-align:-3px;margin-right:.45rem"><path d="M352 96h64c17.7 0 32 14.3 32 32V384c0 17.7-14.3 32-32 32h-64c-17.7 0-32 14.3-32 32s14.3 32 32 32h64c53 0 96-43 96-96V128c0-53-43-96-96-96h-64c-17.7 0-32 14.3-32 32s14.3 32 32 32zM105.5 201.5c-12.4 12.4-12.4 32.6 0 45l48 48c12.4 12.4 32.6 12.4 45 0s12.4-32.6 0-45L176 256h161c17.7 0 32-14.3 32-32s-14.3-32-32-32H176l22.5-22.5c12.4-12.4 12.4-32.6 0-45s-32.6-12.4-45 0l-48 48z"/></svg>' + (m==='login' ? 'Sign In' : 'Create Account'); sw.innerHTML = m==='login' ? `Don't have an account? <a href="#" id="sw-link">Create one</a>` : `Already registered? <a href="#" id="sw-link">Sign in</a>`; document.getElementById('sw-link').onclick=e=>{e.preventDefault(); setMode(mode==='login'?'register':'login');}; hideMsg(); const rsw=document.getElementById('auth-resend-wrap'); if(rsw) rsw.style.display='none'; const reg = m==='register'; const cw=document.getElementById('auth-confirm-wrap'), rw=document.getElementById('auth-ref-wrap'), fw=document.getElementById('auth-forgot'); if(cw) cw.style.display = reg?'':'none'; if(rw) rw.style.display = reg?'':'none'; if(fw) fw.style.display = reg?'none':''; document.title = (reg?'Create Account':'Sign In')+' · '+SITE_NAME; }
    setMode(new URLSearchParams(location.search).get('mode')==='register' ? 'register' : 'login');
    /* ----- forgot password: email a recovery link ----- */
    const fg=document.getElementById('auth-forgot');
    if(fg){ fg.removeAttribute('onclick'); fg.addEventListener('click', async e=>{
      e.preventDefault();
      const em=document.getElementById('auth-email').value.trim();
      if(!em){ showMsg('Enter your email address above first, then tap Forgot.', 'error'); return; }
      const res=await authReq('recover' + REDIR, { email: em });
      if(res.ok) showMsg('If an account exists for ' + em + ', a password-reset link has been emailed. Open that link to set a new password.', 'success');
      else showMsg('Could not send the reset email. Please try again later.', 'error');
    }); }
    /* ----- recovery landing: arrived here from the reset email link ----- */
    const _h=new URLSearchParams(location.hash.slice(1));
    if(_h.get('type')==='recovery' && _h.get('access_token')){
      const rtok=_h.get('access_token');
      title.textContent='Set New Password'; sub.textContent='Enter a new password for your account.';
      const emWrap=document.getElementById('auth-email').closest('label'); if(emWrap) emWrap.style.display='none';
      document.getElementById('auth-confirm-wrap').style.display='';
      if(fg) fg.style.display='none';
      btn.textContent='Set New Password';
      document.getElementById('auth-form').addEventListener('submit', async e=>{
        e.preventDefault();
        const p1=document.getElementById('auth-pass').value, p2=document.getElementById('auth-pass2').value;
        if(p1.length<6){ showMsg('Password must be at least 6 characters.', 'error'); return; }
        if(p1!==p2){ showMsg('Passwords do not match.', 'error'); return; }
        btn.disabled=true; btn.textContent='Please wait…';
        const res=await authReq('user', { password: p1 }, rtok, 'PUT');
        if(res.ok){ showMsg('Password updated. Please sign in with your new password.', 'success'); setTimeout(()=>{ location.href='login.html'; }, 1500); }
        else { showMsg('This reset link has expired. Please request a new one.', 'error'); btn.disabled=false; btn.textContent='Set New Password'; }
      });
      return;
    }
    /* ----- signup-link landing: arrived here from the confirmation email link ----- */
    if(_h.get('type')==='signup' && _h.get('access_token')){
      const at=_h.get('access_token');
      const me=await authReq('user', null, at);
      if(me.ok && me.data && me.data.email){
        AUTH = { email: me.data.email, access_token: at, refresh_token: _h.get('refresh_token') || '', expires_at: Date.now() + (Number(_h.get('expires_in')) || 3600) * 1000 };
        saveAuth(); S.user = { email: me.data.email };
        await sbReq('app_users', { method:'POST', body:{ email: me.data.email, balance:0 }, headers:{ 'Prefer':'resolution=ignore-duplicates' } });
        location.href='dashboard.html?welcome=1';
        return;
      }
    }
    /* ----- email verification code view (anti-fake-email: account is only
           created once the code sent to that email is entered) ----- */
    let verifyEmail='';
    function showVerify(email){
      verifyEmail=email;
      title.textContent='Verify Your Email';
      sub.textContent='We sent a verification link to ' + email + '. Open that email and click the confirmation link to activate your account, then come back here and sign in. If you do not see the email, check your Spam or Promotions folder.';
      const emWrap=document.getElementById('auth-email').closest('label'); if(emWrap) emWrap.style.display='none';
      const pr=document.querySelector('.pass-row'); if(pr) pr.style.display='none';
      const pf=document.getElementById('auth-pass').closest('.field'); if(pf) pf.style.display='none';
      document.getElementById('auth-confirm-wrap').style.display='none';
      document.getElementById('auth-code-wrap').style.display='none';
      const rsw=document.getElementById('auth-resend-wrap'); if(rsw) rsw.style.display='';
      sw.innerHTML='';
      btn.disabled=false; btn.textContent='Go to Sign In';
    }
    const rs=document.getElementById('auth-resend');
    if(rs) rs.addEventListener('click', async e=>{
      e.preventDefault();
      if(!verifyEmail) return;
      const r=await authReq('resend' + REDIR, { type:'signup', email:verifyEmail });
      if(r.ok) showMsg('A new verification email has been sent to ' + verifyEmail + '.', 'success');
      else showMsg('Could not resend the email. Please wait a moment and try again.', 'error');
    });
    document.getElementById('auth-form').addEventListener('submit', async e=>{
      e.preventDefault();
      const email=document.getElementById('auth-email').value.trim();
      const pass=document.getElementById('auth-pass').value;
      if(!email || !pass){ showMsg('Enter your email and password.', 'error'); return; }
      hideMsg();
      btn.disabled = true; btn.textContent = 'Please wait…';
      const fail=m=>{ showMsg(m, 'error'); btn.disabled=false; btn.textContent = mode==='login' ? 'Sign In' : 'Create Account'; };
      const adopt=(d)=>{ AUTH = { email:email, access_token:d.access_token, refresh_token:d.refresh_token, expires_at: Date.now() + (d.expires_in || 3600) * 1000 }; saveAuth(); S.user = { email:email }; };
      const errMsg=d=> (d && (d.msg || d.message || d.error_description || d.error)) || 'Something went wrong. Please try again.';
      if(verifyEmail){
        /* Link-based verification: the button just returns to the sign-in view. */
        location.href='login.html';
        return;
      }
      if(mode==='register'){
        const p2=document.getElementById('auth-pass2').value;
        if(pass.length<6){ fail('Password must be at least 6 characters.'); return; }
        if(pass!==p2){ fail('Passwords do not match.'); return; }
        const res=await authReq('signup' + REDIR, { email:email, password:pass });
        if(!res.ok){ const m=errMsg(res.data); fail(/already.*(registered|exists)/i.test(m) ? 'An account with this email already exists. Please sign in instead.' : m); return; }
        if(res.data && res.data.access_token){ adopt(res.data); }
        else { showVerify(email); return; }
      } else {
        const res=await authReq('token?grant_type=password', { email:email, password:pass });
        if(!res.ok || !res.data || !res.data.access_token){
          const m=errMsg(res.data);
          if(/not confirmed/i.test(m)){ await authReq('resend' + REDIR, { type:'signup', email:email }); showVerify(email); showMsg('Your email is not verified yet. We sent a new verification email to ' + email + ' — click the link in it to activate your account.', 'info'); }
          else if(/invalid login credentials/i.test(m)) fail('No account was found for this email, or the password does not match. Please check your email and password and try again — or create an account if you are new.');
          else fail(m);
          return;
        }
        adopt(res.data);
      }
      /* ensure the app_users row exists (insert only — never resets an existing balance) */
      await sbReq('app_users', { method:'POST', body:{ email:email, balance:0 }, headers:{ 'Prefer':'resolution=ignore-duplicates' } });
      location.href='dashboard.html?welcome=1';
    });
  })();
}

if(PAGE==='dashboard'){
  if(requireAuth()){
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadCatalogue(), loadUserData()]);
      renderChrome('dashboard.html');
      const _bt=document.getElementById('dash-banner-title'), _bs=document.getElementById('dash-banner-sub'), _bb=document.getElementById('dash-banner-btn');
      if(_bt && SETTINGS.banner_title) _bt.textContent = SETTINGS.banner_title;
      if(_bs && SETTINGS.banner_small) _bs.textContent = SETTINGS.banner_small;
      if(_bb) _bb.href = SUPPORT_TG;
      const _bd=document.getElementById('dash-banner-badge');
      if(_bd){ const _tg=String(SETTINGS.support_telegram||'').trim(); if(_tg){ _bd.textContent=_tg; _bd.style.display=''; } else { _bd.style.display='none'; } }
      if(new URLSearchParams(location.search).get('welcome')) document.getElementById('welcome').innerHTML='<div class="alert green">Welcome back! 👋</div>';
      const params=new URLSearchParams(location.search);
      let cat=params.get('cat')||'', q=params.get('q')||'', sort='featured';
      const grid=document.getElementById('dash-grid');
      function apply(){
        let list=PRODS.filter(p=>(!cat||p.cat===cat)&&(!q||p.name.toLowerCase().includes(q.toLowerCase())));
        if(sort==='low') list=[...list].sort((a,b)=>a.price-b.price);
        if(sort==='high') list=[...list].sort((a,b)=>b.price-a.price);
        if(sort==='popular'||sort==='stock') list=[...list].sort((a,b)=>b.stock-a.stock);
        document.getElementById('match-note').textContent = q ? `${list.length} products match “${q}”` : `${list.length} products`;
        renderGrid(grid,list);
        const ch=document.getElementById('dash-cathead');
        if(ch){
          if(cat){
            const subs={'gmail-otp':'Gmail addresses for verification codes. Read your code on the Gmail Codes page.','outlook-edu':'Additional email and social media services.'};
            ch.style.display='flex';
            ch.innerHTML=`<h3 style="margin:0">${catName(cat)}</h3>`+(subs[cat]?`<div class="small" style="opacity:.92">${subs[cat]}</div>`:'');
          } else ch.style.display='none';
        }
      }
      renderPills(document.getElementById('dash-pills'), cat);
      const si=document.getElementById('dash-search'); si.value=q;
      si.addEventListener('input',()=>{ q=si.value.trim(); const u=new URLSearchParams(location.search); q?u.set('q',q):u.delete('q'); history.replaceState(null,'','?'+u.toString()); apply(); });
      document.addEventListener('keydown',e=>{ if(e.key==='/' && document.activeElement && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){ e.preventDefault(); si.focus(); } });
      document.getElementById('dash-sort').addEventListener('change',e=>{ sort=e.target.value; apply(); });
      document.getElementById('clear-search').onclick=()=>{ si.value=''; q=''; history.replaceState(null,'','dashboard.html'+(cat?'?cat='+cat:'')); apply(); };
      apply();
      hideLoading();
    })();
  }
}

if(PAGE==='product'){
  if(requireAuth()){
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadCatalogue(), loadUserData()]);
      renderChrome('dashboard.html');
      const _pbt=document.getElementById('p-banner-title'), _pbs=document.getElementById('p-banner-sub'), _pbb=document.getElementById('p-banner-btn');
      if(_pbt && SETTINGS.banner_title) _pbt.textContent = SETTINGS.banner_title;
      if(_pbs && SETTINGS.banner_small) _pbs.textContent = SETTINGS.banner_small;
      if(_pbb) _pbb.href = SUPPORT_TG;
      const _pbd=document.getElementById('p-banner-badge');
      if(_pbd){ const _tg=String(SETTINGS.support_telegram||'').trim(); if(_tg){ _pbd.textContent=_tg; _pbd.style.display=''; } else { _pbd.style.display='none'; } }
      const p = bySlug(new URLSearchParams(location.search).get('slug'));
      if(!p){
        document.getElementById('p-left').innerHTML = '<div class="card"><h2 style="margin:.2rem 0">Product not found</h2><p class="muted">This product is not available in the store right now.</p></div>';
        document.getElementById('p-crumb').innerHTML = '<a class="crumb-store" href="dashboard.html">Store</a>';
        document.getElementById('buy-btn').disabled = true;
        document.getElementById('more-head').textContent = 'More products';
        document.getElementById('more-cat').innerHTML = '<p class="muted more-empty">No products yet.</p>';
        hideLoading();
        return;
      }
      document.getElementById('p-crumb').innerHTML = `<a class="crumb-store" href="dashboard.html">Store</a><span class="crumb-sep">›</span><a class="crumb-cat" href="dashboard.html?cat=${p.cat}">${catName(p.cat)}</a><span class="crumb-sep">›</span><span class="crumb-cur">${p.name}</span>`;
      const aboutLines = [].concat(p.bullets||[], p.features||[]);
      const aboutHtml = (aboutLines.length ? aboutLines : ['High Quality','Instant Delivery','Secure Access']).map(b=>`<div>${b}</div>`).join('');
      document.getElementById('p-left').innerHTML = `
        <div class="card pp-main ${cardTheme(p.cat)}">
          <div class="pp-head">
            <div class="pp-tile">${p.icon}</div>
            <div class="pp-title"><h1 class="pp-name">${p.name}</h1><div class="pp-cat">${catName(p.cat)}</div></div>
          </div>
          <div class="pp-price">${fmtPrice(p.price)}<span class="pp-peracct">per account</span></div>
          <div class="pp-stats">
            <div class="pp-stat"><div class="pp-slabel">Stock</div><div class="pp-sval pp-stock">${p.stock.toLocaleString()} available</div></div>
            <div class="pp-stat"><div class="pp-slabel">Delivery</div><div class="pp-sval">${p.preorder?'Manual (Pre-order)':'Instant'}</div></div>
            ${p.domain?`<div class="pp-stat"><div class="pp-slabel">Domain</div><div class="pp-sval pp-mono">${p.domain}</div></div>`:''}
          </div>
        </div>
        <div class="card pp-about">
          <h4 class="pp-h">About this product</h4>
          <div class="pp-lines">${aboutHtml}</div>
        </div>
        <div class="card pp-share">
          <h4 class="pp-h">Share this product</h4>
          <div class="share-row">
            <input class="share-link" type="text" readonly value="${location.href}">
            <button class="share-copy" id="share-copy"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy link</button>
          </div>
          <div class="share-social">
            <a class="sh-btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(p.name+' '+location.href)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg> WhatsApp</a>
            <a class="sh-btn tg" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(location.href)}&text=${encodeURIComponent(p.name)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M21.9 4.4 18.8 19c-.23 1.03-.84 1.28-1.7.8l-4.7-3.47-2.27 2.18c-.25.25-.46.46-.95.46l.34-4.87 8.86-8c.39-.34-.08-.53-.6-.19L6.6 13.1 1.88 11.63c-1.03-.32-1.05-1.03.21-1.52l18.43-7.1c.85-.32 1.6.19 1.38 1.39z"/></svg> Telegram</a>
            <a class="sh-btn fb" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(location.href)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg> Facebook</a>
          </div>
        </div>`;
      const _sc=document.getElementById('share-copy'); const _scHtml=_sc.innerHTML; _sc.onclick=()=>{ copyText(location.href,'Link copied'); _sc.textContent='Copied!'; setTimeout(()=>{ _sc.innerHTML=_scHtml; },1500); };
      const qty=document.getElementById('qty'), sub=document.getElementById('subtotal'), tot=document.getElementById('total');
      function recalc(){ const n=Math.max(1,parseInt(qty.value)||1); sub.textContent=fmt(p.price*n); tot.textContent=fmt(p.price*n); }
      qty.addEventListener('blur',recalc); /* original recalculates on blur, not while typing */
      recalc();
      document.getElementById('p-balance').innerHTML = `Balance ${fmt(S.balance)} · <a href="deposit.html">Add funds</a>`;
      document.getElementById('more-head').textContent = 'More in ' + catName(p.cat);
      document.getElementById('more-cat').innerHTML = PRODS.filter(x=>x.cat===p.cat&&x.id!==p.id).slice(0,6).map(x=>`<a class="more-item ${cardTheme(x.cat)}" href="product.html?slug=${x.slug}"><span class="mi-tile">${x.icon}</span><span class="mi-main"><span class="mi-name">${x.name}</span><span class="mi-stock${x.stock>0?'':' out'}">${x.stock>0?'In stock':'Out of stock'}</span></span><span class="mi-price">${fmtPrice(x.price)}</span></a>`).join('') || '<p class="muted more-empty">No more products in this category.</p>';
      document.getElementById('buy-btn').onclick = async ()=>{
        const n=Math.max(1,parseInt(qty.value)||1);
        /* re-fetch the product fresh from Supabase */
        const row = await sbOne('products', 'id=eq.' + enc(p.id) + '&select=*');
        if(!row) return;
        const fresh = mapProduct(row);
        const total = Math.round(fresh.price * n * 100) / 100;
        const u = await fetchUserRow(S.user.email);
        const balance = u ? (Number(u.balance) || 0) : S.balance;
        if(balance < total){ return; } /* original quirk: insufficient balance = silently nothing */
        const lines = Array.isArray(row.stock_lines) ? row.stock_lines : [];
        let items, patch;
        if(lines.length > 0){
          items = lines.slice(0, n);
          const remaining = lines.slice(n);
          while(items.length < n) items.push(deliveredItem(fresh));
          patch = { stock_lines: remaining, stock_count: remaining.length };
        } else {
          items = Array.from({length:n}, () => deliveredItem(fresh));
          patch = { stock_count: Math.max(0, (Number(row.stock_count) || 0) - n) };
        }
        await sbPatch('products', 'id=eq.' + enc(p.id), patch);
        const ins = await sbInsert('orders', {
          email: S.user.email, product_id: p.id, product_name: fresh.name,
          category_name: catName(fresh.cat), qty: n, unit_price: fresh.price,
          total: total, status: 'Completed', items: items
        });
        const newBalance = Math.round((balance - total) * 100) / 100;
        await setUserBalance(S.user.email, newBalance);
        await sbInsert('transactions', {
          email: S.user.email, type: 'Purchase', description: 'Purchase of ' + n + ' x ' + fresh.name,
          method: 'balance', amount: -total, status: 'Completed'
        });
        const oid = ins && ins[0] ? ins[0].id : null;
        if(oid != null) location.href = 'order.html?id=' + oid;
        else location.href = 'orders.html';
      };
      hideLoading();
    })();
  }
}

if(PAGE==='deposit'){
  if(requireAuth()){
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadMethods(), loadUserData()]);
      renderChrome('deposit.html');
      document.getElementById('sum-balance').textContent = fmt(S.balance);
      let method = null, amount = 0;
      const amt=document.getElementById('dep-amount'), note=document.getElementById('dep-error'), pay=document.getElementById('dep-pay');
      const abox=document.getElementById('dep-amount-box'), pnote=document.getElementById('dep-note');
      const mwrap=document.getElementById('dep-methods');
      const LOCK='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10.5" width="16" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';
      const gwOf = m => (m && m.gateway && String(m.gateway).trim()) ? String(m.gateway).trim() : 'PipraPay';
      const siteMin = METHS.length ? Math.min.apply(null, METHS.map(m=>Number(m.min)||0)) : 0;
      if(METHS.length){
        mwrap.innerHTML = METHS.map(m=>`<div class="method" data-k="${m.key}"><span class="dep-check"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6.5 9.5 17 4 11.5"/></svg></span>${m.logo?`<img class="dep-mlogo" src="${m.logo}" alt="">`:''}<div class="dep-mname">${m.name}</div>${m.gateway?`<div class="dep-mvia">via ${m.gateway}</div>`:''}<div class="dep-mfrom">From ${fmt(m.min)}</div><div class="dep-minstant">⚡ Instant</div></div>`).join('');
        mwrap.querySelectorAll('.method').forEach(el=>el.onclick=()=>{ method=methodByKey(el.dataset.k); mwrap.querySelectorAll('.method').forEach(x=>x.classList.toggle('sel',method && x.dataset.k===method.key)); validate(); });
      } else {
        mwrap.innerHTML = '<div class="card" style="text-align:center;padding:1.4rem"><div style="color:var(--blue)"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/></svg></div><h4 style="margin:.3rem 0">No payment methods yet</h4><p class="muted small">Payment methods will appear here as soon as they are added.</p></div>';
      }
      document.querySelectorAll('.chip').forEach(c=>c.onclick=()=>{ amt.value=c.dataset.v; validate(); });
      function relTime(iso){
        const s=(Date.now()-new Date(iso).getTime())/1000;
        if(!(s>=0)) return todayStr(new Date(iso));
        if(s<60) return 'just now';
        const mi=Math.floor(s/60); if(mi<60) return mi+' min ago';
        const h=Math.floor(mi/60); if(h<24) return h+(h===1?' hour ago':' hours ago');
        const d=Math.floor(h/24); if(d<30) return d+(d===1?' day ago':' days ago');
        return todayStr(new Date(iso));
      }
      function validate(){
        amount = parseFloat(amt.value)||0;
        const belowMin = !!(method && amount && amount < method.min);
        if(belowMin){ note.textContent = method.err; note.className='dep-note err'; note.style.display='block'; }
        else if(method){ note.textContent = method.name + ': from ' + fmt(method.min) + '.'; note.className='dep-note'; note.style.display='block'; }
        else if(siteMin){ note.textContent = 'Minimum ' + fmt(siteMin) + ' per deposit.'; note.className='dep-note'; note.style.display='block'; }
        else { note.style.display='none'; }
        abox.classList.toggle('err', belowMin);
        document.querySelectorAll('.chip').forEach(c=>c.classList.toggle('sel', amount>0 && Number(c.dataset.v)===amount));
        document.getElementById('sum-amount').textContent = amount ? fmt(amount) : '—';
        document.getElementById('sum-after').textContent = fmt(S.balance + (amount||0));
        if(!method){
          document.getElementById('sum-method').textContent = 'Choose one';
          pnote.innerHTML = LOCK + "<span>Pick a method to see how you'll pay.</span>";
          pay.disabled = true; pay.textContent = !amount ? 'Enter an amount' : 'Check the amount';
          return;
        }
        document.getElementById('sum-method').textContent = method.name + ' · ' + gwOf(method);
        pnote.innerHTML = LOCK + "<span>You'll finish on " + gwOf(method) + "'s secure page. Your wallet is topped up once the payment is confirmed.</span>";
        const bad = !amount || amount < method.min;
        pay.disabled = bad; pay.textContent = !amount ? 'Enter an amount' : (bad ? 'Check the amount' : `Pay ${fmt(amount)} with ${method.name}`);
      }
      amt.addEventListener('input',validate); validate();
      pay.onclick=()=>{ if(!method) return; sessionStorage.setItem('gw_attempt', JSON.stringify({method:method.key, amount})); location.href='gateway.html'; };
      document.getElementById('dep-recent').innerHTML = S.deposits.slice(0,5).map(d=>{ const st=String(d.status||''); const cls=st==='Approved'?'approved':st==='Rejected'?'rejected':'pending'; return `<div class="dep-rrow"><span class="dep-ricon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7H4a2 2 0 0 1 0-4h14v4"/><path d="M4 7v10a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1"/><circle cx="16.5" cy="13.5" r="1.1" fill="currentColor" stroke="none"/></svg></span><span class="dep-rmain"><b>${fmt(d.amount)}</b><span class="dep-rsub">${d.method} · ${relTime(d.date)}</span></span><span class="dep-status ${cls}">${st}</span></div>`; }).join('') || '<div class="dep-rempty">No deposits yet.</div>';
      hideLoading();
    })();
  }
}

if(PAGE==='gateway'){
  const att = JSON.parse(sessionStorage.getItem('gw_attempt')||'null');
  if(!att){ location.href='deposit.html'; }
  else{
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadMethods()]);
      const m = methodByKey(att.method);
      if(!m){ sessionStorage.removeItem('gw_attempt'); location.href='deposit.html'; return; }
      const isBkash = m.key.startsWith('bkash');
      const gwId = String(Math.floor(100000000+Math.random()*899999999));
      document.title = 'Payment · ' + SITE_NAME;
      const brand = (m.name || m.gwTitle || '').split(' ')[0];
      const amtStr = att.amount.toFixed(2)+' BDT';
      if(m.logo){ const lg=document.getElementById('gw-logo'); lg.src=m.logo; lg.style.display='block'; }
      document.getElementById('gw-amount').textContent = amtStr;
      document.getElementById('gw-merchant').textContent = SITE_NAME;
      const copyBtn = v => `<button class="gw-copy" data-copy="${v}"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>Copy</button>`;
      document.getElementById('gw-steps').innerHTML = `
        <div class="gw-step"><span class="gw-num">1</span><span>Dial <b>${m.ussd}</b> or open the <b>${brand}</b> app.</span></div>
        <div class="gw-step"><span class="gw-num">2</span><span>Choose: <b>${m.gwAction}</b></span></div>
        <div class="gw-step"><span class="gw-num">3</span><span>Enter the Number: <span class="gw-hl">${m.gwNumber}</span></span>${copyBtn(m.gwNumber)}</div>
        <div class="gw-step"><span class="gw-num">4</span><span>Enter the Amount: <span class="gw-hl">${amtStr}</span></span>${copyBtn(att.amount.toFixed(2))}</div>
        <div class="gw-step"><span class="gw-num">5</span><span>Now enter your <b>${brand}</b> PIN to confirm.</span></div>
        <div class="gw-step"><span class="gw-num">6</span><span>Put the <b>Transaction ID</b> in the box below and press <b>Verify</b></span></div>`;
      document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>copyText(b.dataset.copy,'Copied'));
      hideLoading();
      let revealed=false;
      const errBox=document.getElementById('gw-error');
      const showErr=msg=>{ errBox.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r="1.15" fill="currentColor" stroke="none"/></svg><span>'+msg+'</span>'; errBox.style.display='flex'; };
      document.getElementById('gw-verify').onclick = async ()=>{
        const trx=(document.getElementById('gw-trx').value||'').trim();
        if(isBkash && !revealed){
          revealed=true;
          document.getElementById('gw-mobile-wrap').style.display='block';
          showErr('Enter mobile number');
          return;
        }
        if(isBkash && !(document.getElementById('gw-mobile').value||'').trim()){ showErr('Enter mobile number'); return; }
        if(!trx){ showErr('Enter Transaction ID'); return; }
        const isWrongTest = trx.toUpperCase()==='WRONGTEST99';
        if(isWrongTest){ showErr('Transaction ID already exists'); return; }
        if(trx.length<8 || !/^[a-z0-9]+$/i.test(trx)){ showErr('Invalid Transaction ID'); return; }
        {
          /* success path (Nagad-style in the spec) — record in Supabase + credit wallet */
          if(S.user){
            await sbInsert('deposits', { email:S.user.email, amount:att.amount, method:m.gwTitle, trx_id:gwId, status:'Approved' });
            const u = await fetchUserRow(S.user.email);
            const bal = u ? (Number(u.balance)||0) : S.balance;
            await setUserBalance(S.user.email, Math.round((bal + att.amount)*100)/100);
            await sbInsert('transactions', { email:S.user.email, type:'Deposit', description:'Deposit via ' + m.name, method:m.gwTitle, amount:att.amount, status:'Completed' });
          }
          sessionStorage.removeItem('gw_attempt'); sessionStorage.setItem('dh_banner','credited');
          document.getElementById('gw-main').style.display='none';
          const done=document.getElementById('gw-done'); done.style.display='block';
          document.getElementById('gw-receipt').innerHTML=`<div class="receipt"><b>PAYMENT RECEIPT</b><br>Method: ${m.gwTitle}<br>Amount: ${att.amount.toFixed(2)} BDT<br>Status: Completed ✓</div>`;
          setTimeout(()=>location.href='deposit-history.html',1800);
          return;
        }
      };
    })();
  }
}

if(PAGE==='deposit-history'){
  if(requireAuth()){
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadUserData(), loadMethods()]);
      renderChrome('deposit.html');
      const b=sessionStorage.getItem('dh_banner');
      if(b==='credited'){ document.getElementById('dh-alert').innerHTML='<div class="alert green">This payment was already credited.</div>'; sessionStorage.removeItem('dh_banner'); }
      let period='all', page=1, applied={ q:'', st:'', w:'', from:'', to:'' };
      const walletSel=document.getElementById('dh-wallet');
      walletSel.innerHTML='<option value="">All wallets</option>'+[...new Set(S.deposits.map(d=>d.method))].sort().map(m=>`<option>${m}</option>`).join('');
      const CHECK='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
      const CLOCK='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>';
      function inPeriod(d){
        if(period==='all') return true;
        const dt=new Date(d.date), now=new Date(), start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
        if(period==='today') return dt>=start;
        if(period==='yesterday') return dt>=new Date(start.getTime()-86400000) && dt<start;
        if(period==='7d') return dt>=new Date(start.getTime()-6*86400000);
        if(period==='30d') return dt>=new Date(start.getTime()-29*86400000);
        return true;
      }
      const dstr=iso=>{ const d=new Date(iso); return String(d.getDate()).padStart(2,'0')+' '+d.toLocaleDateString('en-GB',{month:'short'})+' '+d.getFullYear()+', '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); };
      function pill(d){
        if(d.status==='Approved'||d.status==='Completed') return `<span class="badge green ord-pill-ic">${CHECK}${d.status}</span>`;
        if(d.status==='Pending') return `<span class="badge dh-pend ord-pill-ic">${CLOCK}Pending</span>`;
        return `<span class="badge red">${d.status}</span>`;
      }
      function walletLogo(method){
        const first=String(method||'').split(' ')[0].toLowerCase();
        const m=(S.methods||[]).find(x=>x.logo_url && (x.name.toLowerCase().includes(first) || String(x.gateway||'').toLowerCase().includes(first)));
        if(m) return `<img class="dh-wallet-logo" src="${m.logo_url}" alt="">`;
        return '<span class="dh-wallet-ic"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M4 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/></svg></span>';
      }
      function draw(){
        const base=S.deposits.filter(inPeriod);
        // Summary responds to the period AND the applied date range (as on the original).
        const sumBase=base.filter(d=>(!applied.from||new Date(d.date)>=new Date(applied.from+'T00:00:00'))&&(!applied.to||new Date(d.date)<=new Date(applied.to+'T23:59:59')));
        const ok=sumBase.filter(d=>d.status==='Approved'||d.status==='Completed');
        const byMethod={}; ok.forEach(d=>{ if(!byMethod[d.method]) byMethod[d.method]={amt:0,n:0}; byMethod[d.method].amt+=d.amount; byMethod[d.method].n++; });
        const total=ok.reduce((a,d)=>a+d.amount,0);
        document.getElementById('dh-summary').innerHTML = Object.keys(byMethod).length
          ? '<div class="dh-wallets">'+Object.keys(byMethod).map(m=>`<button class="dh-wallet-card" data-wallet="${m.replace(/"/g,'&quot;')}">${walletLogo(m)}<span class="dh-wallet-name">${m}</span><span class="dh-wallet-right"><b>${fmt(byMethod[m].amt)}</b><span>${byMethod[m].n} deposit${byMethod[m].n===1?'':'s'}</span></span></button>`).join('')+'</div>'
          : '<p class="dh-nothing">Nothing received in this period.</p>';
        document.getElementById('dh-total-count').textContent=ok.length+' deposit'+(ok.length===1?'':'s');
        document.getElementById('dh-total-amt').textContent=fmt(total);
        const pendAmt=sumBase.filter(d=>d.status==='Pending').reduce((a,d)=>a+d.amount,0);
        document.getElementById('dh-pending').innerHTML = pendAmt>0 ? `<div class="dh-pending-line">${CLOCK}<span><b>${fmt(pendAmt)}</b> is awaiting approval and not in this total.</span></div>` : '';
        document.querySelectorAll('[data-wallet]').forEach(c=>c.onclick=()=>{ applied.w=c.dataset.wallet; walletSel.value=c.dataset.wallet; page=1; draw(); });
        // Day summaries come from the period's approved deposits (as on the original), not from the filtered rows.
        const daySum={};
        sumBase.forEach(d=>{ const k=new Date(d.date).toDateString(); if(!daySum[k]) daySum[k]={n:0,total:0,methods:{}}; daySum[k].n++; daySum[k].total+=d.amount; const fw=d.method.split(' ')[0]; daySum[k].methods[fw]=(daySum[k].methods[fw]||0)+d.amount; });
        // Filtered list
        const list=base.filter(d=>(!applied.q||(String(d.trx||'')+' '+d.method).toLowerCase().includes(applied.q))&&(!applied.st||d.status===applied.st)&&(!applied.w||d.method===applied.w)&&(!applied.from||new Date(d.date)>=new Date(applied.from+'T00:00:00'))&&(!applied.to||new Date(d.date)<=new Date(applied.to+'T23:59:59')));
        const pages=Math.max(1,Math.ceil(list.length/25)); if(page>pages) page=pages;
        const slice=list.slice((page-1)*25, page*25);
        let html='', lastDay='';
        slice.forEach(d=>{
          const k=new Date(d.date).toDateString();
          if(k!==lastDay){
            lastDay=k;
            const ds=daySum[k]||{n:0,total:0,methods:{}};
            const dd=new Date(d.date); const dayLabel=dd.toLocaleDateString('en-GB',{weekday:'short'})+', '+dd.getDate()+' '+dd.toLocaleDateString('en-GB',{month:'short'})+' '+dd.getFullYear();
            let right;
            const mNames=Object.keys(ds.methods);
            if(ds.n>=3 && mNames.length>=2) right=`${ds.n} deposits received: `+mNames.map(mn=>`${mn} ${fmt(ds.methods[mn])}`).join(' + ')+` = <b>${fmt(ds.total)}</b>`;
            else if(ds.n===1) right=`1 deposit received: <b>${fmt(ds.total)}</b>`;
            else right=`${ds.n} deposits received: <b>${fmt(ds.total)}</b>`;
            html+=`<tr class="dh-day-row"><td colspan="6"><span class="dh-day-flex"><b>${dayLabel}</b><span>${right}</span></span></td></tr>`;
          }
          html+=`<tr><td class="ord-id" style="color:#6b7280;font-weight:400">${d.id}</td><td><b>${fmt(d.amount)}</b></td><td>${d.method}</td><td>${d.trx||'—'}</td><td>${pill(d)}</td><td class="ord-date">${dstr(d.date)}</td></tr>`;
        });
        document.getElementById('dh-rows').innerHTML=html;
        const empty=list.length===0;
        document.getElementById('dh-empty').style.display=empty?'block':'none';
        document.querySelector('.ord-table-wrap').style.display=empty?'none':'';
        document.getElementById('dh-pager').style.display=empty?'none':'flex';
        document.getElementById('dh-page-info').textContent='Page '+page+' of '+pages+' · '+list.length+' record(s)';
        const nums=new Set([1,pages,page-1,page,page+1]); const arr=[...nums].filter(n=>n>=1&&n<=pages).sort((a,b2)=>a-b2);
        let btns=''; let prev=0;
        if(page>1) btns+='<button class="pg-btn pg-nav" data-dpg="'+(page-1)+'">Previous page</button>';
        arr.forEach(n=>{ if(prev&&n-prev>1) btns+='<span class="pg-dots">…</span>'; btns+=`<button class="pg-btn ${n===page?'active':''}" data-dpg="${n}">${n}</button>`; prev=n; });
        if(page<pages) btns+='<button class="pg-btn pg-nav" data-dpg="'+(page+1)+'">Next page</button>';
        document.getElementById('dh-pager-btns').innerHTML=btns;
        document.querySelectorAll('[data-dpg]').forEach(x=>x.onclick=()=>{ page=+x.dataset.dpg; draw(); });
      }
      document.querySelectorAll('#dh-periods .dh-pill').forEach(p=>p.onclick=()=>{ period=p.dataset.period; document.querySelectorAll('#dh-periods .dh-pill').forEach(x=>x.classList.toggle('active',x===p)); page=1; draw(); });
      document.getElementById('dh-filter').onclick=()=>{ applied={ q:document.getElementById('dh-search').value.trim().toLowerCase(), st:document.getElementById('dh-status').value, w:walletSel.value, from:document.getElementById('dh-from').value, to:document.getElementById('dh-to').value }; page=1; draw(); };
      document.getElementById('dh-search').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); document.getElementById('dh-filter').click(); } });
      document.getElementById('dh-reset').onclick=()=>{ period='all'; document.querySelectorAll('#dh-periods .dh-pill').forEach((x,i)=>x.classList.toggle('active',i===0)); document.getElementById('dh-search').value=''; document.getElementById('dh-status').value=''; walletSel.value=''; document.getElementById('dh-from').value=''; document.getElementById('dh-to').value=''; applied={q:'',st:'',w:'',from:'',to:''}; page=1; draw(); };
      draw();
      hideLoading();
    })();
  }
}

if(PAGE==='orders'){
  if(requireAuth()){
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadCatalogue(), loadUserData()]);
      renderChrome('orders.html');
      const prods=[...new Set(S.orders.map(o=>o.name))];
      const sel=document.getElementById('ord-product'); sel.innerHTML='<option value="">All products</option>'+prods.map(n=>`<option>${n}</option>`).join('');
      const PER=25;
      let page=1, applied={q:'',st:'',pr:''};
      const eyeSvg='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
      const dlSvg='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="m6.5 10.5 5.5 5.5 5.5-5.5"/><path d="M4.5 20.5h15"/></svg>';
      const chkSvg='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="m8.2 12.4 2.6 2.6 5-5.6"/></svg>';
      const pill=o=>{ const cls=o.status==='Completed'?'green':(o.status==='Pending'||o.status==='Pre-order')?'amber':o.status==='Refunded'?'violet':'red'; return `<span class="badge ${cls}">${o.status==='Completed'?chkSvg:''}${o.status}</span>`; };
      const timeStr=d=>d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
      function filtered(){ return S.orders.filter(o=>(!applied.q||('#'+o.id+' '+o.name).toLowerCase().includes(applied.q))&&(!applied.st||o.status===applied.st)&&(!applied.pr||o.name===applied.pr)); }
      function draw(){
        const list=filtered();
        const pages=Math.max(1,Math.ceil(list.length/PER));
        if(page>pages) page=pages;
        const rows=list.slice((page-1)*PER, page*PER);
        document.getElementById('ord-rows').innerHTML = rows.map(o=>{ const d=new Date(o.date); return `<tr><td><a class="ord-id" href="order.html?id=${o.id}">#${o.id}</a></td><td><div class="ord-pname">${o.name}</div><div class="ord-pcat">${o.catNameRaw || catName(o.cat)}</div></td><td style="text-align:center">${o.qty}</td><td>${fmt(o.unit)}</td><td class="ord-total">${fmt(o.total)}</td><td>${pill(o)}</td><td><div class="ord-date">${todayStr(d)}<br>${timeStr(d)}</div></td><td style="text-align:right;white-space:nowrap"><a class="ord-act" href="order.html?id=${o.id}" title="View">${eyeSvg}</a><a class="ord-act" href="#" data-dl="${o.id}" title="Download">${dlSvg}</a></td></tr>`; }).join('');
        const empty=list.length===0;
        document.getElementById('ord-empty').style.display=empty?'block':'none';
        document.querySelector('.ord-table-wrap').style.display=empty?'none':'';
        document.getElementById('ord-pager').style.display=empty?'none':'flex';
        document.getElementById('ord-page-info').textContent='Page '+page+' of '+pages+' · '+list.length+' record(s)';
        const nums=new Set([1,pages,page-1,page,page+1]); const arr=[...nums].filter(n=>n>=1&&n<=pages).sort((a,b)=>a-b);
        let btns=''; let prev=0;
        if(page>1) btns+='<button class="pg-btn pg-nav" data-pg="'+(page-1)+'">Previous page</button>';
        arr.forEach(n=>{ if(prev&&n-prev>1) btns+='<span class="pg-dots">…</span>'; btns+=`<button class="pg-btn ${n===page?'active':''}" data-pg="${n}">${n}</button>`; prev=n; });
        if(page<pages) btns+='<button class="pg-btn pg-nav" data-pg="'+(page+1)+'">Next page</button>';
        document.getElementById('ord-pager-btns').innerHTML=btns;
        document.querySelectorAll('[data-pg]').forEach(b=>b.onclick=()=>{ page=+b.dataset.pg; draw(); });
        document.querySelectorAll('[data-dl]').forEach(a=>a.onclick=e=>{ e.preventDefault(); const o=S.orders.find(x=>String(x.id)===String(a.dataset.dl)); if(o) download('order-'+o.id+'.txt', o.items.join('\n')); });
      }
      const apply=()=>{ applied={ q:document.getElementById('ord-search').value.toLowerCase().trim(), st:document.getElementById('ord-status').value, pr:sel.value }; page=1; draw(); };
      document.getElementById('ord-filter').onclick=apply;
      document.getElementById('ord-search').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); apply(); } });
      document.getElementById('ord-reset').onclick=()=>{ document.getElementById('ord-search').value=''; document.getElementById('ord-status').value=''; sel.value=''; applied={q:'',st:'',pr:''}; page=1; draw(); };
      draw();
      hideLoading();
    })();
  }
}

if(PAGE==='order'){
  if(requireAuth()){
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadCatalogue(), loadUserData()]);
      renderChrome('orders.html');
      const id = new URLSearchParams(location.search).get('id');
      const row = id ? await sbOne('orders', 'id=eq.' + enc(id) + '&email=eq.' + enc(S.user.email) + '&select=*') : null;
      const o = row ? mapOrder(row) : null;
      if(o){
        const d=new Date(o.date);
        const timeStr=d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
        document.title='Order #'+o.id+' · '+SITE_NAME;
        document.getElementById('ord-oid').textContent='ORDER #'+o.id;
        document.getElementById('ord-copyid').onclick=()=>copyText(String(o.id),'Order ID copied');
        document.getElementById('ord-pname').textContent=o.name;
        document.getElementById('ord-metaline').textContent=todayStr(d)+', '+timeStr+' • '+(o.catNameRaw || catName(o.cat));
        const pillCls=o.status==='Completed'?'green':(o.status==='Pending'||o.status==='Pre-order')?'amber':o.status==='Refunded'?'violet':'red';
        document.getElementById('ord-status-pill').innerHTML=`<span class="badge ${pillCls}">${o.status}</span>`;
        document.getElementById('ord-qty').textContent=o.qty;
        document.getElementById('ord-unit').textContent=fmt(o.unit);
        document.getElementById('ord-delivered').textContent=o.items.length;
        document.getElementById('ord-total').textContent=fmt(o.total);
        document.getElementById('ord-items').value=o.items.join('\n');
        document.getElementById('ord-count').textContent=o.items.length;
        document.getElementById('ord-copyall').onclick=()=>copyText(o.items.join('\n'),'All items copied');
        document.getElementById('ord-txt').onclick=()=>download('order-'+o.id+'.txt', o.items.join('\n'));
        document.getElementById('ord-csv').onclick=()=>download('order-'+o.id+'.csv', 'Delivered Item\n'+o.items.map(i=>'"'+i.replace(/"/g,'""')+'"').join('\n'), 'text/csv');
      } else {
        document.getElementById('ord-oid').textContent='ORDER NOT FOUND';
        document.getElementById('ord-pname').textContent='Order not found';
        document.getElementById('ord-metaline').textContent='This order does not exist or does not belong to your account.';
        document.getElementById('ord-stats').style.display='none';
        document.getElementById('ord-body').style.display='none';
      }
      hideLoading();
    })();
  }
}

if(PAGE==='accounts'){
  if(requireAuth()){
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadUserData()]);
      renderChrome('orders.html');
      const groups={};
      S.orders.forEach(o=>{ (groups[o.name]=groups[o.name]||[]).push(...o.items); });
      const names=Object.keys(groups);
      const totalAll=names.reduce((a,n)=>a+groups[n].length,0);
      const escH=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
      const DL='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="m6.5 10.5 5.5 5.5 5.5-5.5"/><path d="M4 20h16"/></svg>';
      const CHEV='<svg class="acc-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 9 7 7 7-7"/></svg>';
      function drawSub(f){
        const ns=f?[f]:names; const tot=ns.reduce((a,n)=>a+groups[n].length,0);
        document.getElementById('acc-sub').textContent=tot.toLocaleString('en-US')+' credential(s) across '+ns.length+' product(s)';
      }
      document.getElementById('acc-chips').innerHTML='<button class="acc-chip active" data-g="">All</button>'+names.map(n=>`<button class="acc-chip" data-g="${n.replace(/"/g,'&quot;')}">${n}</button>`).join('');
      function draw(f){
        drawSub(f);
        document.getElementById('acc-groups').innerHTML = names.length ? names.filter(n=>!f||n===f).map(n=>{
          const items=groups[n]; const shown=items.slice(0,2000);
          const h=Math.min(300, Math.max(88, shown.length*22+26));
          return `<div class="card acc-card">
            <div class="acc-card-head" data-toggle="${n.replace(/"/g,'&quot;')}">${CHEV}<span class="acc-name">${escH(n)}</span><span class="acc-count">${items.length.toLocaleString('en-US')}</span><button class="acc-export" data-exp="${n.replace(/"/g,'&quot;')}">${DL}Export</button></div>
            <div class="acc-body">
              ${items.length>2000?`<p class="acc-note">Showing the newest 2,000 of ${items.length.toLocaleString('en-US')}. Export downloads them all.</p>`:''}
              <textarea class="acc-box" readonly style="height:${h}px">${shown.join('\n')}</textarea>
            </div>
          </div>`;
        }).join('') : '<div class="card">No purchased accounts yet.</div>';
        document.querySelectorAll('[data-exp]').forEach(x=>x.onclick=e=>{ e.stopPropagation(); download(x.dataset.exp.replace(/[^a-z0-9]+/gi,'-')+'.txt', groups[x.dataset.exp].join('\n')); });
        document.querySelectorAll('[data-toggle]').forEach(hd=>hd.onclick=()=>{ const card=hd.closest('.acc-card'); card.classList.toggle('closed'); });
      }
      document.querySelectorAll('#acc-chips .acc-chip').forEach(x=>x.onclick=()=>{ document.querySelectorAll('#acc-chips .acc-chip').forEach(y=>y.classList.toggle('active',y===x)); draw(x.dataset.g); });
      draw('');
      hideLoading();
    })();
  }
}

if(PAGE==='gmail-codes'){
  if(requireAuth()){
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadUserData()]);
      renderChrome('gmail-codes.html');
      // Addresses come from the user's real Gmail orders (delivered items) — never demo seed data.
      const addrs = [];
      S.orders.filter(o=>/gmail/i.test(o.name) || o.cat==='gmail-otp').forEach(o=>{
        o.items.forEach(line=>{
          const email=(line.split('|')[0]||'').trim();
          if(!email || !email.includes('@')) return;
          const m=line.match(/CODE-(\d{4,8})/i);
          addrs.push({ email, product:o.name, code:m?m[1]:'—', purchased:o.date });
        });
      });
      const pstr = iso => { const d=new Date(iso); return d.toLocaleDateString('en-GB',{day:'numeric',month:'short'}) + ', ' + d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false}); };
      document.getElementById('gc-count').textContent = addrs.length;
      document.getElementById('gc-addrs').innerHTML = addrs.map((a,i)=>`<tr><td class="gc-email">${a.email}</td><td>${a.product}</td><td><span class="badge green">✓ Delivered</span></td><td><b class="gc-code">${a.code}</b></td><td class="gc-purchased">${pstr(a.purchased)}</td><td style="text-align:right"><button class="gc-refresh" data-gcref="${i}">Refresh</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">No purchased addresses yet.</td></tr>';
      document.querySelectorAll('[data-gcref]').forEach(b=>b.onclick=()=>toast('Refreshed — the latest code is shown'));
      document.getElementById('gc-lookup-btn').onclick=()=>{
        const v=document.getElementById('gc-lookup').value.trim();
        const out=document.getElementById('gc-lookup-out');
        if(!v){ out.innerHTML='<div class="alert red">Enter an email address first.</div>'; return; }
        const found=addrs.find(a=>a.email.toLowerCase()===v.toLowerCase());
        out.innerHTML = found
          ? `<div class="alert green">Latest code for <b>${found.email}</b>: <b style="font-size:1.2rem">${found.code}</b></div>`
          : '<div class="alert red">No code found for this address. Codes appear here for addresses from your completed Gmail orders.</div>';
      };
      function showView(){
        const map={'#gmail-code':'tool-gmail'};
        const t=map[location.hash];
        document.getElementById('gc-main').style.display=t?'none':'block';
        ['tool-gmail'].forEach(id=>{ const el=document.getElementById(id); if(el) el.style.display=(t===id)?'block':'none'; });
      }
      window.addEventListener('hashchange',showView); showView();
      document.querySelectorAll('.gc-back').forEach(a=>a.onclick=e=>{ e.preventDefault(); history.pushState(null,'','gmail-codes.html'); showView(); });
      document.getElementById('inbox-btn').onclick=async()=>{
        const v=document.getElementById('inbox-input').value.trim();
        const out=document.getElementById('inbox-out');
        const btn=document.getElementById('inbox-btn');
        if(!v){ out.innerHTML='<div class="alert red">Paste the account line first.</div>'; return; }
        const escX=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
        const callMode=async(m)=>{
          const r=await fetch(SB_URL+'/functions/v1/fetch-inbox',{ method:'POST', headers:SB_H, body:JSON.stringify({ mode:m, account:v }) });
          return r.json().catch(()=>({ ok:false, error:'Unexpected reply from the mail server.' }));
        };
        /* Owner's design: the Mode selector stays (OAuth2 / Graph API),
           the selected mode is tried first, and if it cannot read the
           mail the other mode is tried silently in the background. The
           result never reveals which mode worked. */
        /* Owner's result design: the code alone on top, the sender right
           below it, a Copy Code button under that, and the full message
           details hidden behind a "View details" toggle (shown only when
           the reader wants them). */
        const showResult=(d)=>{
          const fmtWhen=(s)=>{ if(!s) return ''; const dt=new Date(s); return isNaN(dt)? String(s) : dt.toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:true}); };
          const detRows=(x)=>{
            const rows=[];
            if(x.subject) rows.push(`<div style="margin-bottom:6px"><b>Subject:</b> ${escX(x.subject)}</div>`);
            if(x.receivedAt) rows.push(`<div style="margin-bottom:6px"><b>Date:</b> ${escX(fmtWhen(x.receivedAt))}</div>`);
            if(x.details) rows.push(`<div style="white-space:pre-wrap;overflow-wrap:anywhere">${escX(x.details)}</div>`);
            return rows.join('');
          };
          const detBtn='<button type="button" id="inbox-det-btn" style="background:#fff;color:#2563eb;border:1.5px solid #2563eb;padding:9px 18px;border-radius:8px;font-weight:700;cursor:pointer">View details</button>';
          const wire=(x)=>{
            const cb=document.getElementById('inbox-copy');
            if(cb) cb.onclick=()=>{ copyText(x.code,'Code copied'); cb.textContent='✓ Copied'; setTimeout(()=>{ cb.textContent='Copy Code'; },1500); };
            const db=document.getElementById('inbox-det-btn');
            if(db) db.onclick=()=>{ const p=document.getElementById('inbox-det'); const open=p.style.display!=='none'; p.style.display=open?'none':'block'; db.textContent=open?'View details':'Hide details'; };
          };
          if(d && d.ok && d.code){
            const rows=detRows(d);
            out.innerHTML=`<div class="alert green" style="text-align:left">
              <div style="font-size:2rem;font-weight:800;letter-spacing:2px;line-height:1.15">${escX(d.code)}</div>
              ${d.from?`<div style="margin-top:6px;font-weight:600;overflow-wrap:anywhere">From: ${escX(d.from)}</div>`:''}
              <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" id="inbox-copy" style="background:#2563eb;color:#fff;border:none;padding:10px 22px;border-radius:8px;font-weight:700;cursor:pointer">Copy Code</button>
                ${rows?detBtn:''}
              </div>
              ${rows?`<div id="inbox-det" style="display:none;margin-top:12px;font-weight:500">${rows}</div>`:''}
            </div>`;
            wire(d);
          } else if(d && d.ok){
            const rows=detRows(d);
            out.innerHTML=`<div class="alert amber" style="text-align:left">${escX(d.message || 'No verification code found in the newest messages.')}
              ${d.from?`<div style="margin-top:6px;font-weight:600;overflow-wrap:anywhere">Latest message from: ${escX(d.from)}</div>`:''}
              ${rows?`<div style="margin-top:10px">${detBtn}</div><div id="inbox-det" style="display:none;margin-top:10px;font-weight:500">${rows}</div>`:''}
            </div>`;
            wire(d);
          } else if(d && d.reason==='format'){
            out.innerHTML='<div class="alert amber">This account line format is not supported by this tool yet — please paste the full line exactly as delivered in your order.</div>';
          } else {
            out.innerHTML='<div class="alert red">This mail could not be read. The account may be expired or the line is invalid — please check the account line and try again.</div>';
          }
        };
        btn.disabled=true; const oldBtn=btn.innerHTML; btn.textContent='Fetching…';
        out.innerHTML='<div class="alert amber">Reading the inbox on the server…</div>';
        try{
          const first = /^graph/i.test(document.getElementById('inbox-mode').value || '') ? 'graph' : 'oauth2';
          const second = first === 'graph' ? 'oauth2' : 'graph';
          const a=await callMode(first);
          if(a && a.ok){
            showResult(a);
          } else {
            const b=await callMode(second);
            showResult(b && b.ok ? b : a);
          }
        }catch(e){
          out.innerHTML='<div class="alert red">Could not reach the mail server. Check your connection and try again.</div>';
        }
        btn.disabled=false; btn.innerHTML=oldBtn;
      };
      hideLoading();
    })();
  }
}

if(PAGE==='transactions'){
  if(requireAuth()){
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadUserData()]);
      renderChrome('transactions.html');
      const dep=S.transactions.filter(t=>t.type==='Deposit').reduce((a,t)=>a+t.amount,0);
      const pur=S.transactions.filter(t=>t.type==='Purchase').reduce((a,t)=>a+Math.abs(t.amount),0);
      const ref=S.transactions.filter(t=>t.type==='Refund').reduce((a,t)=>a+t.amount,0);
      document.getElementById('tx-dep').textContent=fmt(dep);
      document.getElementById('tx-pur').textContent=fmt(pur);
      document.getElementById('tx-ref').textContent=fmt(ref);
      const PER=30;
      let page=1, applied={ty:'',from:'',to:''};
      const chkSvg='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="m8.2 12.4 2.6 2.6 5-5.6"/></svg>';
      const pill=t=>{ const cls=t.status==='Completed'?'green':(t.status==='Pending')?'amber':(t.status==='Failed')?'red':'grey'; return `<span class="badge ${cls}">${t.status==='Completed'?chkSvg:''}${t.status}</span>`; };
      const dtStr=iso=>{ const d=new Date(iso); return todayStr(d) + ', ' + d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false}); };
      function filtered(){
        return S.transactions.filter(t=>{
          if(applied.ty && t.type!==applied.ty) return false;
          const day=(t.date||'').slice(0,10);
          if(applied.from && day<applied.from) return false;
          if(applied.to && day>applied.to) return false;
          return true;
        });
      }
      function draw(){
        const list=filtered();
        const pages=Math.max(1,Math.ceil(list.length/PER));
        if(page>pages) page=pages;
        const rows=list.slice((page-1)*PER, page*PER);
        document.getElementById('tx-rows').innerHTML=rows.map(t=>{
          const credit=t.amount>=0;
          return `<tr><td class="tx-id">${t.id}</td><td>${t.type}</td><td class="tx-desc" title="${String(t.desc||'').replace(/"/g,'&quot;')}">${t.desc||'—'}</td><td class="tx-method">${t.method||'—'}</td><td class="tx-amount ${credit?'credit':''}">${credit?'+':'−'}${fmt(Math.abs(t.amount))}</td><td>${pill(t)}</td><td class="tx-date">${dtStr(t.date)}</td></tr>`;
        }).join('');
        const empty=list.length===0;
        document.getElementById('tx-empty').style.display=empty?'block':'none';
        document.querySelector('.ord-table-wrap').style.display=empty?'none':'';
        document.getElementById('tx-pager').style.display=empty?'none':'flex';
        document.getElementById('tx-page-info').textContent='Page '+page+' of '+pages+' · '+list.length+' record(s)';
        const nums=new Set([1,pages,page-1,page,page+1]); const arr=[...nums].filter(n=>n>=1&&n<=pages).sort((a,b)=>a-b);
        let btns=''; let prev=0;
        if(page>1) btns+='<button class="pg-btn pg-nav" data-pg="'+(page-1)+'">Previous page</button>';
        arr.forEach(n=>{ if(prev&&n-prev>1) btns+='<span class="pg-dots">…</span>'; btns+=`<button class="pg-btn ${n===page?'active':''}" data-pg="${n}">${n}</button>`; prev=n; });
        if(page<pages) btns+='<button class="pg-btn pg-nav" data-pg="'+(page+1)+'">Next page</button>';
        document.getElementById('tx-pager-btns').innerHTML=btns;
        document.querySelectorAll('[data-pg]').forEach(b=>b.onclick=()=>{ page=+b.dataset.pg; draw(); });
      }
      document.getElementById('tx-filter').onclick=()=>{ applied={ ty:document.getElementById('tx-type').value, from:document.getElementById('tx-from').value, to:document.getElementById('tx-to').value }; page=1; draw(); };
      document.getElementById('tx-reset').onclick=()=>{ document.getElementById('tx-type').value=''; document.getElementById('tx-from').value=''; document.getElementById('tx-to').value=''; applied={ty:'',from:'',to:''}; page=1; draw(); };
      draw();
      document.getElementById('tx-export').onclick=()=>{
        const csv='#,TYPE,DESCRIPTION,METHOD,AMOUNT,STATUS,DATE\n'+S.transactions.map(t=>[t.id,t.type,'"'+String(t.desc||'').replace(/"/g,'""')+'"',t.method||'',Number(t.amount).toFixed(2),t.status,dtStr(t.date)].join(',')).join('\n');
        const d=new Date(); const fn='transactions-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'.csv';
        download(fn, csv, 'text/csv'); toast(fn+' downloaded');
      };
      hideLoading();
    })();
  }
}

if(PAGE==='profile'){
  if(requireAuth()){
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadUserData()]);
      renderChrome('');
      const totalSpent=S.orders.reduce((a,o)=>a+o.total,0), totalDep=S.deposits.filter(d=>d.status==='Approved').reduce((a,d)=>a+d.amount,0);
      const owned=S.orders.reduce((a,o)=>a+o.items.length,0);
      const coins=Number(S.coins)||0;
      const set=(id,v)=>{ document.getElementById(id).textContent=v; };
      set('pf-s-balance',fmt(S.balance)); set('pf-s-orders',S.orders.length); set('pf-s-spent',fmt(totalSpent)); set('pf-s-coins',coins.toFixed(2));
      set('pf-email',S.user.email); set('pf-since','Member since '+String(S.memberSince).replace('Sept','Sep'));
      set('pf-r-balance',fmt(S.balance)); set('pf-r-coins',coins.toFixed(2));
      set('pf-a-orders',S.orders.length); set('pf-a-spent',fmt(totalSpent)); set('pf-a-dep',fmt(totalDep));
      set('pf-a-owned',owned.toLocaleString('en-US')); set('pf-a-tx',S.transactions.length);
      document.getElementById('pf-pass-form').addEventListener('submit',async e=>{
        e.preventDefault();
        const n=document.getElementById('pf-new').value, c=document.getElementById('pf-conf').value;
        if(n.length<6){ toast('Password must be at least 6 characters'); return; }
        if(n!==c){ toast('New passwords do not match'); return; }
        const tok=await ensureToken();
        if(!tok){ toast('Please sign in again'); return; }
        const res=await authReq('user', { password:n }, tok, 'PUT');
        if(res.ok){ toast('Password updated'); e.target.reset(); }
        else toast('Could not update the password — please sign in again');
      });
      function drawApi(){
        const body=document.getElementById('pf-api-body');
        if(S.apiKey){
          body.innerHTML=`<p class="pf-api-desc">Use this key to access the REST endpoints.</p><div class="pf-key-row"><input id="pf-apikey" readonly value="${S.apiKey}"><button class="pf-key-copy" id="pf-copykey">Copy</button></div>`;
          document.getElementById('pf-copykey').onclick=()=>copyText(S.apiKey,'API key copied');
        } else {
          body.innerHTML='<p class="pf-api-desc">No API key yet. Generate one to use the REST endpoints.</p>';
        }
      }
      drawApi();
      document.getElementById('pf-genkey').onclick=()=>{ S.apiKey='<redacted>'+Math.random().toString(16).slice(2,10)+Math.random().toString(16).slice(2,6); save(); drawApi(); toast('New API key generated (demo)'); };
      hideLoading();
    })();
  }
}

if(PAGE==='admin'){
  {
    (async()=>{
      showLoading();
      await Promise.all([loadSettings(), loadCatalogue(), loadMethods()]);
      renderAdminChrome();
      document.title = 'Admin Panel · ' + SITE_NAME;
      const esc = s => String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
      let ADM = { orders:[], deposits:[], users:[] };
      async function loadAdminData(){
        const [o, d, u] = await Promise.all([
          sbList('orders', 'select=*&order=created_at.desc'),
          sbList('deposits', 'select=*&order=created_at.desc'),
          sbList('app_users', 'select=*&order=created_at.asc')
        ]);
        ADM.orders = o.map(mapOrder);
        ADM.deposits = d;
        ADM.users = u;
      }
      await loadAdminData();
      const secs=['dashboard','categories','products','stock','orders','deposits','methods','users','settings'];
      document.querySelectorAll('#adm-tabs .tab').forEach(t=>t.onclick=()=>{
        document.querySelectorAll('#adm-tabs .tab').forEach(x=>x.classList.remove('active')); t.classList.add('active');
        secs.forEach(s=>document.getElementById('sec-'+s).classList.toggle('active', s===t.dataset.sec));
      });
      /* ----- dashboard ----- */
      function renderAdminStats(){
        const revenue=ADM.orders.reduce((a,o)=>a+o.total,0);
        const stock=PRODS.reduce((a,p)=>a+(p.stock||0),0);
        document.getElementById('adm-stats').innerHTML=[['Products',PRODS.length],['Categories',CATS.length],['Orders',ADM.orders.length],['Users',ADM.users.length],['Total Stock',stock.toLocaleString()],['Revenue',fmt(revenue)]].map(x=>`<div class="stat-card"><div class="num">${x[1]}</div><div class="lbl">${x[0]}</div></div>`).join('');
      }
      /* ----- categories ----- */
      function renderCats(){
        document.getElementById('ac-list').innerHTML = CATS.map((c,i)=>`<tr><td>${i+1}</td><td><b>${esc(c.name)}</b><br><span class="muted small">${esc(c.slug)}</span></td><td>${PRODS.filter(p=>p.cat===c.slug).length}</td><td style="white-space:nowrap"><button class="mini-btn" data-cup="${i}">↑ Up</button> <button class="mini-btn" data-cdown="${i}">↓ Down</button> <button class="mini-btn" data-crename="${i}">Rename</button> <button class="mini-btn danger" data-cdel="${i}">Delete</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No categories yet.</td></tr>';
        document.querySelectorAll('[data-cup]').forEach(b=>b.onclick=async()=>{ const i=+b.dataset.cup; if(i>0){ const a=CATS[i], c=CATS[i-1]; const s=a.sort; a.sort=c.sort; c.sort=s; await Promise.all([ sbPatch('categories','id=eq.'+enc(a.id),{sort:a.sort}), sbPatch('categories','id=eq.'+enc(c.id),{sort:c.sort}) ]); CATS.sort((x,y)=>(x.sort||0)-(y.sort||0)); renderCats(); toast('Category order updated'); } });
        document.querySelectorAll('[data-cdown]').forEach(b=>b.onclick=async()=>{ const i=+b.dataset.cdown; if(i<CATS.length-1){ const a=CATS[i], c=CATS[i+1]; const s=a.sort; a.sort=c.sort; c.sort=s; await Promise.all([ sbPatch('categories','id=eq.'+enc(a.id),{sort:a.sort}), sbPatch('categories','id=eq.'+enc(c.id),{sort:c.sort}) ]); CATS.sort((x,y)=>(x.sort||0)-(y.sort||0)); renderCats(); toast('Category order updated'); } });
        document.querySelectorAll('[data-crename]').forEach(b=>b.onclick=async()=>{ const i=+b.dataset.crename; const n=prompt('Category name:', CATS[i].name); if(n&&n.trim()){ await sbPatch('categories','id=eq.'+enc(CATS[i].id),{name:n.trim()}); CATS[i].name=n.trim(); renderCats(); fillProductCats(); toast('Category renamed'); } });
        document.querySelectorAll('[data-cdel]').forEach(b=>b.onclick=async()=>{ const i=+b.dataset.cdel; const cnt=PRODS.filter(p=>p.cat===CATS[i].slug).length; if(confirm('Delete category "'+CATS[i].name+'"? '+cnt+' product(s) keep the old category slug and will no longer appear under a category pill.')){ await sbDelete('categories','id=eq.'+enc(CATS[i].id)); CATS.splice(i,1); renderCats(); fillProductCats(); renderAdminStats(); toast('Category deleted'); } });
      }
      document.getElementById('ac-add').onclick=async()=>{
        const inp=document.getElementById('ac-name'), n=inp.value.trim(); if(!n){ toast('Type a category name first'); return; }
        let slug=slugify(n);
        if(CATS.find(c=>c.slug===slug)) slug=slug+'-'+Math.floor(Math.random()*900+100);
        const sort=CATS.reduce((a,c)=>Math.max(a,Number(c.sort)||0),0)+1;
        const ins=await sbInsert('categories', { name:n, slug:slug, sort:sort });
        if(ins && ins[0]) CATS.push({ id:ins[0].id, name:ins[0].name, slug:ins[0].slug, sort:ins[0].sort });
        inp.value=''; renderCats(); fillProductCats(); renderAdminStats(); toast('Category added');
      };
      /* ----- products ----- */
      function fillProductCats(){
        const opts=CATS.map(c=>`<option value="${c.slug}">${esc(c.name)}</option>`).join('');
        const apc=document.getElementById('ap-cat'); apc.innerHTML=opts;
        const f=document.getElementById('ap-filter'); const cur=f.value; f.innerHTML='<option value="">All categories</option>'+opts; f.value=cur;
        const sp=document.getElementById('as-product'); const curS=sp.value; sp.innerHTML=PRODS.map(p=>`<option value="${p.id}">${esc(p.name)} — stock ${p.stock}</option>`).join(''); if(curS&&byId(curS)) sp.value=curS;
      }
      function renderProducts(){
        const f=document.getElementById('ap-filter').value;
        const list=PRODS.filter(p=>!f||p.cat===f);
        document.getElementById('ap-list').innerHTML = list.map(p=>`<tr><td><b>${esc(p.name)}</b><br><span class="muted small">${esc(p.domain||'')}</span></td><td>${esc(catName(p.cat))}</td><td>${fmt(p.price)}</td><td>${Number(p.stock).toLocaleString()}${p.stockLines&&p.stockLines.length?'<br><span class="muted small">'+p.stockLines.length+' stock lines loaded</span>':''}</td><td>${p.preorder?'<span class="badge amber">Pre-order</span>':'<span class="badge green">Instant</span>'}</td><td style="white-space:nowrap"><button class="mini-btn" data-pedit="${p.id}">Edit</button> <button class="mini-btn danger" data-pdel="${p.id}">Delete</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">No products in this view.</td></tr>';
        document.querySelectorAll('[data-pedit]').forEach(b=>b.onclick=()=>editProduct(b.dataset.pedit));
        document.querySelectorAll('[data-pdel]').forEach(b=>b.onclick=async()=>{ const p=byId(b.dataset.pdel); if(p&&confirm('Delete product "'+p.name+'"?')){ await sbDelete('products','id=eq.'+enc(p.id)); await loadCatalogue(); renderProducts(); fillProductCats(); renderAdminStats(); toast('Product deleted'); } });
      }
      function editProduct(id){
        const p=byId(id); if(!p) return;
        document.getElementById('ap-id').value=p.id;
        document.getElementById('ap-name').value=p.name;
        document.getElementById('ap-cat').value=p.cat;
        document.getElementById('ap-price').value=p.price;
        document.getElementById('ap-domain').value=p.domain||'';
        document.getElementById('ap-delivery').value=p.preorder?'preorder':'instant';
        document.getElementById('ap-stock').value=p.stock;
        document.getElementById('ap-save').textContent='Update Product';
        document.getElementById('ap-form-title').textContent='Edit Product — '+p.name;
        document.getElementById('sec-products').scrollIntoView({behavior:'smooth'});
      }
      function resetProductForm(){
        document.getElementById('ap-id').value=''; document.getElementById('ap-name').value=''; document.getElementById('ap-domain').value='';
        document.getElementById('ap-price').value=''; document.getElementById('ap-stock').value='0'; document.getElementById('ap-delivery').value='instant';
        document.getElementById('ap-save').textContent='Add Product'; document.getElementById('ap-form-title').textContent='Add / Edit Product';
      }
      document.getElementById('ap-cancel').onclick=resetProductForm;
      document.getElementById('ap-filter').addEventListener('change',renderProducts);
      document.getElementById('ap-save').onclick=async()=>{
        const id=document.getElementById('ap-id').value, name=document.getElementById('ap-name').value.trim(), cat=document.getElementById('ap-cat').value,
              price=parseFloat(document.getElementById('ap-price').value), domain=document.getElementById('ap-domain').value.trim(),
              preorder=document.getElementById('ap-delivery').value==='preorder', stockN=Math.max(0,parseInt(document.getElementById('ap-stock').value)||0);
        if(!name||isNaN(price)){ toast('Product name and a valid price are required'); return; }
        if(!cat){ toast('Add a category first'); return; }
        if(id){ const p=byId(id); if(!p) return;
          await sbPatch('products','id=eq.'+enc(id), { name:name, category_slug:cat, price:price, domain:domain, preorder:preorder, delivery:preorder?'Pre-order':'Instant', stock_count:(p.stockLines&&p.stockLines.length)?p.stockLines.length:stockN });
        } else {
          await sbInsert('products', { category_slug:cat, name:name, price:price, domain:domain, delivery:preorder?'Pre-order':'Instant', preorder:preorder, bullets:[], features:[], stock_lines:[], stock_count:stockN });
        }
        await loadCatalogue(); resetProductForm(); renderProducts(); fillProductCats(); renderStockInfo(); renderAdminStats(); toast('Product saved');
      };
      /* ----- stock ----- */
      function renderStockInfo(){
        const p=byId(document.getElementById('as-product').value), info=document.getElementById('as-info');
        if(!p){ info.textContent='No product selected.'; return; }
        info.innerHTML=`<b>${esc(p.name)}</b> — displayed stock: <b>${p.stock}</b> · loaded stock lines: <b>${(p.stockLines||[]).length}</b>. When lines are loaded, buying delivers the top lines first and the stock count follows the remaining lines.`;
      }
      document.getElementById('as-product').addEventListener('change',renderStockInfo);
      document.getElementById('as-save').onclick=async()=>{
        const p=byId(document.getElementById('as-product').value); if(!p) return;
        const lines=document.getElementById('as-lines').value.split('\n').map(x=>x.trim()).filter(Boolean);
        await sbPatch('products','id=eq.'+enc(p.id), { stock_lines:lines, stock_count:lines.length });
        document.getElementById('as-lines').value='';
        await loadCatalogue(); renderProducts(); fillProductCats(); renderStockInfo(); renderAdminStats();
        toast(lines.length+' stock line(s) saved for '+p.name);
      };
      document.getElementById('as-clear').onclick=async()=>{
        const p=byId(document.getElementById('as-product').value); if(!p) return;
        if(confirm('Clear the loaded stock lines for "'+p.name+'"? The stock count stays as it is; new buys will generate demo items again.')){ await sbPatch('products','id=eq.'+enc(p.id), { stock_lines:[] }); await loadCatalogue(); renderProducts(); fillProductCats(); renderStockInfo(); toast('Stock lines cleared'); }
      };
      /* ----- orders ----- */
      function renderAdminOrders(){
        document.getElementById('ao-list').innerHTML = ADM.orders.map(o=>`<tr><td><a href="order.html?id=${o.id}">#${o.id}</a></td><td>${esc(o.name)}<br><span class="muted small">${esc(o.email||'')}</span></td><td>${o.qty}</td><td>${fmt(o.total)}</td><td>${todayStr(new Date(o.date))}</td><td><select data-ostatus="${o.id}" style="width:auto;padding:.3rem .5rem">${['Completed','Pending','Refunded','Cancelled'].map(s=>`<option ${o.status===s?'selected':''}>${s}</option>`).join('')}</select></td><td><button class="mini-btn" data-oview="${o.id}">View items (${o.items.length})</button></td></tr><tr id="ao-items-${o.id}" style="display:none"><td colspan="7"><textarea class="codebox" readonly style="min-height:90px">${esc(o.items.join('\n'))}</textarea></td></tr>`).join('') || '<tr><td colspan="7" class="muted">No orders yet.</td></tr>';
        document.querySelectorAll('[data-ostatus]').forEach(sel=>sel.onchange=async()=>{ const o=ADM.orders.find(x=>String(x.id)===String(sel.dataset.ostatus)); if(o){ await sbPatch('orders','id=eq.'+enc(o.id),{status:sel.value}); o.status=sel.value; toast('Order #'+o.id+' marked '+o.status); } });
        document.querySelectorAll('[data-oview]').forEach(b=>b.onclick=()=>{ const r=document.getElementById('ao-items-'+b.dataset.oview); if(r) r.style.display = r.style.display==='none' ? '' : 'none'; });
      }
      /* ----- deposits ----- */
      function renderAdminDeposits(){
        document.getElementById('ad-list').innerHTML = ADM.deposits.map(d=>`<tr><td>#${d.id}</td><td>${fmt(d.amount)}</td><td>${esc(d.method)}<br><span class="muted small">${esc(d.email||'')}</span></td><td>${esc(d.trx_id)}</td><td><span class="badge ${d.status==='Approved'?'green':d.status==='Rejected'?'red':'amber'}">${d.status}</span></td><td>${todayStr(new Date(d.created_at))}</td><td style="white-space:nowrap"><button class="mini-btn" data-dapp="${d.id}" ${d.status==='Approved'?'disabled':''}>Approve</button> <button class="mini-btn danger" data-drej="${d.id}" ${d.status==='Rejected'?'disabled':''}>Reject</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">No deposit requests.</td></tr>';
        document.querySelectorAll('[data-dapp]').forEach(b=>b.onclick=async()=>{ const d=ADM.deposits.find(x=>String(x.id)===String(b.dataset.dapp)); if(!d||d.status==='Approved') return;
          const amt=Math.round(Number(d.amount)*100)/100;
          await sbPatch('deposits','id=eq.'+enc(d.id),{status:'Approved'});
          const u=await fetchUserRow(d.email); const bal=u?(Number(u.balance)||0):0; const nb=Math.round((bal+amt)*100)/100;
          await sbPatch('app_users','email=eq.'+enc(d.email),{balance:nb});
          await sbInsert('transactions',{ email:d.email, type:'Deposit', description:'Deposit via '+d.method+' (approved in admin)', method:d.method, amount:amt, status:'Completed' });
          if(S.user && S.user.email===d.email){ S.balance=nb; renderAdminChrome(); }
          d.status='Approved'; renderAdminDeposits(); toast('Deposit #'+d.id+' approved — wallet credited '+fmt(amt)); });
        document.querySelectorAll('[data-drej]').forEach(b=>b.onclick=async()=>{ const d=ADM.deposits.find(x=>String(x.id)===String(b.dataset.drej)); if(!d||d.status==='Rejected') return;
          const amt=Math.round(Number(d.amount)*100)/100;
          if(d.status==='Approved'){
            const u=await fetchUserRow(d.email); const bal=u?(Number(u.balance)||0):0; const nb=Math.round((bal-amt)*100)/100;
            await sbPatch('app_users','email=eq.'+enc(d.email),{balance:nb});
            await sbInsert('transactions',{ email:d.email, type:'Deposit', description:'Deposit #'+d.id+' rejected — reversal', method:d.method, amount:-amt, status:'Completed' });
            if(S.user && S.user.email===d.email){ S.balance=nb; renderAdminChrome(); }
          }
          await sbPatch('deposits','id=eq.'+enc(d.id),{status:'Rejected'});
          d.status='Rejected'; renderAdminDeposits(); toast('Deposit #'+d.id+' rejected'); });
      }
      /* ----- payment methods ----- */
      function resetMethodForm(){ document.getElementById('am-key').value=''; document.getElementById('am-name').value=''; document.getElementById('am-number').value=''; document.getElementById('am-min').value=''; document.getElementById('am-logo').value=''; document.getElementById('am-save').textContent='Add Method'; }
      function renderMethods(){
        document.getElementById('am-list').innerHTML = METHS.map(m=>`<tr><td>${m.logo?`<img src="${esc(m.logo)}" alt="" style="height:24px;vertical-align:middle;margin-right:.4rem">`:''}<b>${esc(m.name)}</b></td><td>${esc(m.gwNumber)}</td><td>${fmt(m.min)}</td><td style="white-space:nowrap"><button class="mini-btn" data-medit="${m.key}">Edit</button> <button class="mini-btn danger" data-mdel="${m.key}">Delete</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No payment methods.</td></tr>';
        document.querySelectorAll('[data-medit]').forEach(b=>b.onclick=()=>{ const m=METHS.find(x=>x.key===b.dataset.medit); if(!m) return; document.getElementById('am-key').value=m.key; document.getElementById('am-name').value=m.name; document.getElementById('am-number').value=m.gwNumber; document.getElementById('am-min').value=m.min; document.getElementById('am-logo').value=m.logo||''; document.getElementById('am-save').textContent='Update Method'; });
        document.querySelectorAll('[data-mdel]').forEach(b=>b.onclick=async()=>{ const m=METHS.find(x=>x.key===b.dataset.mdel); if(m&&confirm('Delete payment method "'+m.name+'"? It will disappear from the Deposit page.')){ await sbDelete('payment_methods','key=eq.'+enc(m.key)); await loadMethods(); renderMethods(); toast('Payment method deleted'); } });
      }
      document.getElementById('am-cancel').onclick=resetMethodForm;
      document.getElementById('am-save').onclick=async()=>{
        const name=document.getElementById('am-name').value.trim(), number=document.getElementById('am-number').value.trim(),
              min=parseFloat(document.getElementById('am-min').value), logo=document.getElementById('am-logo').value.trim(), key=document.getElementById('am-key').value;
        if(!name||!number||!(min>0)){ toast('Fill method name, number and a valid minimum'); return; }
        if(key){ await sbPatch('payment_methods','key=eq.'+enc(key), { name:name, number:number, min_amount:min, logo_url:logo || null }); }
        else { let k=slugify(name); if(METHS.find(x=>x.key===k)) k=k+'-'+Math.floor(Math.random()*900+100);
          const sort=METHS.reduce((a,m)=>Math.max(a,Number(m.sort)||0),0)+1;
          await sbInsert('payment_methods', { key:k, name:name, number:number, min_amount:min, logo_url:logo || null, gateway:name, sort:sort }); }
        await loadMethods(); resetMethodForm(); renderMethods(); toast('Payment method saved');
      };
      /* ----- users ----- */
      function renderUsers(){
        document.getElementById('au-list').innerHTML = ADM.users.map((u,i)=>`<tr><td><b>${esc(u.email)}</b>${S.user&&u.email===S.user.email?' <span class="badge blue">you</span>':''}</td><td>${esc(monthYear(u.created_at))}</td><td><b>${fmt(u.balance)}</b></td><td style="white-space:nowrap"><input type="number" step="any" placeholder="± amount" style="width:120px" data-uinput="${i}"> <button class="mini-btn" data-uadj="${i}">Apply</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No users.</td></tr>';
        document.querySelectorAll('[data-uadj]').forEach(b=>b.onclick=async()=>{ const i=+b.dataset.uadj; const inp=document.querySelector('[data-uinput="'+i+'"]'); const d=parseFloat(inp&&inp.value)||0; if(!d){ toast('Enter a +/− amount first'); return; } const u=ADM.users[i]; const nb=Math.round(((Number(u.balance)||0)+d)*100)/100; await sbPatch('app_users','email=eq.'+enc(u.email),{balance:nb}); u.balance=nb; if(S.user&&u.email===S.user.email){ S.balance=nb; renderAdminChrome(); } renderUsers(); renderAdminStats(); toast('Balance updated for '+u.email); });
      }
      /* ----- settings ----- */
      function fillSettings(){ document.getElementById('set-name').value=SETTINGS.site_name||''; document.getElementById('set-tg').value=SETTINGS.support_telegram||''; document.getElementById('set-banner').value=SETTINGS.banner_title||''; document.getElementById('set-bannersub').value=SETTINGS.banner_small||''; sbOne('private_settings','key=eq.admin_pass&select=*').then(r=>{ const f=document.getElementById('set-pass'); if(f) f.value = r ? (r.value||'') : ''; }); }
      document.getElementById('set-save').onclick=async()=>{
        const body={
          site_name: document.getElementById('set-name').value.trim() || SETTINGS.site_name,
          support_telegram: document.getElementById('set-tg').value.trim(),
          banner_title: document.getElementById('set-banner').value,
          banner_small: document.getElementById('set-bannersub').value
        };
        await sbPatch('settings', 'id=eq.1', body);
        const newPass=document.getElementById('set-pass').value.trim();
        if(newPass) await sbReq('private_settings', { method:'POST', body:{ key:'admin_pass', value:newPass }, headers:{ 'Prefer':'resolution=merge-duplicates' } });
        SETTINGS = Object.assign({}, SETTINGS, body);
        applySettings(); renderAdminChrome(); document.title='Admin Panel · '+SITE_NAME; toast('Settings saved — storefront updated');
      };
      /* ----- password gate ----- */
      let admUnlocked=false;
      function unlockAdmin(){
        if(admUnlocked) return; admUnlocked=true;
        document.getElementById('adm-gate').style.display='none';
        document.getElementById('adm-wrap').style.display='';
        renderAdminStats(); renderCats(); fillProductCats(); renderProducts(); renderStockInfo(); renderAdminOrders(); renderAdminDeposits(); renderMethods(); renderUsers(); fillSettings();
        hideLoading();
      }
      {
        hideLoading();
        const passInp=document.getElementById('adm-pass'), passErr=document.getElementById('adm-pass-err');
        const tryEnter=async()=>{
          const pw=passInp.value;
          if(!pw){ passErr.style.display=''; return; }
          try{
            const r=await fetch(SB_URL + '/functions/v1/admin-api', { method:'POST', headers: SB_H, body: JSON.stringify({ action:'login', password: pw }) });
            const d=r.ok ? await r.json() : null;
            if(d && d.token){ ADM_TOKEN=d.token; passErr.style.display='none'; unlockAdmin(); }
            else { passErr.style.display=''; passInp.value=''; passInp.focus(); }
          }catch(e){ passErr.style.display=''; }
        };
        document.getElementById('adm-enter').onclick=tryEnter;
        passInp.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); tryEnter(); } });
        passInp.focus();
      }
    })();
  }
}

if(PAGE==='static'){
  (async()=>{
    showLoading();
    await loadSettings();
    if(S.user){ await loadUserData(); renderChrome(''); }
    else guestChrome();
    hideLoading();
  })();
}
