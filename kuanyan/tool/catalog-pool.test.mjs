import test from 'node:test';import assert from 'node:assert/strict';
import {createCatalogWorker} from './catalog-worker.mjs';import {catalogCards} from './engine.mjs';import {memoryBucket} from './test-bucket.mjs';
const request=body=>new Request('http://127.0.0.1:4175/api/catalog',{method:'POST',headers:{Origin:'http://127.0.0.1:4175','Content-Type':'application/json'},body:JSON.stringify(body)});
async function brandsBucket(brands){const bucket=memoryBucket();await bucket.put('brand-list-policy.json',JSON.stringify({clearedAt:'2000-01-01'}));for(const b of brands)await bucket.put('brands/'+b.id+'.json',JSON.stringify({...b,groups:['女装'],enabled:true,updatedAt:'2026-11-20'}));return bucket}
test('category cards retain real product images and provenance without inventing details',()=>{
 const html='<a href="/products/ribbed-top?tracking=1"><img src="https://images.example.com/top.jpg?width=800" alt="Ribbed camisole"></a><a href="/collections/women"><img src="https://images.example.com/banner.jpg" alt="Women"></a><a href="https://foreign.example.com/products/dress"><img src="https://images.example.com/dress.jpg" alt="Dress"></a>';
 const cards=catalogCards(html,'https://fashion-example.com/collections/women',{url:'https://fashion-example.com',name:'Fashion'});
 assert.equal(cards.length,1);assert.equal(cards[0].url,'https://fashion-example.com/products/ribbed-top');assert.equal(cards[0].detailsPending,true);assert.equal(cards[0].material,'');assert.equal(cards[0].sourcePage,'https://fashion-example.com/collections/women');
});
test('two different hosts can progress while one host remains serial and enqueue stays responsive',async()=>{
 const brands=[{id:'a',name:'A',url:'https://first-fashion.com/a'},{id:'b',name:'B',url:'https://first-fashion.com/b'},{id:'c',name:'C',url:'https://second-fashion.com'}];const bucket=await brandsBucket(brands),releases=[],hosts=[];
 const worker=createCatalogWorker(bucket,{concurrency:2,intervalMs:0,session:{manual:false},verify:async()=>{},readHtml:async url=>{hosts.push(new URL(url).hostname);await new Promise(r=>releases.push(r));return {url,html:'<a href="/products/top"><img src="https://images.example.com/top.jpg" alt="Ribbed top"></a>'}},scrollCatalog:async()=>{}});
 await worker.request(request({all:true}));const one=worker.runOnce();while(releases.length<1)await new Promise(r=>setTimeout(r,1));const two=worker.runOnce();while(releases.length<2)await new Promise(r=>setTimeout(r,1));await worker.runOnce();
 assert.equal(hosts.length,2);assert.equal(new Set(hosts).size,2);assert.equal((await worker.request(request({all:true}))).status,200);
 releases.forEach(r=>r());await Promise.all([one,two]);const state=await (await worker.request(new Request('http://127.0.0.1:4175/api/catalog'))).json();assert.equal(state.filter(s=>s.products===1).length,2);
});
test('rate limits retain progress and do not retry on every scheduler tick or login completion',async()=>{
 const bucket=await brandsBucket([{id:'limited',name:'Limited',url:'https://limited-fashion.com'}]);let calls=0;const session={manual:false};
 const worker=createCatalogWorker(bucket,{intervalMs:0,session,verify:async()=>{},readHtml:async()=>{calls++;throw Error('官网返回 429')},scrollCatalog:async()=>{throw Error('浏览器页面返回 HTTP 429')}});
 await worker.request(request({all:true}));await worker.runOnce();session.resumedAt=Date.now()+1000;for(let i=0;i<4;i++)await worker.runOnce();await worker.request(request({all:true}));await worker.runOnce();
 assert.equal(calls,1);const rows=await (await worker.request(new Request('http://127.0.0.1:4175/api/catalog'))).json();assert.equal(rows[0].status,'waiting_access');assert.equal(rows[0].pending,1);assert.ok(rows[0].retryAt>Date.now());
});
