import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogLinks,productLinks} from './engine.mjs';
import {parsePage} from './core.mjs';
import {createCatalogWorker} from './catalog-worker.mjs';
import {memoryBucket} from './test-bucket.mjs';

test('realistic Spanish and Chinese category URLs are discoverable without admitting service links',()=>{
 for(const [root,category] of [['https://www.bershka.com','/es/mujer/ropa/tops-y-bodies-n3881.html'],['https://www.zara.cn','/cn/zh/woman-dresses-l1066.html']]){
  const links=catalogLinks(`<a href="${category}">Clothes</a><a href="/es/gift-card-n999.html">Gift card</a><a href="https://foreign.example.com/woman-new-l100.html">Foreign</a>`,root,{url:root});
  assert.deepEqual(links,[root+category]);
 }
});
test('product metadata thumbnails are upgraded only using matching real page image assets',()=>{
 const html='<script type="application/ld+json">{"@type":"Product","name":"Jeans","image":"https://images.example.com/style_small.jpg"}</script><img src="https://images.example.com/unrelated.jpg" width="5000"><img src="https://images.example.com/style.jpg?width=1200" width="1200"><img src="https://images.example.com/style.jpg?width=160" width="160">';
 assert.equal(parsePage(html,'https://brand.example.com/products/jeans').image,'https://images.example.com/style.jpg?width=1200');
});
test('one enqueue continues past a blocked brand, collects healthy products and labels zero-image outcomes',async()=>{
 const bucket=memoryBucket();await bucket.put('brand-list-policy.json',JSON.stringify({clearedAt:'2000-01-01'}));
 const brands=[{id:'blocked',name:'A blocked',url:'https://blocked-fashion.com'},{id:'healthy',name:'B healthy',url:'https://healthy-fashion.com'},{id:'empty',name:'C empty',url:'https://empty-fashion.com'}].map(b=>({...b,enabled:true,groups:['女装'],updatedAt:'2026-11-20'}));
 for(const brand of brands)await bucket.put('brands/'+brand.id+'.json',JSON.stringify(brand));
 const worker=createCatalogWorker(bucket,{session:{manual:false},intervalMs:0,verify:async()=>{},readHtml:async url=>({url,html:url.includes('healthy')?'<a href="/products/top">Top</a>':'<html>No products</html>'}),scrollCatalog:async(url,onPage)=>{if(url.includes('blocked'))throw Error('需要人工验证');await onPage(url.includes('healthy')?'<a href="/products/top">Top</a>':'<html>No products</html>',url)},readProduct:async url=>({url,html:'<script type="application/ld+json">{"@type":"Product","name":"Ribbed top","image":"https://images.example.com/top.jpg"}</script>'})});
 const response=await worker.request(new Request('http://127.0.0.1:4175/api/catalog',{method:'POST',headers:{Origin:'http://127.0.0.1:4175','Content-Type':'application/json'},body:JSON.stringify({all:true})}));
 assert.equal((await response.json()).selected,3);
 for(let i=0;i<8;i++)await worker.runOnce();
 const states=await (await worker.request(new Request('http://127.0.0.1:4175/api/catalog'))).json();
 assert.equal(states.find(s=>s.id==='blocked').status,'waiting_access');
 assert.equal(states.find(s=>s.id==='empty').status,'needs_attention');
 assert.equal(states.find(s=>s.id==='healthy').products,1);
 assert.equal(states.find(s=>s.id==='healthy').status,'completed');
 assert.ok((await worker.items(brands[1]))[0].image);
});
