import {actionIcon} from '../ui/action-icon.ts';
import {mountDropdown} from '../ui/dropdown.ts';
import {activeBridge} from './bridge.ts';
import {isVendor, snippet, VENDORS, VENDOR_ICONS, VENDOR_NAMES, type Vendor} from './vendors.ts';
import type {Access} from './wire.ts';

function usage(at:number|null) {
  if(at===null)return 'not used yet';
  const minutes=Math.floor((Date.now()-at)/60000);
  if(minutes<1)return 'last used just now';
  const [n,unit]=minutes<60?[minutes,'minute']:minutes<1440?[Math.floor(minutes/60),'hour']:[Math.floor(minutes/1440),'day'];
  return `last used ${n} ${unit}${n===1?'':'s'} ago`;
}

const ACCESS_NAMES:Record<Access,string>={observe:'read',edit:'read and edit'};

export function mountAgentsPanel(root:HTMLElement) {
  const section=document.createElement('section');section.className='box';section.ariaLabel='agent connections';
  section.innerHTML=`<h2>agents</h2><div class="box-body">
    <div class="field-row agent-create"><label class="field-label" for="agent-vendor">agent</label><button class="select" id="agent-vendor"></button><label class="field-label" for="agent-access">access</label><button class="select" id="agent-access"></button><button type="button">${actionIcon('add')}create</button></div>
    <p aria-live="polite"></p><div class="agent-created"></div><div class="agent-connections"></div></div>`;
  root.append(section);
  const bridge=activeBridge, vendorSelect=mountDropdown(section.querySelector<HTMLButtonElement>('#agent-vendor')!, VENDORS.map(v => ({value:v,label:VENDOR_NAMES[v]}))), access=mountDropdown(section.querySelector<HTMLButtonElement>('#agent-access')!, [{value:'observe',label:'read'},{value:'edit',label:'read and edit'}]), create=section.querySelector<HTMLButtonElement>('.agent-create > button')!;
  const status=section.querySelector('p[aria-live]')!, block=section.querySelector<HTMLElement>('.agent-created')!;
  let shown:unknown, copyTimer:ReturnType<typeof setTimeout>|undefined;
  const confirms=new Map<string,ReturnType<typeof setTimeout>>();
  create.onclick=()=>bridge?.createConnection(access.value as Access,vendorSelect.value as Vendor);
  const render=()=>{
    const state=bridge?.state, created=state?.created;
    create.disabled=!state?.connected;
    status.textContent=state?.error??(!state?.connected?'not connected to furl. trying again.':!state.connections.length&&!created?'no connections yet.':'');
    status.toggleAttribute('hidden',!status.textContent||!!created);
    if(shown!==created){
      shown=created;block.replaceChildren();clearTimeout(copyTimer);
      if(created){
        const vendor:Vendor=isVendor(created.label)?created.label:'other', url=`${location.origin}/mcp`;
        const text=snippet(vendor,url,created.token);
        const pre=document.createElement('pre');pre.textContent=text;pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;';
        const notice=document.createElement('p');notice.setAttribute('aria-live','polite');
        block.append(pre,notice);
        const actions=document.createElement('div');actions.className='field-row';actions.style.flexWrap='wrap';
        const copyButton=(label:string,value:()=>string)=>{
          const button=document.createElement('button');button.type='button';button.textContent=label;
          button.onclick=async()=>{try{await navigator.clipboard.writeText(value());if(shown!==created)return;button.textContent='copied';notice.textContent='';copyTimer=setTimeout(()=>button.textContent=label,2000);}catch{if(shown!==created)return;const range=document.createRange();range.selectNodeContents(pre);const selection=getSelection();selection?.removeAllRanges();selection?.addRange(range);notice.textContent='copy failed. select the text and copy it.';}};
          return button;
        };
        actions.append(copyButton('copy',()=>text));
        if(vendor==='other')actions.append(copyButton('copy url',()=>url),copyButton('copy token',()=>created.token));
        const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='done';dismiss.onclick=()=>bridge?.dismissCreated();
        actions.append(dismiss);block.append(actions);
        if(location.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){const warning=document.createElement('p');warning.textContent='this address is not https. only use it from this machine.';block.append(warning);}
      }
    }
    const list=section.querySelector('.agent-connections')!;list.replaceChildren();
    for(const connection of state?.connections??[]){
      const row=document.createElement('div');row.className='field-row agent-row';
      const vendor=isVendor(connection.label)?connection.label:undefined;
      const icon=document.createElement('span');icon.className='agent-icon';icon.innerHTML=VENDOR_ICONS[vendor??'other'];
      const label=document.createElement('span');label.className='grow';label.textContent=`${vendor?VENDOR_NAMES[vendor]:connection.label??VENDOR_NAMES.other} · ${ACCESS_NAMES[connection.access]} · created ${new Date(connection.created_at).toLocaleDateString()} · ${usage(connection.last_used_at)}`;
      const revoke=document.createElement('button');revoke.type='button';revoke.className='agent-revoke';revoke.classList.toggle('is-confirming',confirms.has(connection.connection_id));revoke.textContent=confirms.has(connection.connection_id)?'confirm revoke':'revoke';revoke.disabled=!state?.connected;
      revoke.onclick=()=>{const id=connection.connection_id;if(confirms.has(id)){clearTimeout(confirms.get(id));confirms.delete(id);bridge?.revokeConnection(id);}else confirms.set(id,setTimeout(()=>{confirms.delete(id);render();},5000));render();};
      row.append(icon,label,revoke);list.append(row);
    }
  };
  bridge?.listeners.add(render);render();
  const interval=setInterval(render,30000);
  return ()=>{vendorSelect.dispose();access.dispose();clearInterval(interval);clearTimeout(copyTimer);for(const timer of confirms.values())clearTimeout(timer);bridge?.listeners.delete(render);bridge?.dismissCreated();section.remove();};
}
