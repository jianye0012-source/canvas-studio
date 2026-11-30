import {catalogLinks,catalogCards,productLinks,readHtml,readWithBrowserFallback} from './engine.mjs';
import {scrollCatalog} from './catalog-scroll.mjs';
import {edgeSession} from './edge-session.mjs';
import {renderBrandPage,isRenderedProduct} from './brand-browser.mjs';
import {parsePage,safeUrl} from './core.mjs';
import {readBrands,assertPublicHost} from './registry.mjs';

const day=86400000;
const key=id=>'catalog-index/'+id+'.json';
export function createCatalogWorker(bucket,options={}){
 const session=options.session||edgeSession,read=options.readHtml||readHtml,scroll=options.scrollCatalog||scrollCatalog,verify=options.verify||assertPublicHost;
 const activeIds=new Set(),activeHosts=new Set();
 const concurrency=Math.max(1,Math.min(3,options.concurrency||2));
 let selecting=false,changing=false;
 let waiting=0;
 async function load(id){
  const row=await bucket.get(key(id));
  return row?row.json():null;
 }
 async function save(job){await bucket.put(key(job.id),JSON.stringify(job))}
 function reset(brand,old){
  return {schema:2,id:brand.id,source:brand.url,pages:[...new Set([brand.url,...Object.values(brand.groupUrls||{}).filter(Boolean)])],products:[],seenPages:[],seenProducts:[],items:old?.source===brand.url?old.items:{},errors:0,lastError:'',finishedAt:0};
 }
 async function tick(){
  if(selecting||waiting||session.manual||activeIds.size>=concurrency)return;
  selecting=true;let ownsSelection=true,activeId,activeHost;
  try{
   const brands=(await readBrands(bucket)).filter(b=>b.enabled);
   const jobs=await Promise.all(brands.map(async brand=>({brand,job:await load(brand.id)})));
   const active=jobs.filter(({brand,job})=>job&&job.source===brand.url&&!activeIds.has(brand.id)&&!activeHosts.has(new URL(brand.url).hostname.replace(/^www\./,''))&&(!(job.blockedUntil>Date.now())||job.blockType!=='rate'&&(session.resumedAt||0)>(job.blockedAt||0))&&!(job.nextRunAt>Date.now())&&(job.schema!==2||!job.finishedAt||Date.now()-job.finishedAt>=day)).sort((a,b)=>(a.job.updatedAt||0)-(b.job.updatedAt||0))[0];
   if(!active)return;
   const {brand}=active;
   activeId=brand.id;activeHost=new URL(brand.url).hostname.replace(/^www\./,'');activeIds.add(activeId);activeHosts.add(activeHost);selecting=false;ownsSelection=false;
   const job=active.job.finishedAt||active.job.schema!==2?reset(brand,active.job):active.job;
   if(job.readerRevision!==3){
    if(!Object.keys(job.items||{}).length){if(!job.pages.includes(brand.url))job.pages.unshift(brand.url);job.productStreak=3}
    job.readerRevision=3;
   }
   if(job.blockType!=='rate'&&(session.resumedAt||0)>(job.blockedAt||0))job.blockedUntil=0;
   if(!job.imageRevision){
    const upgrades=Object.entries(job.items||{}).filter(([url,item])=>/_(?:small|thumb|icon)\./i.test(item.image||'')&&!job.products.includes(url)).map(([url])=>url);
    job.products.unshift(...upgrades);job.imageRevision=1;
   }
   const product=job.products.length>0&&(!job.pages.length||(job.productStreak||0)<3);
   const url=product?job.products[0]:job.pages[0];
   if(url){
    let retry=false;
    job.attempts||={};job.failures||={};
    try{
     if(product){
      const page=options.readProduct?await options.readProduct(url,brand):await readWithBrowserFallback(url,[brand],fetch,u=>renderBrandPage('',u,{acceptHtml:isRenderedProduct}),isRenderedProduct);
      const item=parsePage(page.html,page.url);
      if(item.isProduct&&item.image)job.items[url]={...item,brand:brand.name,method:'已收录官网商品'};
      else throw Error('商品详情缺少可核验的图片');
     }else{
      let page,staticError;
      let discovered=false;
      try{page=await read(url,[brand])}catch(e){staticError=e}
      const collect=(html,base)=>{
       const before=job.products.length+job.pages.length;
       let newImages=0;
       for(const item of catalogCards(html,base,brand)){
        const old=job.items[item.url];
        if(!old||(old.detailsPending&&old.image!==item.image)){job.items[item.url]=item;newImages++}
       }
       const products=productLinks(html,base,brand,250),categories=catalogLinks(html,base,brand);if(products.length||categories.length)discovered=true;
       for(const link of products){
        if(job.seenProducts.length+job.products.length>=5000)break;
        if(!job.seenProducts.includes(link)&&!job.products.includes(link))job.products.push(link);
       }
       for(const link of categories){
        if(job.seenPages.length+job.pages.length>=500)break;
        if(!job.seenPages.includes(link)&&!job.pages.includes(link))job.pages.push(link);
       }
       return newImages>0||job.products.length+job.pages.length>before;
      };
      if(page)collect(page.html,page.url);
      if(!page||job.seenPages.length<40){
      await verify(safeUrl(page?.url||url,true,[brand]));
      await scroll(page?.url||url,async(html,base)=>{
       const changed=collect(html,base);
       if(changed)await save(job);
       return changed;
      },{acceptHtml:(html,base)=>productLinks(html,base,brand).length>0||catalogLinks(html,base,brand).length>0}).catch(e=>{throw Error((staticError?staticError.message+'；':'')+e.message)});
      }
      if(!discovered)throw Error('页面已打开，但未发现可收录的商品或分类入口');
     }
     delete job.failures[url];delete job.attempts[url];job.lastError='';job.blockedUntil=0;job.blockReason='';
    }catch(e){
     if(session.manual){job.updatedAt=Date.now();await save(job);return}
     job.errors++;job.lastError=e.message;job.failures[url]=e.message;job.attempts[url]=(job.attempts[url]||0)+1;
     if(/\b(?:403|429)\b|人工验证|人工安全验证|要求登录|需要登录/.test(e.message)){
      job.blockType=/\b429\b/.test(e.message)?'rate':'access';job.blockedAt=Date.now();job.blockedUntil=Date.now()+Math.max(e.retryAfterMs||0,15*60000);job.blockReason=e.message;
      // Keep the failed URL so a saved login or a later retry can resume it.
      retry=true;
     }else retry=job.attempts[url]<3&&!/HTTP 404|其他域名|未发现可收录/.test(e.message);
    }
    if(product){job.productStreak=(job.productStreak||0)+1;job.products.shift();if(retry)job.products.push(url);else if(!job.seenProducts.includes(url))job.seenProducts.push(url)}
    else{job.productStreak=0;job.pages.shift();if(retry)job.pages.push(url);else job.seenPages.push(url)}
   }
   if(!job.pages.length&&!job.products.length)job.finishedAt=Date.now();
   job.updatedAt=Date.now();
   job.nextRunAt=Date.now()+(options.intervalMs??1500);
   await save(job);
  }finally{if(ownsSelection)selecting=false;if(activeId)activeIds.delete(activeId);if(activeHost)activeHosts.delete(activeHost)}
 }
 return {
  runOnce:tick,
  async request(request){
   const reply=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
   const brands=await readBrands(bucket);
   if(request.method==='GET'){
    return reply(await Promise.all(brands.map(async b=>{
     const j=await load(b.id);
     const products=Object.keys(j?.items||{}).length,pending=(j?.pages.length||0)+(j?.products.length||0),failures=Object.keys(j?.failures||{}).length;
     const waitingAccess=j?.blockedUntil>Date.now()&&!(j.blockType!=='rate'&&(session.resumedAt||0)>(j.blockedAt||0));
     const status=!j?'not_started':waitingAccess?'waiting_access':pending?'running':!products?'needs_attention':failures?'partial':'completed';
     return {id:b.id,name:b.name,enabled:b.enabled,status,pages:j?.seenPages.length||0,products,pending,detailsPending:Object.values(j?.items||{}).filter(v=>v.detailsPending).length,errors:j?.errors||0,unresolved:failures,lastError:j?.lastError||'',retryAt:j?.blockedUntil||0,finishedAt:j?.finishedAt||0};
    })));
   }
   if(request.method!=='POST'||request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'请求来源不匹配'},403);
   const {id,all}=await request.json();
   const targets=brands.filter(b=>b.enabled&&(all===true||b.id===id));
   if(!targets.length)return reply({error:'没有可收录的启用品牌'},400);
   waiting++;
   try{
    const deadline=Date.now()+45000;
    while((selecting||changing)&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,50));
    if(selecting||changing)return reply({error:'当前队列正在更新，请稍后重试'},409);
    changing=true;
    let queued=0;
    try{
     for(const brand of targets){
      if(activeIds.has(brand.id))continue;
      const old=await load(brand.id);
      if(!old||old.source!==brand.url||old.finishedAt){
       await save(reset(brand,old));
       queued++;
      }else if(old.blockedUntil&&old.blockType!=='rate'){old.blockedUntil=0;old.nextRunAt=0;await save(old);queued++}
     }
    }finally{changing=false}
    return reply({ok:true,queued,selected:targets.length});
   }finally{waiting--}
  },
    async items(brand){
   const job=await load(brand.id);
   return job?.source===brand.url?Object.values(job.items):[];
  },
  start(){const timer=setInterval(()=>tick().catch(e=>console.error('商品收录：'+e.message)),500);timer.unref();return ()=>clearInterval(timer)}
 };
}
