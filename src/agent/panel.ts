import {activeBridge} from './bridge.ts';
import type {Access} from './wire.ts';

export function mountPairingPanel(root:HTMLElement) {
  const section=document.createElement('section');section.className='box';section.ariaLabel='agent access';
  section.innerHTML='<h2>agent access</h2><div class="box-body"><div class="field-row"><label class="field-label" for="agent-access">access</label><select class="select" id="agent-access"><option value="observe">observe</option><option value="edit">edit</option></select><button type="button">pair agent</button></div><p aria-live="polite"></p><div class="agent-grants"></div></div>';
  root.append(section);
  const bridge=activeBridge;
  const select=section.querySelector('select')!;
  const pair=section.querySelector('button')!;
  pair.onclick=()=>bridge?.pair(select.value as Access);
  const render=()=>{
    const state=bridge?.state;
    pair.disabled=!state?.connected;
    const code=state?.code;
    section.querySelector('p')!.textContent=state?.error??(!state?.connected?'disconnected':code && code.expires_at>Date.now()?`connected, pairing code: ${code.code}, ${code.access}`:'connected');
    const grants=section.querySelector('.agent-grants')!;grants.replaceChildren();
    for(const grant of state?.grants??[]){
      const row=document.createElement('div');row.className='field-row';
      const label=document.createElement('span');label.className='grow';label.textContent=`${grant.client_name??'agent'}: ${grant.access}, ${grant.state}`;
      const revoke=document.createElement('button');revoke.type='button';revoke.textContent='revoke';revoke.disabled=!state?.connected;revoke.onclick=()=>bridge?.revoke(grant.grant_id);
      row.append(label,revoke);grants.append(row);
    }
  };
  bridge?.listeners.add(render);render();
  const expiry=setInterval(render,1000);
  return ()=>{clearInterval(expiry);bridge?.listeners.delete(render);section.remove();};
}
