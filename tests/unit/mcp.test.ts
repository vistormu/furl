import {test,expect} from 'bun:test';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {z} from 'zod';
import {inputs,outputs,settings} from '../../src/mcp/contract.ts';
// Freeze wire schemas independently of the runtime and generated domain artifacts.
test('version 1 field schemas',()=>{
 const schemas=Object.entries(inputs).map(([name,schema])=>({name,input:z.toJSONSchema(schema),output:z.toJSONSchema(outputs[name as keyof typeof inputs])}));
 expect(Bun.hash(JSON.stringify(schemas)).toString()).toMatchInlineSnapshot(`"6051236280493956288"`);
});
test('real stdio discovery, lifecycle, errors, retries and isolation',async()=>{
 const clients:Client[]=[];
 async function connect(){const c=new Client({name:'contract-test',version:'1'});clients.push(c);await c.connect(new StdioClientTransport({command:'bun',args:['src/mcp/server.ts'],stderr:'pipe'}));return c;}
 try {
  const c=await connect(),other=await connect();
  const call=async(name:string,args:Record<string,unknown>={})=>(await c.callTool({name,arguments:args})).structuredContent as any;
  const tools=await c.listTools();expect(tools.tools.map(t=>t.name).sort()).toEqual(Object.keys(inputs).sort());
  for(const t of tools.tools){expect(t.inputSchema).toEqual(z.toJSONSchema(inputs[t.name as keyof typeof inputs]) as any);expect(t.outputSchema).toEqual(z.toJSONSchema(outputs[t.name as keyof typeof inputs]) as any);}
  expect(await call('inspect_cube',{target:'missing'})).toEqual({contract_version:1,error:{code:'unknown_id',message:'unknown private target'}});
  expect(await call('create_session',{})).toEqual({contract_version:1,error:{code:'invalid_input',message:'input does not match tool schema'}});
  const {puzzles}=(await call('describe_puzzle')).result;
  const {getPuzzle}=await import('../../src/domain/builtin.ts');
  const {compileSequence}=await import('../../src/domain/sequence.ts');
  const {defaultCatalog,resolveWorkspaceMoves}=await import('../../src/domain/puzzles.ts');
  for(const info of puzzles){
   const p=getPuzzle(info.id)!;
   expect((await call('describe_puzzle',{puzzle_id:p.id})).result.puzzles[0]).toEqual(info);
   const args={request_id:crypto.randomUUID(),source:{puzzle_id:p.id}};
   const created=await call('create_session',args),s=created.result;
   expect(await call('create_session',args)).toEqual(created);
   expect((await call('create_session',{...args,source:{puzzle_id:'other'}})).error.code).toBe('request_id_reused');
   expect((await call('inspect_cube',{target:s.target})).result.position.solved).toBe(true);
   expect(((await other.callTool({name:'list_targets',arguments:{}})).structuredContent as any).result.targets).toEqual([]);
   expect((await other.callTool({name:'inspect_cube',arguments:{target:s.target}})).structuredContent).toEqual({contract_version:1,error:{code:'unknown_id',message:'unknown private target'}});
   const expression=p.thumbnailSequence;
   const comp=compileSequence({expression},[],{catalog:defaultCatalog(p)});expect(comp.ok).toBe(true);if(!comp.ok)throw Error('compile');
   const direct=p.applyMoves(p.solvedState(),resolveWorkspaceMoves(p,p.defaultPrimitives,p.defaultView,comp.moves));
   const apply={target:s.target,expected_revision:s.revision,request_id:crypto.randomUUID(),expression};
   const applied=await call('apply_sequence',apply);expect(applied.error).toBeUndefined();expect(await call('apply_sequence',apply)).toEqual(applied);
   expect((await call('inspect_cube',{target:s.target})).result.position.orbits).toEqual(direct);
   const inverse=await call('apply_sequence',{...apply,request_id:crypto.randomUUID(),expected_revision:applied.result.revision,expression:`(${expression})'`});
   expect((await call('inspect_cube',{target:s.target})).result.position.solved).toBe(true);
   const invalid=await call('apply_sequence',{...apply,request_id:crypto.randomUUID(),expected_revision:inverse.result.revision,expression:'?'});
   expect(invalid.error.code).toBe('invalid_sequence');expect(invalid.error.diagnostics[0]).toMatchObject({start:0,end:1});
   if(p.id==='3x3x3')expect({...invalid.error,diagnostics:invalid.error.diagnostics.map((d:any)=>({...d,owner:'target'}))}).toMatchInlineSnapshot(`
     {
       "code": "invalid_sequence",
       "diagnostics": [
         {
           "category": "syntax",
           "code": "bad-character",
           "end": 1,
           "incomplete": false,
           "message": "unexpected character",
           "owner": "target",
           "start": 0,
         },
       ],
       "message": "sequence compilation failed",
     }
   `);
   const closeArgs={target:s.target,expected_revision:inverse.result.revision,request_id:crypto.randomUUID()};
   const closed=await call('close_session',closeArgs);expect(closed.error).toBeUndefined();expect(await call('close_session',closeArgs)).toEqual(closed);
   expect((await call('inspect_cube',{target:s.target})).error.code).toBe('unknown_id');
  }
  const s=(await call('create_session',{request_id:'blocked',source:{puzzle_id:'mixup-3x3x3'}})).result;
  if(!s)throw Error('mixup id unavailable');
  const blocked=await call('apply_sequence',{target:s.target,expected_revision:s.revision,request_id:'block',expression:'m s'});
  expect(blocked.error).toMatchObject({code:'blocked_turn',index:1});expect(blocked.error).toMatchInlineSnapshot(`
    {
      "code": "blocked_turn",
      "index": 1,
      "message": "puzzle blocks this turn",
      "move": {
        "amount": 1,
        "family": 14,
        "reversed": false,
      },
      "reason": "the UB edge stands in the U centre across the standing slice",
    }
  `);expect(blocked.error.move).toBeDefined();expect(blocked.error.reason).toBeString();
  expect((await call('inspect_cube',{target:s.target})).result.revision).toBe(s.revision);
 } finally {await Promise.all(clients.map(c=>c.close()));}
},30000);

test('idle expiry, discovery lease, quota atomicity and receipt conflicts',async()=>{
 const {PrivateStore}=await import('../../src/mcp/store.ts');
 let now=0;
 const store=new PrivateStore(()=>now);
 const args={request_id:'create',source:{puzzle_id:'3x3x3'}};
 const created=store.call('create_session',args) as any;
 expect(created.result).toBeDefined();
 expect(store.call('create_session',{...args,source:{puzzle_id:'2x2x2'}})).toEqual({contract_version:1,error:{code:'request_id_reused',message:'request id has a different payload'}});
 now=3599999;
 expect((store.call('list_targets',{}) as any).result.targets).toHaveLength(1);
 now=3600000;
 expect(store.call('inspect_cube',{target:created.result.target})).toEqual({contract_version:1,error:{code:'unknown_id',message:'unknown private target'}});
 const tiny=new PrivateStore(()=>0,1);
 expect(tiny.call('create_session',args)).toEqual({contract_version:1,error:{code:'scratch_limit',message:'connection scratch budget exceeded'}});
 expect(tiny.sessions.size).toBe(0);expect(tiny.receipts.size).toBe(0);
 const fresh=(store.call('create_session',{...args,request_id:'fresh'}) as any).result;
 expect(store.call('apply_sequence',{target:fresh.target,expected_revision:'stale',request_id:'bad-revision',expression:'R'})).toEqual({contract_version:1,error:{code:'revision_conflict',message:'target revision changed',revision:fresh.revision}});
 now+=3599999;store.call('inspect_cube',{target:fresh.target});now+=3599999;
 expect((store.call('inspect_cube',{target:fresh.target}) as any).result).toBeDefined();
 store.clear();expect(store.sessions.size).toBe(0);expect(store.receipts.size).toBe(0);
});

test('evaluate_sequences from a puzzle with setup, filters, caps and per-candidate errors',async()=>{
 const {PrivateStore}=await import('../../src/mcp/store.ts');
 const store=new PrivateStore();
 const run=(args:object)=>store.call('evaluate_sequences',args) as any;
 const ok=run({puzzle:'3x3x3',sequences:["R U R' U'","R R'",'?','R']}).result;
 expect(ok.total).toBe(4);expect(ok.matched).toBe(4);
 expect(ok.results.map((r:any)=>r.index)).toEqual([0,1,2,3]);
 expect(ok.results[0]).toMatchObject({sequence:"R U R' U'",ok:true,turns:4,solved:false});
 expect(ok.results[0].movedPieces).toBeGreaterThan(0);
 expect(ok.results[0].cycles.every((c:any)=>typeof c.orbit==='string'&&c.lengths.every((n:number)=>n>=2))).toBe(true);
 expect(ok.results[0].twists).toBeNumber();expect(ok.results[0].flips).toBeNumber();expect(ok.results[0].centerRotations).toBeNumber();
 // a bad candidate does not fail the batch
 expect(ok.results[2]).toMatchObject({index:2,sequence:'?',ok:false});expect(ok.results[2].error).toBeString();expect(ok.results[2].solved).toBeUndefined();
 // identity sequence
 expect(ok.results[1]).toMatchObject({ok:true,solved:true,movedPieces:0,cycles:[]});
 // setup: the candidate is applied after it, so the inverse of the setup solves the cube
 const setup=run({puzzle:'3x3x3',setup:'R U F',sequences:["F' U' R'",'R']}).result;
 expect(setup.results.map((r:any)=>r.solved)).toEqual([true,false]);
 // filters
 const all=["R U R' U'","R R'",'?','R'];
 expect(run({puzzle:'3x3x3',sequences:all,filter:{okOnly:true}}).result).toMatchObject({total:4,matched:3});
 expect(run({puzzle:'3x3x3',sequences:all,filter:{solvedOnly:true}}).result.results.map((r:any)=>r.index)).toEqual([1]);
 expect(run({puzzle:'3x3x3',sequences:all,filter:{maxMovedPieces:0}}).result.results.map((r:any)=>r.index)).toEqual([1]);
 expect(run({puzzle:'3x3x3',sequences:all,filter:{maxMovedPieces:100,okOnly:true,solvedOnly:true}}).result).toMatchObject({total:4,matched:1});
 expect(run({puzzle:'3x3x3',sequences:all,filter:{solvedOnly:true,maxMovedPieces:-1}}).error.code).toBe('invalid_input');
 // blocked turns are per candidate; a blocked or invalid setup fails the call
 const blocked=run({puzzle:'mixup-3x3x3',sequences:['m s','R']}).result;
 expect(blocked.results[0]).toMatchObject({ok:false});expect(blocked.results[0].error).toContain('blocked');expect(blocked.results[1].ok).toBe(true);
 expect(run({puzzle:'mixup-3x3x3',setup:'m s',sequences:['R']}).error).toMatchObject({code:'blocked_turn',index:1});
 expect(run({puzzle:'3x3x3',setup:'?',sequences:['R']}).error.code).toBe('invalid_sequence');
 expect(run({puzzle:'nope',sequences:['R']}).error.code).toBe('unknown_id');
 // input rules: exactly one start, non-empty batch, cap of 256
 for(const bad of [{sequences:['R']},{puzzle:'3x3x3',target:'t',sequences:['R']},{target:'t',setup:'R',sequences:['R']},{puzzle:'3x3x3',sequences:[]},{puzzle:'3x3x3',sequences:['R'],extra:1}])expect(run(bad).error.code).toBe('invalid_input');
 expect(run({puzzle:'3x3x3',sequences:Array(256).fill('R')}).result.total).toBe(256);
 expect(run({puzzle:'3x3x3',sequences:Array(257).fill('R')}).error.code).toBe('invalid_input');
 expect(store.sessions.size).toBe(0);expect(store.receipts.size).toBe(0);
});
test('evaluate_sequences reports open paths apart from closed cycles on the pocket cube',async()=>{
 const {PrivateStore}=await import('../../src/mcp/store.ts');
 const store=new PrivateStore();
 const r=(store.call('evaluate_sequences',{puzzle:'pocket-cube',sequences:['D','x','D D D D']}) as any).result;
 // D moves four physical pieces, each onto cubies that are no piece's home: four one-piece paths and no cycle
 expect(r.results[0]).toMatchObject({ok:true,movedPieces:4,cycles:[],paths:[{orbit:'PIECES',lengths:[1,1,1,1]}],twists:0,flips:0,blockRotations:0});
 // x: the F centre takes the U centre's place while the U centre goes where no piece was: a two-piece path, never a 3-cycle
 const x=r.results[1];
 expect(x.paths[0].lengths).toContain(2);
 expect(x.cycles.every((c:any)=>c.lengths.every((n:number)=>n>=2))).toBe(true);
 const moved=[...x.cycles,...x.paths].flatMap((c:any)=>c.lengths).reduce((a:number,b:number)=>a+b,0);
 expect(moved).toBe(x.movedPieces-1); // the R centre turns in place, everything else moves once
 expect(r.results[2]).toMatchObject({solved:true,movedPieces:0,cycles:[],paths:[]});
});

test('evaluate_sequences on a private session never mutates it',async()=>{
 const {PrivateStore}=await import('../../src/mcp/store.ts');
 let now=0;const store=new PrivateStore(()=>now);
 const s=(store.call('create_session',{request_id:'c',source:{puzzle_id:'3x3x3'}}) as any).result;
 const applied=(store.call('apply_sequence',{target:s.target,expected_revision:s.revision,request_id:'a',expression:'R U F'}) as any).result;
 const before=JSON.stringify([...store.sessions]);
 const r=(store.call('evaluate_sequences',{target:s.target,sequences:["F' U' R'",'R','?']}) as any).result;
 expect(r.results.map((x:any)=>x.solved)).toEqual([true,false,undefined]);expect(r.results[2].ok).toBe(false);
 expect(JSON.stringify([...store.sessions])).toBe(before);
 const inspected=(store.call('inspect_cube',{target:s.target,sections:['position','playback','editor']}) as any).result;
 expect(inspected.revision).toBe(applied.revision);expect(inspected.position.solved).toBe(false);expect(inspected.editor.expression).toBe('R U F');
 expect((store.call('evaluate_sequences',{target:'missing',sequences:['R']}) as any).error).toEqual({code:'unknown_id',message:'unknown private target'});
 // read-only: it does not refresh the idle clock either
 now=3600000;expect((store.call('evaluate_sequences',{target:s.target,sequences:['R']}) as any).error.code).toBe('unknown_id');
});

test('hosted guide schemas and access', async () => {
 const {ToolRouter,hostedTools,liveInputs,liveOutputs}=await import('../../src/mcp/live.ts');
 const names=['list_guides','read_guide','write_guide','open_guide','delete_guide'] as const;
 const schemas=names.map(name=>({name,input:z.toJSONSchema(liveInputs[name]),output:z.toJSONSchema(liveOutputs[name]!)}));
 expect(Bun.hash(JSON.stringify(schemas)).toString()).toMatchInlineSnapshot(`"5601073921744193671"`);
 for(const name of names)expect(hostedTools).toContain(name);
 const calls:unknown[]=[];
 const router=new ToolRouter(undefined,{access:'observe',connection:'connected',async call(command){
  calls.push(command);
  return {ok:true,op:command.op,result:{guides:[],next_cursor:null}};
 }});
 for(const name of ['write_guide','open_guide','delete_guide'])
  expect((await router.call(name,{})).error.code).toBe('access_denied');
 expect((await router.call('list_guides',{target:'workspace'})).result.guides).toEqual([]);
 expect(calls).toEqual([{op:'list_guides',workspace_id:'workspace'}]);
 expect((await router.call('list_guides',{target:'private:session'})).error.code).toBe('unknown_id');
});

test('hosted read_guide and write_guide carry player, scratchpad and result embeds in document order', async () => {
 const {ToolRouter,liveOutputs}=await import('../../src/mcp/live.ts');
 const {compileGuideEmbeds,getPuzzle}=await import('../../src/domain/index.ts');
 const P=getPuzzle('3x3x3')!;
 const body="# Mixed\n\n```player\nR U\n```\n\n::scratchpad\n\n```result\nR (\n```\n";
 // the browser bridge's mapping of compiled embeds onto the wire
 const embeds=compileGuideEmbeds(body,{puzzleId:P.id,primitives:P.defaultPrimitives,defaultView:P.defaultView},[])
  .map(e=>({index:e.index,kind:e.kind,ok:e.ok,diagnostics:e.ok?[]:e.diagnostics}));
 const guide={guide_id:'g1',workspace_id:'w1',title:'Mixed',revision:'r1'};
 const router=new ToolRouter(undefined,{access:'edit',connection:'connected',async call(command){
  return command.op==='read_guide'
   ?{ok:true,op:command.op,result:{...guide,updated_at:1,body,embeds}}
   :{ok:true,op:command.op,result:{...guide,receipt:{request_id:'q1',replayed:false},embeds}};
 }});
 const read=await router.call('read_guide',{guide_id:'g1'});
 expect(read.error).toBeUndefined();
 expect(read.result.embeds.map((e:any)=>[e.index,e.kind,e.ok])).toEqual([[0,'player',true],[1,'scratchpad',true],[2,'result',false]]);
 expect(read.result.embeds[1].diagnostics).toEqual([]);
 expect(read.result.embeds[2].diagnostics[0].code).toBe('missing-close');
 // the advertised output schema accepts the scratchpad kind
 expect(liveOutputs.read_guide!.safeParse(read).success).toBe(true);
 const written=await router.call('write_guide',{guide_id:'g1',expected_revision:'r1',request_id:'q1',body});
 expect(written.error).toBeUndefined();
 expect(written.result.embeds.map((e:any)=>e.kind)).toEqual(['player','scratchpad','result']);
 expect(liveOutputs.write_guide!.safeParse(written).success).toBe(true);
});

test('editor settings decode legacy simplify booleans and publish canonical modes', () => {
  const editor = settings.shape.editor;
  const base = {inverse: false, mirror: null, analytics: false, speed: 1};
  expect(editor.parse({...base, simplify: true}).simplify).toBe('keep-rotations');
  expect(editor.parse({...base, simplify: false}).simplify).toBeNull();
  expect(editor.parse({...base, simplify: 'drop-rotations'}).simplify).toBe('drop-rotations');
});
