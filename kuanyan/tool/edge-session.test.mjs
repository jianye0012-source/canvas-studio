import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {mkdtemp,mkdir} from 'node:fs/promises';
import {EdgeSession} from './edge-session.mjs';
import {scrollCatalog} from './catalog-scroll.mjs';
import {isRenderedProduct} from './brand-browser.mjs';
import {browserSessionRequest} from './browser-session-api.mjs';
import {memoryBucket} from './test-bucket.mjs';
import {defaults} from './registry.mjs';
import {catalogCards} from './engine.mjs';

const metadata=`<script type="application/ld+json">{"@type":"Product","name":"Ribbed cami","image":"https://images.example.com/cami.jpg"}</script>`;
const show='showProduct();';
const shell=body=>`<!doctype html><html><head><title>Fashion fixture</title><script>window.showProduct=()=>{document.querySelector('#result').innerHTML=${JSON.stringify(metadata).replaceAll('</script>','<\\/script>')}}</script></head><body><div id="result"></div>${body}</body></html>`;

test('persistent Edge handles ordinary popups without subscribing, buying or solving verification',async t=>{
 const parent=path.resolve(import.meta.dirname,'../test-artifacts');await mkdir(parent,{recursive:true});
 const root=await mkdtemp(path.join(parent,'edge-'));
 let session=new EdgeSession(root,{headless:true});
 const server=http.createServer((req,res)=>{
  res.setHeader('Content-Type','text/html; charset=utf-8');
  const route=new URL(req.url,'http://fixture').pathname;
  if(route==='/cookie')res.end(shell(`<div id="cookie-banner" role="dialog"><p>We use cookies</p><button onclick="document.body.dataset.bad='accepted'">Accept all</button><button onclick="this.parentElement.remove();${show}">Reject all</button></div>`));
  else if(route==='/cookie-es')res.end(shell(`<div id="cookie-banner" role="dialog"><p>Usamos cookies</p><button onclick="document.body.dataset.bad='accepted'">Aceptar todas</button><button onclick="this.parentElement.remove();${show}">Rechazar todas</button></div>`));
  else if(route==='/cookie-notice')res.end(shell(`<div role="dialog" id="cookie-notice"><p>Cookie 政策：我们使用 Cookie 来记录地区和语言设置。这是一条说明通知，没有接受全部或拒绝全部的选项，也没有隐私偏好开关。您可以关闭说明后继续查看商品。</p><button onclick="this.parentElement.remove();${show}">关闭</button></div>`));
  else if(route==='/newsletter')res.end(shell(`<div class="newsletter-modal" role="dialog"><p>Subscribe to newsletter, get 10% discount</p><input type="email"><button onclick="document.body.dataset.bad='subscribed'">Sign up</button><button aria-label="Close dialog" onclick="this.parentElement.remove();${show}">×</button></div>`));
  else if(route==='/region')res.end(shell(`<div class="modal" role="dialog"><p>Select country and language</p><select name="country"><option value="CA">Canada</option><option value="US">United States</option><option value="GB">United Kingdom</option></select><select name="language"><option value="fr">French</option><option value="en">English</option></select><button onclick="document.body.dataset.chosen=document.querySelector('[name=country]').value+':'+document.querySelector('[name=language]').value;this.parentElement.remove();${show}">Continue</button></div>`));
  else if(route==='/preferences')res.end(shell(`<div id="cookie-banner" role="dialog"><p>Cookies</p><button onclick="this.parentElement.innerHTML='<p>Cookie preferences</p><button id=necessary>Only necessary cookies</button>';document.querySelector('#necessary').onclick=()=>{document.querySelector('#cookie-banner').remove();${show}}">Cookie settings</button></div>`));
  else if(route==='/product-modal')res.end(shell(`<div class="product-popup" role="dialog"><p>Add to bag. Choose your size</p>${metadata}<button onclick="document.body.dataset.bad='closed-product';this.parentElement.remove()">Close</button><button onclick="document.body.dataset.bad='bought'">Add to bag</button></div>`));
  else if(route==='/shadow')res.end(shell(`<shop-host></shop-host><script>const r=document.querySelector('shop-host').attachShadow({mode:'open'});r.innerHTML='<div class="newsletter-popup" role="dialog"><p>Subscribe to newsletter</p><button id="dismiss">Close</button></div><a href="https://fashion-example.com/products/shadow-top"><image-host></image-host></a>';r.querySelector('image-host').attachShadow({mode:'open'}).innerHTML='<img src="https://images.example.com/shadow.jpg" alt="Ribbed shadow top">';r.querySelector('#dismiss').onclick=()=>{r.querySelector('.newsletter-popup').remove();showProduct()}</script>`));
  else if(route==='/shadow-login')res.end(shell('<shop-host></shop-host><script>document.querySelector("shop-host").attachShadow({mode:"open"}).innerHTML="<input type=password>"</script>'));
  else if(route==='/login')res.end(shell('<div role="dialog"><p>Sign in</p><input type="password"><button>Sign in</button></div>'));
  else if(route==='/challenge')res.end(shell('<iframe src="/captcha" style="width:300px;height:100px"></iframe>'));
  else if(route==='/captcha')res.end('<html><body>Human verification</body></html>');
  else if(route==='/accept-only')res.end(shell('<div id="cookie-banner" role="dialog"><p>Cookie consent</p><button onclick="document.body.dataset.bad=\'accepted\'">Accept all</button></div>'));
  else if(route==='/seed'){res.setHeader('Set-Cookie','fixture_session=fixture-value; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax');res.end(shell(`<script>localStorage.setItem('fixture-local','persisted');${show}</script>`))}
  else if(route==='/session'){res.end(shell((req.headers.cookie||'').includes('fixture_session=fixture-value')?`<script>if(localStorage.getItem('fixture-local')==='persisted'){${show}}</script>`:'No saved session'))}
  else res.end('<html><body>Empty fixture</body></html>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 async function collect(route,extra={}){let html='',actions=[];await scrollCatalog(base+route,value=>{html=value;return false},{session,scroll:false,timeoutMs:30000,minWaitMs:0,acceptHtml:isRenderedProduct,onPopup:a=>actions.push(...a),...extra});return {html,actions}}
 try{
  await t.test('rejects optional cookies and waits for released product content',async()=>{const v=await collect('/cookie');assert.ok(v.actions.includes('已选择必要 Cookie'));assert.match(v.html,/Ribbed cami/);assert.doesNotMatch(v.html,/data-bad=/)});
  await t.test('handles Spanish cookie rejection',async()=>{const v=await collect('/cookie-es');assert.ok(v.actions.includes('已选择必要 Cookie'));assert.doesNotMatch(v.html,/data-bad=/)});
  await t.test('closes an informational Cookie notice without choosing consent',async()=>{const v=await collect('/cookie-notice');assert.ok(v.actions.includes('已关闭 Cookie 说明通知'))});
  await t.test('closes newsletter rather than submitting email',async()=>{const v=await collect('/newsletter');assert.ok(v.actions.includes('已关闭订阅或广告弹窗'));assert.doesNotMatch(v.html,/data-bad=/)});
  await t.test('reads nested web-component images and closes component popups',async()=>{const v=await collect('/shadow');assert.ok(v.actions.includes('已关闭订阅或广告弹窗'));const cards=catalogCards(v.html,'https://fashion-example.com/collections',{url:'https://fashion-example.com',name:'Fixture'});assert.equal(cards.length,1);assert.equal(cards[0].title,'Ribbed shadow top')});
  await t.test('does not overlook login fields inside web components',async()=>{await assert.rejects(collect('/shadow-login'),/需要登录/)});
  await t.test('chooses configured country and English before confirmation',async()=>{const v=await collect('/region');assert.match(v.html,/data-chosen="US:en"/)});
  await t.test('opens consent preferences and chooses necessary cookies',async()=>{const v=await collect('/preferences');assert.ok(v.actions.includes('已打开 Cookie 偏好设置'));assert.ok(v.actions.includes('已选择必要 Cookie'))});
  await t.test('keeps product quick-view and never clicks purchase',async()=>{const v=await collect('/product-modal');assert.equal(v.actions.length,0);assert.doesNotMatch(v.html,/data-bad=/);assert.match(v.html,/product-popup/)});
  await t.test('leaves password entry and security verification to the user',async()=>{await assert.rejects(collect('/login'),/需要登录/);await assert.rejects(collect('/challenge'),/人工安全验证/);assert.ok(session.attention.size>0)});
  await t.test('does not accept all cookies when no safe choice exists',async()=>{await assert.rejects(collect('/accept-only',{timeoutMs:3000}),/等待手动选择/)});
  await t.test('shares cookie and local storage across collection pages',async()=>{await collect('/seed');assert.match((await collect('/session')).html,/Ribbed cami/)});
  await t.test('persists browser data and country preference after browser restart',async()=>{await session.setCountry('GB');await session.close();session=new EdgeSession(root,{headless:true});assert.match((await collect('/session')).html,/Ribbed cami/);assert.equal((await session.status()).country,'GB')});
  await t.test('pauses collection during manual login and resumes without losing session',async()=>{await session.openLogin(base+'/session');assert.equal(session.manual,true);await assert.rejects(collect('/session'),/登录进行中/);await session.resume();assert.equal(session.manual,false);assert.match((await collect('/session')).html,/Ribbed cami/)});
 }finally{await session.close();await new Promise(resolve=>server.close(resolve))}
});

test('browser API validates origin and brand selection without exposing session secrets',async()=>{
 const bucket=memoryBucket();let opened=0;
 const session={status:async()=>({persistent:true,paused:false}),openLogin:async()=>opened++,resume:async()=>{},setCountry:async()=>{}};
 const request=(body,origin='http://127.0.0.1:4175')=>new Request('http://127.0.0.1:4175/api/browser-session',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await browserSessionRequest(request({action:'open'},'https://foreign.example.com'),bucket,session)).status,403);
 assert.equal((await browserSessionRequest(request({action:'open',brandId:'missing',url:'http://127.0.0.1'}),bucket,session)).status,400);
 assert.equal(opened,0);
 let verified=false;
 assert.equal((await browserSessionRequest(request({action:'open',brandId:defaults()[0].id}),bucket,session,async()=>{verified=true})).status,200);
 assert.equal(opened,1);assert.equal(verified,true);
 const response=await browserSessionRequest(new Request('http://127.0.0.1:4175/api/browser-session'),bucket,session);
 assert.deepEqual(await response.json(),{persistent:true,paused:false});
});
