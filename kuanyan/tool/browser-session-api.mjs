import {edgeSession} from './edge-session.mjs';
import {readBrands,assertPublicHost} from './registry.mjs';
import {safeUrl} from './core.mjs';
export async function browserSessionRequest(request,bucket,session=edgeSession,verify=assertPublicHost){
 const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
 if(request.method==='GET')return reply(await session.status());
 if(request.method!=='POST'||request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'请求来源不匹配'},403);
 try{
  const body=await request.json();
  if(body.action==='open'){
   const brands=await readBrands(bucket),brand=brands.find(b=>b.id===body.brandId&&b.enabled);
   if(!brand)throw Error('请选择一个已启用的品牌');
   const url=safeUrl(brand.url,true,brands);await verify(url);
   await session.openLogin(url);
  }else if(body.action==='resume')await session.resume();
  else if(body.action==='settings')await session.setCountry(body.country);
  else throw Error('不支持的浏览器操作');
  return reply({ok:true,...await session.status()});
 }catch(e){return reply({error:e.message},400)}
}
