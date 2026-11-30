import {parseSearchIntent} from './intent.mjs';
import {searchKeywords,parsePage,safeUrl,textOnly,bestProductImage} from './core.mjs';
import {sameBrand,assertPublicHost} from './registry.mjs';
import {classifyAudience,qualityCheck} from './quality.mjs';
const SEARCH_PATHS={ZARA:'/cn/zh/search?searchTerm={query}',Reformation:'/search?q={query}',MANGO:'/hk/en/search?kw={query}',Aritzia:'/intl/en/search?q={query}','Pull&Bear':'/gb/search?searchTerm={query}',Stradivarius:'/us/search?searchTerm={query}',Bershka:'/es/search.html?searchTerm={query}','Free People':'/search/?q={query}','Urban Outfitters':'/search?q={query}',Hollister:'/shop/wd/search?searchTerm={query}',Garage:'/us/search?q={query}','Gina Tricot':'/eu/search?q={query}','New Look':'/uk/search/?text={query}',Glassons:'/search?q={query}',Weekday:'/en-ww/search/?q={query}','Massimo Dutti':'/sg/search?searchTerm={query}'};
export function productLinks(html,pageUrl,brand,limit=6){
 const found=new Set();const push=(u,verified=false)=>{try{const v=new URL(safeUrl(new URL(u.replaceAll('&amp;','&'),pageUrl).href));if(!sameBrand(v.href,brand))return;const componentProduct=/(?:^|\.)(?:pullandbear|massimodutti|bershka|stradivarius)\.com$/i.test(v.hostname)&&/-l\d{8,10}(?:\.html)?$/i.test(v.pathname);const ginaProduct=/(^|\.)ginatricot\.com$/i.test(v.hostname)&&/^\/eu\/(?:miss-y\/)?clothes\/.+-\d{9}\/?$/i.test(v.pathname);if(!/\/products?\/|\/p\/|productpage\.|-p\d|-c\d+p\d+|\/product\//i.test(v.pathname)&&!ginaProduct&&!componentProduct&&!verified)return;v.search='';v.hash='';found.add(v.href)}catch{}};
 for(const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["']/gi))push(m[1]);
 for(const m of html.matchAll(/["'](?:url|productUrl|pdpUrl|href)["']\s*:\s*["']([^"']+)["']/g))push(m[1].replaceAll('\\/','/'));
 for(const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try{
   const queue=[JSON.parse(match[1])];
   while(queue.length&&found.size<limit){
    const item=queue.shift();
    if(!item||typeof item!=='object')continue;
    if([item['@type']].flat().some(type=>type==='Product'||type==='https://schema.org/Product')&&typeof item.url==='string')push(item.url,true);
    queue.push(...Object.values(item).filter(value=>value&&typeof value==='object'));
   }
  }catch{}
 }
 if(found.size<limit)for(const match of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>((?:(?!<\/a>)[\s\S]){0,4000})<\/a>/gi)){
  if(/<img\b/i.test(match[2])&&/[-/]\d{6,12}\/?(?:[?#]|$)/.test(match[1]))push(match[1],true);
  if(found.size>=limit)break;
 }
 return [...found].slice(0,limit);
}
export function catalogCards(html,pageUrl,brand){
 const approved=new Set(productLinks(html,pageUrl,brand,1000)),items=new Map();
 const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)].map(m=>[m[1].toLowerCase(),m[2]]));
 for(const match of html.matchAll(/<a\b([^>]*)>((?:(?!<\/a>)[\s\S]){0,16000})<\/a>/gi)){
  try{
   const a=attrs(match[1]);if(!a.href)continue;
   const target=new URL(a.href.replaceAll('&amp;','&'),pageUrl);target.search='';target.hash='';
   if(!approved.has(target.href)||items.has(target.href))continue;
   const imageTag=match[2].match(/<img\b[^>]*>/i)?.[0];if(!imageTag)continue;
   const imageAttrs=attrs(imageTag);let image='';
   for(const raw of [imageAttrs['data-src'],imageAttrs.src])try{if(raw){image=safeUrl(new URL(raw.replaceAll('&amp;','&'),pageUrl).href);break}}catch{}
   if(!image)continue;
   image=bestProductImage(match[2],pageUrl,image);
   const title=textOnly(imageAttrs.alt||a['aria-label']||a.title||'').trim();
   if(title.length<3||/^(?:image|product image|view|front|back|商品图片|图片)(?:\s*\d+)?$/i.test(title))continue;
   items.set(target.href,{title:title.slice(0,300),url:target.href,image,brand:brand.name,description:'',material:'',originalSeason:'未知',isProduct:true,detailsPending:true,sourcePage:pageUrl,method:'官网分类商品图，详情待补'});
  }catch{}
 }
 return [...items.values()].slice(0,250);
}
export function catalogLinks(html,pageUrl,brand){
 const found=new Set();
 for(const match of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["']/gi)){
  try{
   const url=new URL(safeUrl(new URL(match[1].replaceAll('&amp;','&'),pageUrl).href));
   if(!sameBrand(url.href,brand)||url.username||url.password)continue;
   if(!/\/(?:collections?|categor(?:y|ies)|clothes|clothing|shop|catalog|women|woman|men|man|kids|mujer|hombre|femme|homme|donna|bambini)(?:\/|$)|-[lnc]\d+\.html$/i.test(url.pathname))continue;
   if(/(?:gift[-_]?card|newsletter|privacy|cookies?|shopping-guide|store-locator|customer-service|perfumes?|beauty)/i.test(url.pathname))continue;
   if(/\/(?:products?|p|account|cart|checkout|logout)(?:\/|$)|-\d{6,}\/?$/i.test(url.pathname))continue;
   const page=url.searchParams.get('page');
   url.search='';url.hash='';
   if(page&&/^\d{1,3}$/.test(page))url.searchParams.set('page',page);
   found.add(url.href);
   if(found.size>=60)break;
  }catch{}
 }
 return [...found];
}
export async function readHtml(url,brands,fetcher=fetch){
 let u=safeUrl(url,true,brands);for(let i=0;i<3;i++){
  await assertPublicHost(u,fetcher);
  const r=await fetcher(u,{redirect:'manual',headers:{Accept:'text/html','User-Agent':'TrendAtelier/0.2 public product research'},signal:AbortSignal.timeout(8000)});
  if([301,302,303,307,308].includes(r.status)){if(!r.headers.get('location'))throw Error('缺少跳转地址');u=safeUrl(new URL(r.headers.get('location'),u).href,true,brands);continue}
  if(!r.ok){const error=Error('官网返回 '+r.status+'，可能需要登录、地区选择或稍后重试');if(r.status===429){const header=r.headers.get('retry-after');if(header)error.retryAfterMs=/^\d+$/.test(header)?Number(header)*1000:Math.max(0,Date.parse(header)-Date.now())||0}throw error}
  if(!/html/i.test(r.headers.get('content-type')||''))throw Error('官网未返回可读取的网页');
  const reader=r.body.getReader();const chunks=[];let total=0;try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>2_000_000)throw Error('网页内容过大');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
  const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}return {html:new TextDecoder().decode(bytes),url:u};
 }throw Error('官网跳转次数过多，请更新品牌地区入口');
}
export async function readWithBrowserFallback(url,brands,fetcher,render,accept=()=>true){
 let failure;
 try{
  const page=await readHtml(url,brands,fetcher);
  if(accept(page.html,page.url)||!render)return page;
 }catch(e){failure=e;if(!render)throw e}
 // Validate the configured URL before giving it to the browser, including after a failed HTTP request.
 const valid=safeUrl(url,true,brands);
 await assertPublicHost(valid,fetcher);
 try{return {html:await render(valid),url:valid}}
 catch(e){const error=Error((failure?failure.message+'；':'')+'后台浏览器：'+e.message);error.retryAfterMs=failure?.retryAfterMs||e.retryAfterMs||0;throw error}
}
export async function shopifySearch(brand,query,group,fetcher=fetch){
 const intent=parseSearchIntent(query,group),items=[],seen=new Set();
 for(const term of intent.searches.slice(0,intent.features?.length?4:intent.category==='cami_top'?3:2)){
  const scoped=brand.name==='Kith'?({女装:'women ',男装:'',小童:'kids ',大童:'kids '}[group]||'')+term:term;
  const u=new URL('/search/suggest.json',brand.url);u.searchParams.set('q',scoped);u.searchParams.set('resources[type]','product');u.searchParams.set('resources[limit]','10');
  await assertPublicHost(u.href,fetcher);const r=await fetcher(u.href,{redirect:'manual',headers:{Accept:'application/json'},signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error('公开商品搜索返回 '+r.status);
  const raw=await r.text();if(raw.length>700000)throw Error('搜索响应过大');let data;try{data=JSON.parse(raw)}catch{throw Error('该官网不提供此类公开商品接口')}
  if(!data.resources?.results||!Array.isArray(data.resources.results.products))throw Error('官网搜索数据格式不匹配');
  for(const p of data.resources.results.products.slice(0,10)){
   const url=new URL(safeUrl(new URL(p.url,brand.url).href));url.search='';if(!sameBrand(url.href,brand))throw Error('返回商品不属于品牌域名');if(seen.has(url.href))continue;seen.add(url.href);
   let image=typeof p.image==='object'?p.image?.url:p.image;try{image=image?safeUrl(new URL(image,brand.url).href):''}catch{image=''}
   const candidate={title:textOnly(p.title),productType:textOnly(p.type||''),url:url.href,image,brand:brand.name,sourceAudience:classifyAudience(p),description:textOnly(p.body||'').slice(0,3000),material:'',originalSeason:'未知',searchTerms:scoped,isProduct:true,method:'官网商品接口'};
   const checked=qualityCheck(candidate,query,group);if(checked.accept)items.push(checked.item);
  }
  if(items.length>=4)break;
 }
 return items.slice(0,8);
}
async function providerSearch(brand,query,group,env,brands,fetcher){
 if(env.reservePaidCall)await env.reservePaidCall();
 const audience={女装:'women',男装:'men',小童:'younger kids',大童:'older kids'}[group];
 const host=new URL(brand.url).hostname;const q=audience+' '+searchKeywords(query)+' site:'+host;
 let results=[];
 if(env.FIRECRAWL_API_KEY){const r=await fetcher('https://api.firecrawl.dev/v2/search',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.FIRECRAWL_API_KEY},body:JSON.stringify({query:q,limit:4,sources:[{type:'web'}],includeDomains:[host],country:'US',scrapeOptions:{formats:['html']}}),signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('扩展搜索服务返回 '+r.status);const d=await r.json();if(!d.success)throw Error('扩展搜索服务未成功执行');results=d.data?.web||[]}
 else if(env.TAVILY_API_KEY){const r=await fetcher('https://api.tavily.com/search',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.TAVILY_API_KEY},body:JSON.stringify({query:q,max_results:4,include_domains:[host],include_domains_mode:'restrict',search_depth:'basic'}),signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('扩展搜索服务返回 '+r.status);results=(await r.json()).results||[]}
 else throw Error('扩展网页搜索尚未连接');
 const settled=await Promise.allSettled(results.slice(0,4).map(async r=>{const u=safeUrl(r.url,true,brands);if(!sameBrand(u,brand))throw Error('搜索结果域名不符');let html=r.html;if(!html)html=(await readHtml(u,brands,fetcher)).html;const p=parsePage(html,u);if(!p.isProduct)throw Error('没有可验证的商品结构');return {...p,brand:brand.name,method:'扩展网页搜索',searchTerms:q}}));
 return settled.filter(v=>v.status==='fulfilled').map(v=>v.value);
}
async function retrieveBrand(brand,query,group,env,brands,fetcher=fetch){
 const errors=[];if(!brand.enabled)throw Error('该品牌已停用');
 if(!brand.groups.includes(group))throw Error('该品牌未配置此人群');
 if(['auto','shopify'].includes(brand.adapter))try{const items=await shopifySearch(brand,query,group,fetcher);if(items.length)return {items,method:'官网商品接口',errors};errors.push('官网商品接口未返回匹配款式')}catch(e){errors.push(e.message)}
 if(brand.adapter!=='external')try{
  const template=brand.searchTemplate||new URL(SEARCH_PATHS[brand.name]||'/search?q={query}',brand.url).href.replaceAll('%7Bquery%7D','{query}');
  const pageUrl=template.replaceAll('{query}',encodeURIComponent(searchKeywords(query))).replaceAll('{group}',encodeURIComponent({女装:'women',男装:'men',小童:'kids',大童:'kids'}[group]));
  const candidates=new Set();
  const ginaCatalog=/(^|\.)ginatricot\.com$/i.test(new URL(brand.url).hostname)&&group==='女装'?'https://www.ginatricot.com/eu/clothes':'';
  const searchEntry=brand.searchTemplate?pageUrl:(ginaCatalog||pageUrl);
  const entries=[...new Set([searchEntry,brand.groupUrls?.[group],ginaCatalog,brand.url].filter(Boolean))];
  const visited=new Set();
  const keywords=searchKeywords(query).toLowerCase().match(/[a-z]{3,}/g)||[];
  const score=value=>keywords.filter(word=>value.toLowerCase().includes(word)).length;
  for(let i=0;i<entries.length&&visited.size<7&&candidates.size<140;i++){
   const entryUrl=entries[i];
   if(visited.has(entryUrl))continue;
   visited.add(entryUrl);
   try{
    const page=await readWithBrowserFallback(entryUrl,brands,fetcher,env.renderBrandPage,(html,base)=>productLinks(html,base,brand).length>0);
    let html=page.html;
    for(const url of productLinks(html,page.url,brand,40))candidates.add(url);
    for(const url of catalogLinks(html,page.url,brand))if(!entries.includes(url))entries.push(url);
    const pending=entries.splice(i+1);
    entries.push(...pending.sort((a,b)=>score(b)-score(a)));
   }catch(e){errors.push(e.message)}
  }
  const links=[...candidates].sort((a,b)=>score(b)-score(a));
      const fetched=await Promise.allSettled(links.slice(0,8).map(async u=>{const p=await readWithBrowserFallback(u,brands,fetcher,env.renderBrandPage?(url=>env.renderBrandPage(url,{product:true})):undefined,(html,base)=>{const v=parsePage(html,base);return v.isProduct&&!!v.image});const v=parsePage(p.html,p.url);if(!v.isProduct||!v.image)throw Error('商品页未提供可核验的商品图片');return {...v,brand:brand.name,searchTerms:searchKeywords(query),method:'官网搜索页面'}}));
  errors.push(...fetched.filter(v=>v.status==='rejected').map(v=>v.reason.message));
  const items=fetched.filter(v=>v.status==='fulfilled').map(v=>v.value);if(items.length)return {items,method:'官网搜索页面',errors};errors.push(links.length?'商品详情暂不可读取':'官网搜索页面未返回可读取商品，可能是动态页面');
 }catch(e){errors.push(e.message)}
 if(env.FIRECRAWL_API_KEY||env.TAVILY_API_KEY)try{const items=await providerSearch(brand,query,group,env,brands,fetcher);return {items,method:'扩展网页搜索',errors}}catch(e){errors.push(e.message)}
 return {items:[],method:'未完成',errors,requiresConnection:!env.FIRECRAWL_API_KEY&&!env.TAVILY_API_KEY};
}

export async function searchBrand(brand,query,group,env,brands,fetcher=fetch){const intent=parseSearchIntent(query,group);const indexed=brand.enabled&&brand.groups.includes(group)&&env.catalogItems?await env.catalogItems(brand):[];
 const matching=indexed.map(item=>qualityCheck(item,query,group)).filter(result=>result.accept).map(result=>result.item);
 const raw=matching.length?{items:matching.slice(0,80),method:'本机官网商品索引',errors:[]}:await retrieveBrand(brand,query,group,env,brands,fetcher);const checked=raw.items.map(p=>qualityCheck(p,query,group));return {...raw,items:checked.filter(p=>p.accept).map(p=>p.item),excluded:checked.filter(p=>!p.accept).map(p=>p.reason),intent};}
