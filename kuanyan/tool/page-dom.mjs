// Include open web-component trees and visible same-origin embedded documents.
export function pageRoots(){
 const roots=[document],seen=new Set(roots);
 for(let i=0;i<roots.length&&roots.length<1000;i++){
  for(const element of roots[i].querySelectorAll('*')){
   if(element.shadowRoot&&!seen.has(element.shadowRoot)){seen.add(element.shadowRoot);roots.push(element.shadowRoot)}
   if(element.tagName==='IFRAME')try{
    const child=element.contentDocument,r=element.getBoundingClientRect();
    if(child&&r.width>0&&r.height>0&&child.location.origin===location.origin&&!seen.has(child)){seen.add(child);roots.push(child)}
   }catch{}
   if(roots.length>=1000)break;
  }
 }
 return roots;
}

export function pageSnapshot(){
 const firstImage=(root,depth=0)=>{const direct=root.querySelector('img');if(direct)return direct;if(depth>8)return null;for(const e of root.querySelectorAll('*'))if(e.shadowRoot){const image=firstImage(e.shadowRoot,depth+1);if(image)return image}return null};
 const roots=pageRoots(),fragments=[];let images=0,products=0,structured=false,blocked=false;
 for(const root of roots){
  const original=root.documentElement||root;
  const clone=original.nodeType===11?document.createElement('div'):original.cloneNode(true);
  if(original.nodeType===11)for(const child of original.childNodes)clone.append(child.cloneNode(true));
  const originalImages=original.querySelectorAll('img');
  clone.querySelectorAll('img').forEach((img,i)=>{const source=originalImages[i],src=source.currentSrc||source.getAttribute('data-src')||source.src;if(src)img.setAttribute('src',src)});
  const anchors=original.querySelectorAll('a[href]');clone.querySelectorAll('a[href]').forEach((a,i)=>{const source=anchors[i];a.setAttribute('href',source.href);if(!a.querySelector('img')){const image=firstImage(source);if(image){const copy=image.cloneNode(true);copy.setAttribute('src',image.currentSrc||image.getAttribute('data-src')||image.src);a.append(copy)}}});
  clone.querySelectorAll('script').forEach(s=>{if(!/json/i.test(s.type))s.remove()});
  fragments.push(clone.outerHTML||[...clone.childNodes].map(n=>n.outerHTML||'').join(''));
  images += [...originalImages].filter(i=>i.complete&&i.naturalWidth>100).length;
  products += original.querySelectorAll('a[href*="/products/"],a[href*="/product/"],a[href*="/p/"],a[href*=".html"]').length;
  structured ||= !!original.querySelector('script[type="application/ld+json"],meta[property="og:type"][content="product"]');
  blocked ||= [...original.querySelectorAll('iframe[src*="captcha"],iframe[src*="challenge"],input[type="password"]')].some(e=>e.getClientRects().length>0);
 }
 return JSON.stringify({url:location.href,title:document.title,html:fragments.join('\n').slice(0,4000000),images,products,structured,blocked:blocked||/access denied|verify you are human|just a moment|client challenge/i.test(document.title),roots:roots.length});
}
export const pageSnapshotExpression='(()=>{const pageRoots='+pageRoots.toString()+';return ('+pageSnapshot.toString()+')()})()';
