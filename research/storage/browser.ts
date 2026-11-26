import {Client} from './client';
import {decodeEntry,decodeSnapshot,canonical} from './codec';
const parameters=new URLSearchParams(location.search),name=parameters.get('database')??'furl-storage-research';
const client=await new Client(name).open();
Object.assign(window,{storageResearch:{client,Client,decodeEntry,decodeSnapshot,canonical,ready:true}});
document.getElementById('status')!.textContent='storage research ready';
if(parameters.get('manual')!=='1'){
  let running:Promise<unknown>|null=null,again=false;
  function schedule(){if(!navigator.onLine)return;if(running){again=true;return;}running=client.sync().finally(()=>{running=null;if(again){again=false;schedule();}});}
  client.onQueued=schedule;window.addEventListener('online',schedule);window.addEventListener('focus',schedule);document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});setInterval(()=>{if(!document.hidden)schedule();},5000);schedule();
}
