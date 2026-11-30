import {scrollCatalog} from './catalog-scroll.mjs';
import {parsePage} from './core.mjs';
let active=0;const waiters=[];
export async function renderBrandPage(root,url,options={}){
 if(active>=2)await new Promise(resolve=>waiters.push(resolve));else active++;
 try{
  let html='';
  await scrollCatalog(url,value=>{html=value;return false},{scroll:false,...options,...(options.product?{acceptHtml:isRenderedProduct}:{})});
  if(!html)throw Error('后台浏览器未返回可读取页面');
  return html;
 }finally{const next=waiters.shift();if(next)next();else active--}
}
export const isRenderedProduct=(html,url)=>{const p=parsePage(html,url);return p.isProduct&&!!p.image};
