import {test,expect} from 'bun:test';
import {ToolRouter,type LiveLink,hostedTools} from '../../src/mcp/live';
import * as w from '../../src/agent/wire';
test('live router refuses every observe write before input validation',async()=>{let calls=0;const link:LiveLink={access:'observe',connection:'connected',async call(){calls++;return {ok:false,error:{code:'unknown_id',message:'fixture'}};}};const router=new ToolRouter(undefined,link);for(const op of w.writeOps)expect((await router.call(op,{})).error.reason).toBe('observe_grant');expect(calls).toBe(0);expect(hostedTools).toHaveLength(15);});
test('live router keeps write identity and typed errors across retries',async()=>{const ids:any[]=[];const link:LiveLink={access:'edit',connection:'connected',async call(c,id){ids.push([c,id]);return {ok:false,error:{code:'revision_conflict',revision:'latest',message:'changed'}};}};const router=new ToolRouter(undefined,link);const input={target:'w',expected_revision:'r',request_id:'retry',action:{kind:'pause'}};for(let i=0;i<2;i++)expect((await router.call('playback',input)).error).toEqual({code:'revision_conflict',revision:'latest',message:'changed'});expect(ids.map(x=>x[1])).toEqual(['retry','retry']);expect(ids[0][0].workspace_id).toBe('w');});
test('private router still creates and inspects offline sessions',async()=>{const router=new ToolRouter();const puzzles=await router.call('describe_puzzle',{});const created=await router.call('create_session',{request_id:'new',source:{puzzle_id:puzzles.result.puzzles[0].id}});expect((await router.call('inspect_cube',{target:created.result.target})).result.position.solved).toBe(true);});

test('workspace creation routes without a target and deletion accepts only live targets', async () => {
 const calls:unknown[]=[];
 const router=new ToolRouter(undefined,{access:'edit',connection:'connected',async call(command,id){
  calls.push([command,id]);
  return {ok:true,op:command.op,result:{workspace_id:'w'}};
 }});
 expect((await router.call('create_workspace',{puzzle_id:'cube',target:'w'})).error.code).toBe('invalid_input');
 expect((await router.call('create_workspace',{puzzle_id:'cube',request_id:'new'})).result.target).toBe('w');
 expect((await router.call('delete_workspace',{target:'private:w'})).error.code).toBe('unknown_id');
 expect((await router.call('delete_workspace',{target:'w'})).result.target).toBe('w');
 expect(calls).toEqual([[{op:'create_workspace',puzzle_id:'cube'},'new'],[{op:'delete_workspace',workspace_id:'w'},undefined]]);
});
