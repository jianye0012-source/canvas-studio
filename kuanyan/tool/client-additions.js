// Membership access is disabled until a trusted server connection verifies a live session.
let membershipStates=[],memberTimer=null;
function setupMemberPanel(){const panel=document.createElement('div');panel.className='panel';panel.style.marginBottom='20px';panel.innerHTML='<div class="panel-head"><h2>WGSN / POP 会员入口</h2><span class="pill">未验证登录时默认关闭</span></div><p class="tiny">在平台官方页面登录。工作台只在服务端确认会员会话有效后自动启用；退出或会话失效后关闭。</p><div id="membership-cards" class="source-grid" style="margin-top:15px"></div><p id="membership-message" class="tiny" role="status" style="margin-top:12px"></p><div id="member-reports" style="margin-top:15px"></div>';
 $('#evidence').prepend(panel);const button=document.createElement('button');button.className='chip';button.textContent='WGSN / POP 登录入口';button.onclick=()=>{setPage('evidence');panel.scrollIntoView({behavior:'smooth',block:'start'});refreshMembers()};$('#manage-brands').after(button);
 const history=document.createElement('button');history.className='chip';history.textContent='查看全部历史候选';history.onclick=()=>{currentTaskId=null;$('#filter').value='';render();savePreferences()};$('#evidence-filter').after(history);
}
async function refreshMembers(){try{const data=await api('membership');membershipStates=data.providers;$('#membership-cards').innerHTML=membershipStates.map(p=>`<div class="source"><h3>${esc(p.name)}</h3><span class="badge ${p.enabled?'good':''}">${p.enabled?'会员功能已启用':p.authenticated?'已登录 · 功能已停用':'会员功能未启用'}</span><p>${esc(p.message)}</p><div class="row" style="margin-top:12px"><a class="link" data-member-login="${p.id}" href="${link(p.loginUrl)}" target="_blank" rel="noopener noreferrer">前往官方登录 ↗</a><button class="chip" data-member-refresh>验证连接</button><button class="chip" data-member-reports="${p.id}" ${p.enabled?'':'disabled'}>读取报告</button>${p.authenticated?`<button class="chip" data-member-toggle="${p.id}" data-enabled="${!p.enabled}">${p.enabled?'停用功能':'启用功能'}</button>`:''}</div></div>`).join('');$('#membership-message').textContent=membershipStates.some(p=>p.enabled)?'已确认有效连接。读取报告时会再次检查会话。':'登录官方站点不会自动把账号授权给工作台；尚无可验证连接时，功能保持关闭。'}catch(e){$('#membership-message').textContent='暂时无法验证连接，会员功能保持关闭：'+e.message;$('#membership-cards').innerHTML='';membershipStates=[]}}
document.addEventListener('click',async e=>{const login=e.target.closest('[data-member-login]');if(login){$('#membership-message').textContent='请在官方页面完成登录，正在等待有效会话确认…';clearInterval(memberTimer);let attempts=0;memberTimer=setInterval(()=>{refreshMembers();if(++attempts>=24)clearInterval(memberTimer)},5000);return}const b=e.target.closest('button');if(!b)return;try{if(b.hasAttribute('data-member-refresh'))await refreshMembers();if(b.dataset.memberToggle){b.disabled=true;await api('membership/preference',{provider:b.dataset.memberToggle,enabled:b.dataset.enabled==='true'});await refreshMembers()}if(b.dataset.memberReports){b.disabled=true;const response=await api('membership/reports?'+new URLSearchParams({provider:b.dataset.memberReports,q:$('#query').value||$('#season').value}));windowReports=response.reports;$('#member-reports').innerHTML=windowReports.length?windowReports.map((r,i)=>`<div class="source" style="margin-bottom:10px"><h3>${esc(r.title)}</h3><p>${esc(r.date||'来源日期待核对')}</p><p>${esc(r.summary)}</p><div class="row" style="margin-top:10px"><a href="${link(r.url)}" class="link" target="_blank" rel="noopener noreferrer">查看原始报告 ↗</a><button class="chip" data-report-evidence="${i}">整理为趋势证据</button></div></div>`).join(''):empty('没有匹配的会员报告','可以调整搜索词后重试。')}if(b.dataset.reportEvidence!==undefined){const r=windowReports[Number(b.dataset.reportEvidence)];edit('evidence',{title:r.title,url:r.url,date:r.date?.slice(0,10)||'',quote:r.summary||'',type:'趋势预测',note:'来自已验证会员连接的报告；保存前核对证据类型、人群与目标季节。'})}}catch(err){toast(err.message);await refreshMembers()}finally{b.disabled=false}});
let windowReports=[];setupMemberPanel();refreshMembers();window.addEventListener('focus',refreshMembers);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshMembers()});

let trendLookupVersion=0;
async function lookupSearchTrends(query){
 const version=++trendLookupVersion;
 const panel=$('#search-trend-results');
 panel.hidden=false;
 panel.textContent='正在查询 WGSN 和 POP 趋势报告…';
 const providers=[['wgsn','WGSN'],['pop','POP 趋势']];
 function show(name,message,reports=[]){
  const section=document.createElement('section');
  section.innerHTML='<h3>'+esc(name)+'</h3><p>'+esc(message)+'</p>';
  for(const report of reports){
   const item=document.createElement('div');
   item.innerHTML='<a href="'+link(report.url)+'" target="_blank" rel="noopener noreferrer">'+esc(report.title)+'</a><p>'+esc(report.date)+' '+esc(report.summary)+'</p>';
   section.append(item);
  }
  return section;
 }
 try{
  const {providers:states}=await api('membership');
  const results=await Promise.all(providers.map(async ([id,name])=>{
   const status=states.find(entry=>entry.id===id);
   if(!status?.enabled)return show(name,status?.message||'连接不可用');
   try{
    const {reports}=await api('membership/reports?'+new URLSearchParams({provider:id,q:query}));
    return show(name,reports.length?'找到 '+reports.length+' 份报告':'没有匹配的报告',reports);
   }catch(e){return show(name,e.message);}
  }));
  if(version!==trendLookupVersion)return;
  panel.replaceChildren(show('本次趋势查询',query),...results);
 }catch(e){if(version===trendLookupVersion)panel.textContent='趋势报告查询失败：'+e.message;}
}
const searchTrendsPanel=document.createElement('div');
searchTrendsPanel.id='search-trend-results';
searchTrendsPanel.className='panel';
searchTrendsPanel.hidden=true;
$('#query').closest('.prompt').after(searchTrendsPanel);

function setupCatalogPanel(){
 const panel=document.createElement('div');
 panel.className='panel';
 panel.innerHTML='<h2>后台商品收录</h2><p>可一键加入所有启用品牌，款研运行时继续收录，每 24 小时更新一轮。</p><select aria-label="收录品牌"></select> <button type="button">开始收录</button> <button type="button" data-catalog-all>一键收录所有品牌</button><p data-catalog-totals></p><p role="status"></p><p data-catalog-issues class="tiny"></p>';
 $('#source-cards').before(panel);
 const select=panel.querySelector('select'),button=panel.querySelector('button'),status=panel.querySelector('[role=status]');
 async function update(){
  const rows=await api('catalog');
  const enabled=rows.filter(row=>row.enabled);
  const runs=enabled.filter(row=>row.pending||row.finishedAt);
  panel.querySelector('[data-catalog-totals]').textContent='已安排 '+runs.length+' / '+enabled.length+' 个启用品牌 · 已收录 '+enabled.reduce((n,row)=>n+row.products,0)+' 张商品图索引 · 待处理 '+enabled.reduce((n,row)=>n+row.pending,0)+' 项';
  const issues=enabled.filter(row=>row.status==='needs_attention'||row.status==='partial'||row.status==='waiting_access');
  panel.querySelector('[data-catalog-issues]').textContent=issues.length?'以下品牌尚未完整收录，其他品牌会继续：'+issues.slice(0,6).map(row=>row.name+'（'+(row.lastError||'暂未获得商品图')+'）').join('；'):'';
  const selectedId=select.value;
  select.replaceChildren(...rows.filter(row=>row.enabled).map(row=>new Option(row.name,row.id)));
  if(rows.some(row=>row.enabled&&row.id===selectedId))select.value=selectedId;
  const row=rows.find(row=>row.id===select.value);
  status.textContent=row?({running:'收录中',completed:'本轮完成',partial:'部分完成',needs_attention:'本轮未获得商品图',waiting_access:'网站限制，等待自动重试',not_started:'未开始'}[row.status]||'')+' · 已读 '+row.pages+' 页 · 已收录 '+row.products+' 张商品图索引（详情待补 '+(row.detailsPending||0)+'） · 待处理 '+row.pending+' · 失败 '+row.errors+(row.lastError?' · '+row.lastError:'')+(row.retryAt>Date.now()?' · '+new Date(row.retryAt).toLocaleTimeString('zh-CN')+' 自动重试':''):'没有已启用品牌';
 }
 const refreshCatalog=()=>update().catch(e=>{status.textContent=e.message});
 button.onclick=async()=>{
  button.disabled=true;
  try{await api('catalog',{id:select.value});await update();}
  catch(e){status.textContent=e.message;}
  finally{button.disabled=false;}
 };
 const allButton=panel.querySelector('[data-catalog-all]');
 allButton.onclick=async()=>{
  allButton.disabled=true;
  const label=allButton.textContent;
  allButton.textContent='正在加入队列…';
  try{
   const result=await api('catalog',{all:true});
   await update();
   toast('已安排 '+result.selected+' 个品牌，本次新增 '+result.queued+' 个收录任务');
  }catch(e){toast(e.message)}
  finally{allButton.disabled=false;allButton.textContent=label}
 };
 select.onchange=refreshCatalog;
 void refreshCatalog();
 setInterval(()=>{if(panel.getClientRects().length)void refreshCatalog()},5000);
}
setupCatalogPanel();

function setupEdgeSessionPanel(){
 const panel=document.createElement('section');panel.className='panel';panel.id='edge-session-panel';panel.style.marginBottom='20px';
 panel.innerHTML='<div class="panel-head"><h2>Edge 登录与自动弹窗处理</h2><span class="pill">登录状态保存在本机</span></div><p>首次在款研管理的 Edge 中登录品牌网站，之后找款会复用该浏览器。采集时自动处理常见 Cookie、订阅广告和地区弹窗，无需扩展。</p><div class="row" style="gap:10px;margin-top:12px"><select aria-label="Edge 登录品牌" data-edge-brand></select><button type="button" class="dark" data-edge-open>打开 Edge 登录 / 处理验证</button><button type="button" class="chip" data-edge-resume>已完成，返回后台采集</button><label>默认地区 <select aria-label="自动选择地区" data-edge-country><option value="US">美国 · 英语</option><option value="GB">英国 · 英语</option><option value="DE">德国 · 英语优先</option><option value="FR">法国 · 英语优先</option></select></label></div><p role="status" data-edge-status style="margin-top:12px"></p><div data-edge-attention></div><p class="tiny">Cookie 优先选拒绝全部或仅必要；不会自动提交账号密码、订阅和安全验证。原来日常 Edge 的登录状态需要在这里首次登录一次。</p>';
 $('#source-cards').before(panel);
 const brandSelect=panel.querySelector('[data-edge-brand]'),countrySelect=panel.querySelector('[data-edge-country]'),status=panel.querySelector('[data-edge-status]'),attention=panel.querySelector('[data-edge-attention]');
 const openButton=panel.querySelector('[data-edge-open]'),resumeButton=panel.querySelector('[data-edge-resume]');let updating=false,writing=false;
 async function update(){
  if(updating||writing)return;updating=true;
  try{
   const data=await api('browser-session');const selectedId=brandSelect.value;
   const brands=state.brands.filter(b=>b.enabled);brandSelect.replaceChildren(...brands.map(b=>new Option(b.name,b.id)));
   if(brands.some(b=>b.id===selectedId))brandSelect.value=selectedId;
   if(document.activeElement!==countrySelect)countrySelect.value=data.country;
   status.textContent=(data.paused?'等待你在 Edge 完成登录或验证，后台收录已暂停':data.running?'Edge 已连接，后台找款会复用已保存的会话':'Edge 尚未连接，首次登录或采集时自动启动')+' · 本次已自动处理 '+data.popupActions+' 次弹窗操作';
   resumeButton.disabled=!data.paused;
   entry.textContent=data.paused?'Edge · 等待完成登录':data.needsAttention.length?'Edge · '+data.needsAttention.length+' 个网站需处理':'Edge 登录 / 自动弹窗';
   attention.replaceChildren();
   for(const issue of data.needsAttention){const p=document.createElement('p');p.className='tiny';p.textContent=issue.host+'：'+issue.message;attention.append(p)}
  }catch(e){status.textContent='浏览器连接状态读取失败：'+e.message}finally{updating=false}
 }
 async function action(body){
  if(writing)return;writing=true;openButton.disabled=true;resumeButton.disabled=true;
  try{await api('browser-session',body)}catch(e){toast(e.message);status.textContent=e.message}
  finally{writing=false;openButton.disabled=false;await update()}
 }
 openButton.onclick=()=>{if(!brandSelect.value){toast('请先添加一个品牌');return}status.textContent='正在打开 Edge，请在新窗口完成登录…';void action({action:'open',brandId:brandSelect.value})};
 resumeButton.onclick=()=>void action({action:'resume'});
 countrySelect.onchange=()=>void action({action:'settings',country:countrySelect.value});
 const entry=document.createElement('button');entry.className='chip';entry.textContent='Edge 登录 / 自动弹窗';entry.onclick=()=>{setPage('sources');panel.scrollIntoView({behavior:'smooth',block:'start'});void update()};$('#manage-brands').after(entry);
 void update();setInterval(()=>void update(),5000);
}
setupEdgeSessionPanel();
