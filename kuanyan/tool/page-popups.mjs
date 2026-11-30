import {pageRoots} from './page-dom.mjs';
// Runs inside the brand document. Only explicit dismiss/necessary-consent actions are allowed.
export function handlePagePopups(policy={}){
 const visible=e=>{if(!e||!e.isConnected)return false;const s=getComputedStyle(e);return e.getClientRects().length>0&&s.display!=='none'&&s.visibility!=='hidden'&&s.opacity!=='0'};
 const label=e=>(e.getAttribute('aria-label')||e.getAttribute('title')||e.textContent||'').replace(/\s+/g,' ').trim();
 const actions=[],issues=[];
 const country=policy.country||'US';
 const countries={US:/^(?:united states(?: of america)?|usa|u\.s\.?a?\.?|美国)$/i,GB:/^(?:united kingdom|great britain|uk|英国)$/i,DE:/^(?:germany|deutschland|德国)$/i,FR:/^(?:france|法国)$/i};
 const docs=pageRoots();
 const state=window.__kuanyanPopupState||(window.__kuanyanPopupState=new WeakMap());
 let total=window.__kuanyanPopupCount||0;
 function click(e,kind){
  if(!e||!visible(e)||e.disabled||e.getAttribute('aria-disabled')==='true'||actions.length>=3||total>=12||(state.get(e)||0)>=2)return false;
  state.set(e,(state.get(e)||0)+1);total++;e.click();actions.push(kind);return true;
 }
 for(const doc of docs){
  const security=[...doc.querySelectorAll('iframe[src*="captcha"],iframe[src*="challenge"],iframe[src*="turnstile"],#challenge-running,#challenge-stage')].some(visible);
  if(security||/verify you are human|just a moment|security verification|access denied|client challenge/i.test(doc.title))return {actions,blocked:'verification',message:'网站要求人工安全验证'};
  // Never submit credentials or close a login form as though authentication had succeeded.
  if([...doc.querySelectorAll('input[type="password"]')].some(visible))return {actions,blocked:'login',message:'网站需要登录，请在款研管理的 Edge 中完成登录'};
  const roots=[...doc.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open],[id*="cookie" i],[class*="cookie" i],[id*="onetrust" i],[id*="newsletter" i],[class*="newsletter" i],[id*="popup" i],[class*="popup" i],[class*="modal" i],[id*="modal" i]')].filter(visible);
  // Small inner containers first, then outer overlays. Avoid acting twice on the same button.
  roots.sort((a,b)=>a.querySelectorAll('*').length-b.querySelectorAll('*').length);
  const clicked=new Set();
  for(const root of roots){
   const text=(root.textContent||'').slice(0,10000),identity=(root.id+' '+root.className);
   const buttons=[...root.querySelectorAll('button,[role="button"],input[type="button"]')].filter(e=>visible(e)&&!clicked.has(e));
   const cookie=/cookie|onetrust|隐私|饼干/i.test(identity+' '+text);
   if(cookie){
    const reject=buttons.find(e=>/^(reject all(?: cookies)?|decline all(?: cookies)?|deny all|only (?:strictly )?(?:necessary|essential)(?: cookies)?|(?:use|accept|allow) (?:only )?(?:necessary|essential)(?: cookies)?(?: only)?|continue without accepting|rechazar tod[oa]s?(?: las cookies)?|solo (?:las )?necesarias|tout refuser|refuser tout|continuer sans accepter|alle ablehnen|nur notwendige cookies|rifiuta tutti|拒绝全部|全部拒绝|拒绝所有(?:Cookie)?|仅(?:使用|接受|允许|收集)?必要(?:的)?\s*(?:cookies?)?)$/i.test(label(e))||e.id==='onetrust-reject-all-handler');
    if(reject&&click(reject,'已选择必要 Cookie'))clicked.add(reject);
    else if(!reject){
     const settings=buttons.find(e=>/^(cookie settings|manage (?:cookies|preferences)|customi[sz]e(?: cookies)?|cookie preferences|configurar cookies|paramètres des cookies|cookie-einstellungen|隐私设置|Cookie 设置|管理偏好)$/i.test(label(e)));
     if(settings&&click(settings,'已打开 Cookie 偏好设置'))clicked.add(settings);
     else{
      const close=buttons.find(e=>/^(close|dismiss|cerrar|fermer|schließen|关闭|×|✕)$/i.test(label(e)));
      const notice=text.length>60&&/cookie/i.test(text)&&buttons.every(e=>/^(close|dismiss|cerrar|fermer|schließen|关闭|×|✕)$/i.test(label(e)))&&!root.querySelector('input,select,[role="switch"]');
      if(notice&&close&&click(close,'已关闭 Cookie 说明通知'))clicked.add(close);
      else issues.push('Cookie 弹窗没有明确的拒绝或仅必要按钮，等待手动选择');
     }
    }
    continue;
   }
   const region=/country|region|shipping destination|location|国家|地区|配送至/i.test(text+' '+identity);
   if(region){
    let selected=false;
    for(const select of root.querySelectorAll('select')){
     if(!visible(select)||select.disabled)continue;
     const hint=[select.name,select.id,select.getAttribute('aria-label')].join(' ');
     const option=[...select.options].find(o=>!o.disabled&&(countries[country]?.test(o.textContent.trim())||o.value.toUpperCase()===country));
     const english=[...select.options].find(o=>/^(english|英语)$/i.test(o.textContent.trim())||/^en(?:[-_]|$)/i.test(o.value));
     const target=option||(/lang/i.test(hint)?english:null);
     if(target){selected=true;if(select.value!==target.value){select.value=target.value;select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));actions.push('已设置地区或语言')}}
    }
    if(selected){const confirm=buttons.find(e=>/^(save(?: preferences| changes)?|confirm|continue|apply|update(?: country| location)?|保存|确认|确定|继续|应用)$/i.test(label(e)));if(confirm&&click(confirm,'已确认地区设置')){clicked.add(confirm);continue}}
   }
   const productDialog=/add to (?:bag|cart)|加入购物|加入购物袋|选择尺码/i.test(text)&&!/newsletter|subscribe|sign up|订阅/i.test(text);
   const advertisement=!productDialog&&/newsletter|subscribe|sign up|discount|offer|订阅|优惠|折扣|邮件|弹窗|popup/i.test(text+' '+identity);
   if(advertisement){
    const close=buttons.find(e=>/^(close(?: (?:dialog|modal|popup|window))?|dismiss|no[,.]? thanks(?: you)?|not now|maybe later|skip|×|✕|✖|x|关闭|关闭弹窗|暂不|不了谢谢|不用了|下次再说)$/i.test(label(e)));
    if(close&&click(close,'已关闭订阅或广告弹窗'))clicked.add(close);
   }
  }
 }
 window.__kuanyanPopupCount=total;
 return {actions,blocked:null,issues:[...new Set(issues)]};
}
export const popupExpression=policy=>'(()=>{const pageRoots='+pageRoots.toString()+';return ('+handlePagePopups.toString()+')('+JSON.stringify(policy||{})+')})()';
