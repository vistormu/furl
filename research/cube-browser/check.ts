import {strict as assert} from 'node:assert';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit,devices,type Page} from 'playwright';
import {cube3x3x3} from 'cubing/puzzles';
import * as geometry from './geometry';
import {decode,encode,turn as bendTurn,type BendCore} from './bend-adapter';
import {parse,inverse,sequence,affected,type Snapshot,type Move} from './shared';
import fixtures from './fixtures.json';

const root=import.meta.dir, bend=process.env.BEND_BIN;
if(!bend)throw new Error('set BEND_BIN to the Bend 2.0.40 executable and put Lean 4.34.0 on PATH');
const measurements:Record<string,unknown>={};
function run(command:string[],expectSuccess=true) {
  const start=performance.now();
  const r=Bun.spawnSync(command,{cwd:root,env:{...process.env,BEND_NO_TELEMETRY:'1'}});
  const output=r.stdout.toString()+r.stderr.toString();
  if(expectSuccess)assert.equal(r.exitCode,0,output);
  return {milliseconds:performance.now()-start,status:r.exitCode,output};
}
assert.match(run([bend,'version']).output,/2\.0\.40/);
measurements.generate=run(['bun','generate.ts']).milliseconds;
measurements.types=run(['bun','node_modules/typescript/bin/tsc','--noEmit']).milliseconds;
const proofs=run([bend,'generated/PROOF.bend','--verdict']);
assert.match(proofs.output,/ALL PROOFS CHECK/); measurements.proofMs=proofs.milliseconds;
measurements.emitMs=run([bend,'generated/core.bend','-o','generated/core.mjs']).milliseconds;
const core=(await import(pathToFileURL(join(root,'generated/core.mjs')).href)).default as BendCore;
const puzzle=await cube3x3x3.kpuzzle();
function oracle(alg:string):Snapshot {
  return Object.fromEntries(Object.entries(puzzle.algToTransformation(alg).transformationData).map(([o,d])=>[o,{pieces:d.permutation,orientation:d.orientationDelta}])) as Snapshot;
}
function bendResult(moves:Move[]) {let s=core.solved();for(const m of moves)s=bendTurn(core,s,m);return decode(s);}
function tsResult(moves:Move[]) {let s=geometry.solved();for(const m of moves)s=geometry.turn(s,m);return geometry.snapshot(s);}
for(const fixture of fixtures) {
  const expected=fixture.state as Snapshot,moves=parse(fixture.alg);
  assert.deepEqual(oracle(fixture.alg),expected,`frozen fixture drift: ${fixture.alg}`);
  assert.deepEqual(bendResult(moves),expected,`bend fixture: ${fixture.alg}`);
  assert.deepEqual(tsResult(moves),expected,`typescript fixture: ${fixture.alg}`);
  assert.deepEqual(decode(encode(expected)),expected,'boundary round trip');
  // Actually execute inverse turns from the final state, checking every prefix.
  let b=core.solved(),t=geometry.solved();
  for(const m of moves){b=bendTurn(core,b,m);t=geometry.turn(t,m);}
  for(let i=moves.length-1;i>=0;i--){
    b=bendTurn(core,b,inverse(moves[i]!));t=geometry.turn(t,inverse(moves[i]!));
    const prior=oracle(moves.slice(0,i).join(' '));
    assert.deepEqual(decode(b),prior);assert.deepEqual(geometry.snapshot(t),prior);
  }
}
// Deterministic corpus, generated without consulting either implementation.
let seed=0x5eed; const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
const tokens=[...'URFDLB'].flatMap(f=>['',"'",'2'].map(s=>`${f}${s}` as Move));
for(let n=0;n<100;n++) {
  const moves=Array.from({length:1+random()%48},()=>tokens[random()%tokens.length]!);
  const expected=oracle(moves.join(' '));
  assert.deepEqual(bendResult(moves),expected,`bend corpus ${n}`);
  assert.deepEqual(tsResult(moves),expected,`typescript corpus ${n}`);
}
assert.throws(()=>parse('Q'),/face turns/);
assert.throws(()=>decode({...core.solved(),c0s0:undefined} as never),/field/);
assert.throws(()=>decode({...core.solved(),c0s0:4}),/identity/);
const scratch=await mkdtemp(join(tmpdir(),'furl-cube-faults-'));
const source=await readFile(join(root,'generated/core.bend'),'utf8');
for(const file of ['LAWS.bend','PROOF.bend'])await writeFile(join(scratch,file),await readFile(join(root,'generated',file)));
// A no-op R and R inverse still satisfy inverse and fourth-power laws.
// The frozen full-state commutator law must reject them.
const broken=source.replace(/def r(?:_inverse)?\(s: State\) -> State:\n[\s\S]*?(?=\ndef |$)/g,match=>`${match.split('\n')[0]}\n  s\n`);
assert.notEqual(broken,source);
await writeFile(join(scratch,'core.bend'),broken);
const rejected=run([bend,join(scratch,'PROOF.bend'),'--verdict'],false);
assert.notEqual(rejected.status,0);assert.match(rejected.output,/SOME PROOFS FAIL/);
assert.match(rejected.output,/expected_commutator/);
measurements.logicFault={status:rejected.status,expectedLaw:'expected_commutator'};
console.log('20 laws, 9 frozen states, 100 corpus sequences, inverse steps and boundary guards: passed');

const buildStart=performance.now();
const built=await Bun.build({entrypoints:[join(root,'browser.ts')],target:'browser',minify:false});
assert.ok(built.success,JSON.stringify(built.logs));
const bundle=await built.outputs[0]!.text(),html=await readFile(join(root,'index.html'),'utf8');
measurements.browserBundle={milliseconds:performance.now()-buildStart,bytes:new TextEncoder().encode(bundle).length};
measurements.emittedBytes=(await Bun.file(join(root,'generated/core.mjs')).stat()).size;
const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(request){
  return new URL(request.url).pathname==='/app.js'?new Response(bundle,{headers:{'content-type':'text/javascript'}}):new Response(html,{headers:{'content-type':'text/html'}});
}});
const url=`http://127.0.0.1:${server.port}`;
const expectedAt=(index:number)=>fixtures.find(f=>f.alg===sequence.slice(0,index).join(' '))!.state as Snapshot;
async function actual(page:Page):Promise<Snapshot> {return page.evaluate(()=> (window as unknown as {research:{snapshot:()=>Snapshot}}).research.snapshot());}
async function verify(page:Page,index:number) {
  const expected=expectedAt(index);
  assert.deepEqual(await actual(page),expected,`browser step ${index}`);
  assert.equal(await page.locator('#cursor').textContent(),`${index} / 4`);
  assert.equal(await page.locator('#previous').isDisabled(),index===0);
  assert.equal(await page.locator('#next').isDisabled(),index===4);
  assert.equal(await page.locator('#error').textContent(),'');
  assert.deepEqual(JSON.parse((await page.locator('#effects').textContent())!),affected(expected));
  const visible=await page.locator('svg g[data-slot]').evaluateAll(nodes=>nodes.map(n=>({slot:n.getAttribute('data-slot')!,piece:n.getAttribute('data-piece')!,orientation:Number(n.getAttribute('data-orientation')),affected:n.getAttribute('data-affected')==='true',fill:n.querySelector('rect')!.getAttribute('fill'),text:n.querySelector('text')!.textContent})));
  assert.equal(visible.length,54);
  for(const cell of visible) {
    const [o,i]=cell.slot.split(':') as [keyof Snapshot,string,string],pos=Number(i);
    assert.equal(cell.piece,`${o}:${expected[o].pieces[pos]}`);
    assert.equal(cell.orientation,expected[o].orientation[pos]);
    assert.equal(cell.affected,expected[o].pieces[pos]!==pos||expected[o].orientation[pos]!==0);
  }
  // Independent visible-sticker fixture: after R, the UFR corner's U sticker is green.
  if(index===1)assert.equal(visible.find(c=>c.slot==='CORNERS:0:0')!.fill,'#299d5b');
  assert.equal((await page.locator('[data-center-mark="R"]').getAttribute('transform'))!.split(',')[0],`rotate(${90*expected.CENTERS.orientation[3]!}`);
}
const browserResults:unknown[]=[];
await mkdir(join(root,'results'),{recursive:true});
try {
  for(const [name,type,contextOptions] of [
    ['chromium',chromium,{}],['firefox',firefox,{}],['webkit',webkit,{}],
    ['android-emulation',chromium,devices['Pixel 7']!],['iphone-emulation',webkit,devices['iPhone 15']!],
  ] as const) {
    // macOS app-data lookup must stay inside a disposable directory.
    const browser=await type.launch({headless:true,...(name==='firefox'?{env:{...process.env,CFFIXED_USER_HOME:await mkdtemp(join(tmpdir(),'furl-firefox-appdata-'))}}:{})});
    try {
      const context=await browser.newContext(contextOptions),page=await context.newPage();
      const click=(selector:string)=>'hasTouch' in contextOptions&&contextOptions.hasTouch?page.tap(selector):page.click(selector);
      const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
      const started=performance.now();
      await page.goto(url);await page.waitForFunction(()=>Boolean((window as unknown as {research:unknown}).research));
      for(const engine of ['bend','typescript']) {
        for(const fixture of fixtures) {
          const state=await page.evaluate(({engine,moves})=>(window as unknown as {research:{evaluateSequence:(engine:string,moves:Move[])=>Snapshot}}).research.evaluateSequence(engine,moves),{engine,moves:parse(fixture.alg)});
          assert.deepEqual(state,fixture.state,`${name} ${engine} full-state fixture ${fixture.alg}`);
        }
      }
      for(const engine of ['bend','typescript']) {
        await page.selectOption('#engine',engine);await verify(page,0);
        for(let i=1;i<=4;i++){await click('#next');await verify(page,i);}
        await page.screenshot({path:join(root,'results',`${name}-${engine}.png`),fullPage:true});
        for(let i=3;i>=0;i--){await click('#previous');await verify(page,i);}
        await page.locator('#step').fill('3');await verify(page,3);
        await click('#reset');await verify(page,0);
        // Exercise keyboard focus and the same handler independently of pointer clicks.
        await page.focus('#next');await page.keyboard.press('Enter');await verify(page,1);
      }
      assert.deepEqual(errors,[]);
      // The same normal-state assertion must detect the intentionally disconnected click handler.
      await page.goto(`${url}/?fault=click`);await page.waitForFunction(()=>Boolean((window as unknown as {research:unknown}).research));
      await click('#next');
      await assert.rejects(()=>verify(page,1),/browser step 1/);
      // A bad adapter that drops twists must fail the exact state assertion.
      await page.goto(`${url}/?fault=boundary`);await page.waitForFunction(()=>Boolean((window as unknown as {research:unknown}).research));
      await click('#next');
      await assert.rejects(()=>verify(page,1),/browser step 1/);
      browserResults.push({name,version:browser.version(),engines:2,milliseconds:performance.now()-started,faultsDetected:['click','boundary']});
      console.log(`${name} (${browser.version()}): both engines, inverse stepping, scrub/reset, viewer and faults passed`);
    } finally {await browser.close();}
  }
} finally {await server.stop(true);}
measurements.browsers=browserResults;
// Warm execution comparison only, including adapter calls but decoding once per run.
function sample(engine:'bend'|'typescript') {
  const start=performance.now();
  let raw=core.solved(),geo=geometry.solved();
  for(let i=0;i<10000;i++){const m=tokens[i%tokens.length]!;if(engine==='bend')raw=bendTurn(core,raw,m);else geo=geometry.turn(geo,m);}
  const result=engine==='bend'?decode(raw):geometry.snapshot(geo);
  return {milliseconds:performance.now()-start,result};
}
for(let i=0;i<2;i++){sample('bend');sample('typescript');}
const timing={bend:[] as number[],typescript:[] as number[]};
for(let i=0;i<5;i++) {
  const b=sample('bend'),t=sample('typescript');assert.deepEqual(b.result,t.result);
  timing.bend.push(b.milliseconds);timing.typescript.push(t.milliseconds);
}
measurements.bun10000TurnsMs=timing;
await Bun.write(join(root,'results','measurements.json'),JSON.stringify(measurements,null,2)+'\n');
console.log(JSON.stringify(measurements,null,2));
