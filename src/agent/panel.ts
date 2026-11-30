import {activeBridge} from './bridge.ts';
import type {Access} from './wire.ts';

function usage(at:number|null) {
  if(at===null)return 'not used yet';
  const minutes=Math.floor((Date.now()-at)/60000);
  if(minutes<1)return 'last used just now';
  const [n,unit]=minutes<60?[minutes,'minute']:minutes<1440?[Math.floor(minutes/60),'hour']:[Math.floor(minutes/1440),'day'];
  return `last used ${n} ${unit}${n===1?'':'s'} ago`;
}

export function mountConnectionsPanel(root:HTMLElement) {
  const section=document.createElement('section');section.className='box';section.ariaLabel='agent connections';
  section.innerHTML=`<h2>agent connections</h2><div class="box-body">
    <p>let an agent client read your workspaces, or edit them if you allow it. private experiments stay on the agent's own machine.</p>
    <div class="field-row"><input class="grow" aria-label="connection name" placeholder="name, for example claude on my laptop" maxlength="60"><label class="field-label" for="agent-access">access</label><select class="select" id="agent-access"><option value="observe">observe: read only</option><option value="edit">edit: read and change</option></select><button type="button">create connection</button></div>
    <p aria-live="polite"></p><div class="agent-created"></div><div class="agent-connections"></div></div>`;
  root.append(section);
  const bridge=activeBridge, select=section.querySelector('select')!, name=section.querySelector('input')!, create=section.querySelector('button')!;
  const status=section.querySelector('p[aria-live]')!, block=section.querySelector<HTMLElement>('.agent-created')!;
  let shown:unknown, copyTimer:ReturnType<typeof setTimeout>|undefined;
  const confirms=new Map<string,ReturnType<typeof setTimeout>>();
  create.onclick=()=>bridge?.createConnection(select.value as Access,name.value.trim()||undefined);
  const render=()=>{
    const state=bridge?.state, created=state?.created;
    create.disabled=!state?.connected;
    status.textContent=state?.error??(!state?.connected?'not connected to furl. trying again.':!state.connections.length&&!created?'no connections yet.':'');
    status.toggleAttribute('hidden',!status.textContent||!!created);
    if(shown!==created){
      shown=created;block.replaceChildren();clearTimeout(copyTimer);
      if(created){
        const notice=document.createElement('p');notice.textContent='copy the command now. the token is shown only once.';
        const command=`claude mcp add --transport http furl ${location.origin}/mcp --header "Authorization: Bearer ${created.token}"`;
        const pre=document.createElement('pre');pre.textContent=command;pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;';
        block.append(notice,pre);
        for(const [label,value] of [['url',`${location.origin}/mcp`],['token',created.token]]){
          const row=document.createElement('label');row.className='field-row';row.textContent=label!;
          const input=document.createElement('input');input.className='grow';input.readOnly=true;input.value=value!;row.append(input);block.append(row);
        }
        const actions=document.createElement('div');actions.className='field-row';
        const copy=document.createElement('button');copy.type='button';copy.textContent='copy command';
        copy.onclick=async()=>{try{await navigator.clipboard.writeText(command);if(shown!==created)return;copy.textContent='copied';copyTimer=setTimeout(()=>copy.textContent='copy command',2000);}catch{if(shown!==created)return;const range=document.createRange();range.selectNodeContents(pre);const selection=getSelection();selection?.removeAllRanges();selection?.addRange(range);notice.textContent='copy failed. select the command and copy it.';}};
        const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='i have saved it';dismiss.onclick=()=>bridge?.dismissCreated();
        actions.append(copy,dismiss);block.append(actions);
        if(location.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){const warning=document.createElement('p');warning.textContent='this address is not https. only use it from this machine.';block.append(warning);}
      }
    }
    const list=section.querySelector('.agent-connections')!;list.replaceChildren();
    for(const connection of state?.connections??[]){
      const row=document.createElement('div');row.className='field-row';
      const label=document.createElement('span');label.className='grow';label.textContent=`${connection.label??`connection ${connection.connection_id}`}: ${connection.access}, created ${new Date(connection.created_at).toLocaleDateString()}, ${usage(connection.last_used_at)}`;
      const revoke=document.createElement('button');revoke.type='button';revoke.textContent=confirms.has(connection.connection_id)?'confirm revoke':'revoke';revoke.disabled=!state?.connected;
      revoke.onclick=()=>{const id=connection.connection_id;if(confirms.has(id)){clearTimeout(confirms.get(id));confirms.delete(id);bridge?.revokeConnection(id);}else confirms.set(id,setTimeout(()=>{confirms.delete(id);render();},5000));render();};
      row.append(label,revoke);list.append(row);
    }
  };
  bridge?.listeners.add(render);render();
  const interval=setInterval(render,30000);
  return ()=>{clearInterval(interval);clearTimeout(copyTimer);for(const timer of confirms.values())clearTimeout(timer);bridge?.listeners.delete(render);bridge?.dismissCreated();section.remove();};
}
