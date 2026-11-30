import {setTimeout as wait} from 'node:timers/promises';
import {edgeSession} from './edge-session.mjs';
import {popupExpression} from './page-popups.mjs';
import {pageSnapshotExpression} from './page-dom.mjs';

export const snapshotExpression=pageSnapshotExpression;

export async function scrollCatalog(url,onPage,options={}){
 const session=options.session||edgeSession;
 const page=await session.createPage(),{cdp}=page;
 const failures=[],documentResponses=new Map();let documentStatus=0,mainFrame;
 cdp.events.add(message=>{
  if(message.method==='Network.responseReceived'){
   const {type,response,frameId}=message.params;
   if(type==='Document'){documentResponses.set(frameId,response.status);if(frameId===mainFrame)documentStatus=response.status}
   if(['XHR','Fetch'].includes(type)&&response.status>=400)failures.push('商品接口 HTTP '+response.status);
  }
  if(message.method==='Network.loadingFailed'&&!message.params.canceled&&['Document','XHR','Fetch'].includes(message.params.type))failures.push(message.params.errorText);
 });
 try{
  const started=Date.now(),deadline=started+(options.timeoutMs||30000);
  await cdp.call('Network.enable');
  const frame=await cdp.call('Page.getFrameTree');mainFrame=frame.frameTree.frame.id;
  let navigation={};
  try{navigation=await cdp.call('Page.navigate',{url})}catch(e){if(!/响应超时/.test(e.message))throw e;failures.push('页面导航等待超时，继续检查实际商品内容')}
  mainFrame=navigation.frameId||mainFrame;documentStatus=documentResponses.get(mainFrame)||0;
  if(navigation.errorText)throw Error('浏览器导航失败：'+navigation.errorText);
  const host=new URL(url).hostname.replace(/^www\./,'');
  let unchanged=0,lastSignature='',rounds=0,last,popupIssues=[];
  while(Date.now()<deadline){
   if(session.manual)throw Error('浏览器登录进行中，请完成登录后返回后台采集');
   await wait(1000);
   // Check the top-level destination before interacting with page controls.
   const location=await cdp.call('Runtime.evaluate',{returnByValue:true,expression:'location.href'});
   if(location.result?.value==='about:blank')continue;
   const current=new URL(location.result.value);
   if(!['http:','https:'].includes(current.protocol)||!(current.hostname.replace(/^www\./,'')===host||current.hostname.endsWith('.'+host)))throw Error('网站跳转到其他域名，请更新品牌官方入口');
   const handled=await cdp.call('Runtime.evaluate',{returnByValue:true,expression:popupExpression(session.policy)});
   const popups=handled.result?.value;
   if(popups?.blocked){session.note(url,popups.message);throw Error(popups.message)}
   if(popups?.actions?.length){session.actions+=popups.actions.length;await options.onPopup?.(popups.actions);unchanged=0;await wait(400)}
   popupIssues=popups?.issues||[];
   const result=await cdp.call('Runtime.evaluate',{returnByValue:true,expression:pageSnapshotExpression});
   if(result.exceptionDetails||!result.result?.value)continue;
   const snapshot=JSON.parse(result.result.value);
   if(snapshot.blocked){session.note(url,'网站要求登录或人工验证');throw Error('网站要求登录或人工验证，无法自动完成')}
   if(/\b404\s*(not found|page)|page not found|^not found\b/i.test(snapshot.title))throw Error('官网入口不存在（404），请更新品牌网址');
   if(documentStatus>=400)throw Error('浏览器页面返回 HTTP '+documentStatus);
   last=snapshot;
   if(!(snapshot.images||snapshot.products||snapshot.structured)||Date.now()-started<(options.minWaitMs??6000)||options.acceptHtml&&!options.acceptHtml(snapshot.html,snapshot.url))continue;
   const changed=await onPage(snapshot.html,snapshot.url);
   const signature=snapshot.images+':'+snapshot.products+':'+snapshot.html.length;
   unchanged=changed||signature!==lastSignature?0:unchanged+1;lastSignature=signature;
   if(options.scroll===false||unchanged>=3||++rounds>=12){session.attention.delete(new URL(url).hostname);return snapshot}
   await cdp.call('Runtime.evaluate',{expression:'window.scrollBy(0,Math.max(500,window.innerHeight*0.9))'});
  }
  if(last&&(last.images||last.products||last.structured)&&(!options.acceptHtml||options.acceptHtml(last.html,last.url))){await onPage(last.html,last.url);return last}
  throw Error('等待商品加载超时'+(failures.length?'：'+[...new Set(failures)].slice(0,3).join('，'):popupIssues.length?'：'+popupIssues.join('，'):'，页面仍未出现商品或图片')+'（页面：'+(last?.title||'未返回标题')+'）');
 }catch(e){if(!session.manual)session.note(url,e.message);throw e}
 finally{await page.close()}
}
