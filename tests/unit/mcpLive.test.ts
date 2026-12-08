import {test,expect} from 'bun:test';
import {ToolRouter,type LiveLink,hostedTools} from '../../src/mcp/live';
import * as w from '../../src/agent/wire';
test('live router refuses every observe write before input validation',async()=>{let calls=0;const link:LiveLink={access:'observe',connection:'connected',async call(){calls++;return {ok:false,error:{code:'unknown_id',message:'fixture'}};}};const router=new ToolRouter(undefined,link);for(const op of w.writeOps)expect((await router.call(op,{})).error.reason).toBe('observe_grant');expect(calls).toBe(0);expect(hostedTools).toHaveLength(16);});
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

test('hosted router evaluates sequences from a puzzle or a private session without touching live links',async()=>{
 let calls=0;const router=new ToolRouter(undefined,{access:'observe',connection:'connected',async call(){calls++;return {ok:false,error:{code:'unknown_id',message:'fixture'}};}});
 expect(hostedTools).toContain('evaluate_sequences');
 const fromPuzzle=await router.call('evaluate_sequences',{puzzle:'3x3x3',setup:'R',sequences:["R'",'U']});
 expect(fromPuzzle.result.results.map((r:any)=>r.solved)).toEqual([true,false]);
 const created=await router.call('create_session',{request_id:'s',source:{puzzle_id:'3x3x3'}});
 expect(created.result.target).toStartWith('private:');
 const fromSession=await router.call('evaluate_sequences',{target:created.result.target,sequences:['R',"R R'"]});
 expect(fromSession.result).toMatchObject({total:2,matched:2});expect(fromSession.result.target).toBeUndefined();
 expect((await router.call('inspect_cube',{target:created.result.target,sections:['position']})).result.position.solved).toBe(true);
 expect((await router.call('evaluate_sequences',{target:'live-workspace',sequences:['R']})).error.code).toBe('unknown_id');
 expect((await router.call('evaluate_sequences',{target:'private:missing',sequences:['R']})).error.code).toBe('unknown_id');
 expect((await router.call('evaluate_sequences',{sequences:['R']})).error.code).toBe('invalid_input');
 expect(calls).toBe(0);
});
