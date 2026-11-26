import {strict as assert} from 'node:assert';
import {mkdir,mkdtemp,readFile,writeFile,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit,devices} from 'playwright';
const root=import.meta.dir,bend=process.env.BEND_BIN;
if(!bend)throw new Error('set BEND_BIN and put Lean 4.34.0 on PATH');
function run(args:string[],success=true){const start=performance.now();const r=Bun.spawnSync(args,{cwd:root,env:{...process.env,BEND_NO_TELEMETRY:'1'}});const output=r.stdout.toString()+r.stderr.toString();if(success)assert.equal(r.exitCode,0,output);return {status:r.exitCode,output,milliseconds:performance.now()-start};}
await mkdir(join(root,'generated'),{recursive:true});await mkdir(join(root,'results'),{recursive:true});
assert.match(run([bend,'version']).output,/2\.0\.40/);
const verdict=run([bend,'PROOF.bend','--verdict']);assert.match(verdict.output,/ALL PROOFS CHECK/);
for(const module of ['core','bounds','resolve'])run([bend,`${module}.bend`,'-o',`generated/${module}.mjs`]);
run(['bun','node_modules/typescript/bin/tsc','--noEmit']);
const {runCases}=await import('./cases');
const local=runCases();console.log('bun: sequence semantics, references and limits passed');
const scratch=await mkdtemp(join(tmpdir(),'furl-sequence-faults-'));
const files=['core.bend','bounds.bend','resolve.bend','LAWS.bend','PROOF.bend','semantics.bend','BOUNDS-LAWS.bend','BOUNDS-PROOF.bend','reference-model.bend','REFERENCE-LAWS.bend','REFERENCE-PROOF.bend'];
async function reset(){for(const file of files)await copyFile(join(root,file),join(scratch,file));}
await reset();
const core=await readFile(join(scratch,'core.bend'),'utf8');
await writeFile(join(scratch,'core.bend'),core.replace('case Inverse{body}: expand(body, opposite(d))','case Inverse{body}: expand(body, d)'));
const logic=run([bend,join(scratch,'PROOF.bend'),'--verdict'],false);
assert.notEqual(logic.status,0);assert.match(logic.output,/expansion_preserves_effect|visit_preserves_meaning/);
await reset();
const bound=await readFile(join(scratch,'bounds.bend'),'utf8');
const backwards='case C.Backward{}: Tasks{Visit{b, C.Backward{}, depth}, Tasks{Visit{a, C.Backward{}, depth}, tail}}';
const incorrect='case C.Backward{}: Tasks{Visit{a, C.Backward{}, depth}, Tasks{Visit{b, C.Backward{}, depth}, tail}}';
assert.ok(bound.includes(backwards));await writeFile(join(scratch,'bounds.bend'),bound.replace(backwards,incorrect));
// The strengthened gate must reject the bounded-ordering fault itself.
const boundedFault=run([bend,join(scratch,'PROOF.bend'),'--verdict'],false);
assert.notEqual(boundedFault.status,0);assert.match(boundedFault.output,/pair_tasks|visit_preserves_meaning/);
run([bend,join(scratch,'bounds.bend'),'-o',join(scratch,'wrong-bounds.mjs')]);
const wrongBounds=(await import(pathToFileURL(join(scratch,'wrong-bounds.mjs')).href)).default;
const expr={$:'Then',first:{$:'Atom',move:{$:'Spin'}},second:{$:'Atom',move:{$:'Swap'}}};
const wrongResult=wrongBounds.bounded(expr,{$:'Backward'},100,128,100);
assert.equal(wrongResult.$,'Expanded');assert.throws(()=>assert.equal(wrongResult.moves.move.$,'Unswap'));
await reset();
const resolver=await readFile(join(scratch,'resolve.bend'),'utf8');
await writeFile(join(scratch,'resolve.bend'),resolver.replace('on_reference(contains(key, path),','on_reference(False{},'));
const cycleFault=run([bend,join(scratch,'PROOF.bend'),'--verdict'],false);
assert.notEqual(cycleFault.status,0);assert.match(cycleFault.output,/visit_meaning|cycle_rejected/);
run([bend,join(scratch,'resolve.bend'),'-o',join(scratch,'wrong-resolve.mjs')]);
const wrongResolver=(await import(pathToFileURL(join(scratch,'wrong-resolve.mjs')).href)).default;
const key={$:'LocalKey',id:0},reference={$:'Reference',key};
const cycle=wrongResolver.resolve(reference,{$:'Binding',key,value:reference,tail:{$:'NoBindings'}},100,128);
assert.equal(cycle.$,'Failed');assert.throws(()=>assert.equal(cycle.reason.$,'ReferenceCycle'));assert.equal(cycle.reason.$,'ResolveWork');
console.log('injected expression, bounded-ordering and cycle-detection faults: detected');
const built=await Bun.build({entrypoints:[join(root,'browser.ts')],target:'browser'});
assert.ok(built.success,JSON.stringify(built.logs));const bundle=await built.outputs[0]!.text();
const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(request){return new URL(request.url).pathname==='/app.js'?new Response(bundle,{headers:{'content-type':'text/javascript'}}):new Response('<!doctype html><title>sequence research</title><script type="module" src="/app.js"></script>',{headers:{'content-type':'text/html'}});}});
const results:unknown[]=[];
try{
  for(const [name,type,options] of [['chromium',chromium,{}],['firefox',firefox,{}],['webkit',webkit,{}],['android-emulation',chromium,devices['Pixel 7']!],['iphone-emulation',webkit,devices['iPhone 15']!]] as const){
    const browser=await type.launch({headless:true,...(name==='firefox'?{env:{...process.env,CFFIXED_USER_HOME:await mkdtemp(join(tmpdir(),'furl-sequence-firefox-'))}}:{})});
    try{const context=await browser.newContext(options),page=await context.newPage();const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(`http://127.0.0.1:${server.port}`);await page.waitForFunction(()=>Boolean((window as unknown as {runSequenceResearch:unknown}).runSequenceResearch));
      const result=await page.evaluate(()=>(window as unknown as {runSequenceResearch:()=>unknown}).runSequenceResearch());assert.deepEqual(errors,[]);results.push({name,version:browser.version(),result});console.log(`${name}: passed`);
    }finally{await browser.close();}
  }
}finally{await server.stop(true);}
const measurements={proofMilliseconds:verdict.milliseconds,lawCount:(await Promise.all(['LAWS.bend','BOUNDS-LAWS.bend','REFERENCE-LAWS.bend'].map(file=>readFile(join(root,file),'utf8')))).join('\n').match(/^law /gm)!.length,bundleBytes:new TextEncoder().encode(bundle).length,local,browsers:results,faults:{wrongInverse:'proof rejected',boundedOrder:'proof and runtime test rejected',cycleDetection:'proof and runtime test rejected'}};
await Bun.write(join(root,'results/measurements.json'),JSON.stringify(measurements,null,2)+'\n');console.log(JSON.stringify(measurements,null,2));
