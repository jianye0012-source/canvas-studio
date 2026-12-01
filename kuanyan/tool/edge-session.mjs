import {spawn} from 'node:child_process';
import {access,mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

export async function connectCDP(url){
 const target=new URL(url);
 if(target.protocol!=='ws:'||!['127.0.0.1','localhost'].includes(target.hostname))throw Error('浏览器控制接口必须在本机');
 const socket=new WebSocket(url),pending=new Map(),events=new Set();let seq=0;
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{socket.close();reject(Error('浏览器连接超时'))},5000);socket.addEventListener('open',()=>{clearTimeout(timer);resolve()},{once:true});socket.addEventListener('error',()=>{clearTimeout(timer);reject(Error('浏览器连接失败'))},{once:true})});
 socket.addEventListener('message',event=>{let message;try{message=JSON.parse(event.data)}catch{return}const request=pending.get(message.id);if(request){pending.delete(message.id);clearTimeout(request.timer);message.error?request.reject(Error(message.error.message)):request.resolve(message.result)}else for(const listener of events)listener(message)});
 socket.addEventListener('close',()=>{for(const request of pending.values()){clearTimeout(request.timer);request.reject(Error('Edge 已关闭，请重试'))}pending.clear()});
 return {socket,events,call(method,params={},timeoutMs=10000){return new Promise((resolve,reject)=>{if(socket.readyState!==1){reject(Error('Edge 连接已断开'));return}const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error('浏览器响应超时（'+method+'）'))},timeoutMs);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}))})},close(){socket.close()}};
}

export class EdgeSession {
 constructor(root=path.resolve(import.meta.dirname,'..'),options={}){
  this.root=root;this.profile=path.join(root,'.local-data','edge-session');this.options=options;
  this.control=null;this.starting=null;this.manual=false;this.attention=new Map();this.loginTargets=new Map();this.actions=0;this.policy={country:'US'};
 }
 async settings(){try{const v=JSON.parse(await readFile(path.join(this.profile,'kuanyan-settings.json'),'utf8'));if(['US','GB','DE','FR'].includes(v.country))this.policy.country=v.country}catch{}return this.policy}
 async setCountry(country){if(!['US','GB','DE','FR'].includes(country))throw Error('请选择支持的地区');await mkdir(this.profile,{recursive:true});this.policy.country=country;await writeFile(path.join(this.profile,'kuanyan-settings.json'),JSON.stringify(this.policy));}
 async executable(){
  const candidates=[process.env.KUANYAN_BROWSER_PATH,...[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean).flatMap(p=>[path.join(p,'Microsoft','Edge','Application','msedge.exe'),path.join(p,'Google','Chrome','Application','chrome.exe')])].filter(Boolean);
  for(const candidate of candidates)try{await access(candidate);return candidate}catch{}
  throw Error('未找到 Edge 或 Chrome，请先安装 Edge');
 }
 async attach(){
  const lines=(await readFile(path.join(this.profile,'DevToolsActivePort'),'utf8')).trim().split(/\r?\n/);
  if(!/^\d{1,5}$/.test(lines[0])||!/^\/devtools\/browser\/[\w-]+$/.test(lines[1]))throw Error('无效的 Edge 控制信息');
  const control=await connectCDP('ws://127.0.0.1:'+lines[0]+lines[1]);
  try{await control.call('Browser.getVersion',{},2500)}catch(e){control.close();throw e}
  this.port=lines[0];this.control=control;
  try{const {processInfo}=await control.call('SystemInfo.getProcessInfo',{},2500);this.browserPid=processInfo.find(p=>p.type==='browser')?.id}catch{}
  return control;
 }
 async ensure(){
  if(this.control?.socket.readyState===1)return this.control;
  if(this.starting)return this.starting;
  this.starting=(async()=>{
   await mkdir(this.profile,{recursive:true});await this.settings();
   try{return await this.attach()}catch{}
   const executable=await this.executable();
   let launchError;
   const child=spawn(executable,[...(this.options.headless?['--headless']:['--start-minimized']),'--no-first-run','--no-default-browser-check','--disable-session-crashed-bubble','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+this.profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
   child.on('error',e=>{launchError=e});child.unref();
   for(let i=0;i<60;i++){if(launchError)throw launchError;try{return await this.attach()}catch{}await wait(250)}
   throw Error('Edge 启动失败，若已手动打开款研专用配置，请先关闭后重试');
  })();
  try{return await this.starting}finally{this.starting=null}
 }
 async createPage(){
  if(this.manual)throw Error('浏览器登录进行中，请完成登录后返回后台采集');
  const control=await this.ensure();if(this.manual)throw Error('浏览器登录进行中，请完成登录后返回后台采集');const {targetId}=await control.call('Target.createTarget',{url:'about:blank',background:true});
  let cdp;
  try{
   if(!this.manual&&!this.options.headless)await this.windowState(targetId,'minimized');
   cdp=await connectCDP('ws://127.0.0.1:'+this.port+'/devtools/page/'+targetId);
   return {cdp,targetId,close:async()=>{cdp.close();await control.call('Target.closeTarget',{targetId}).catch(()=>{})}};
  }catch(e){await control.call('Target.closeTarget',{targetId}).catch(()=>{});throw e}
 }
 async openLogin(url){
  const control=await this.ensure();this.manual=true;
  try{
  const host=new URL(url).hostname;let targetId=this.loginTargets.get(host);
  if(targetId)try{await control.call('Target.activateTarget',{targetId})}catch{targetId=null}
  if(!targetId){({targetId}=await control.call('Target.createTarget',{url,background:false}));this.loginTargets.set(host,targetId)}
  await control.call('Target.activateTarget',{targetId});
  await this.windowState(targetId,'normal');
  }catch(e){this.manual=false;throw e}
 }
 async windowState(targetId,windowState){
  try{const {windowId}=await this.control.call('Browser.getWindowForTarget',{targetId});await this.control.call('Browser.setWindowBounds',{windowId,bounds:{windowState}})}catch{}
 }
 async resume(){
  if(this.control?.socket.readyState===1){for(const targetId of this.loginTargets.values()){await this.windowState(targetId,'minimized');await this.control.call('Target.closeTarget',{targetId}).catch(()=>{})}}
  this.loginTargets.clear();this.manual=false;this.resumedAt=Date.now();this.attention.clear();
 }
 note(url,message){this.attention.set(new URL(url).hostname,message)}
 async status(){await this.settings();return {persistent:true,running:this.control?.socket.readyState===1,paused:this.manual,country:this.policy.country,popupActions:this.actions,needsAttention:[...this.attention].map(([host,message])=>({host,message}))}}
 async close(){
  const control=this.control,pid=this.browserPid;this.control=null;this.manual=false;
  if(control){await control.call('Browser.close').catch(()=>{});control.close()}
  // Wait for the owned browser to finish saving its profile before reusing it.
  if(pid){const deadline=Date.now()+6000;while(Date.now()<deadline){try{process.kill(pid,0)}catch{break}await wait(100)}}
  await wait(800);
 }
 disconnect(){this.control?.close();this.control=null}
}
export const edgeSession=new EdgeSession();
