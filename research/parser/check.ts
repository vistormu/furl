import {strict as assert} from 'node:assert';
import {mkdir,mkdtemp,readFile,writeFile,copyFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit,devices,type Page} from 'playwright';
import {cube3x3x3} from 'cubing/puzzles';
const root=import.meta.dir,bend=process.env.BEND_BIN;if(!bend)throw new Error('set BEND_BIN and put Lean 4.34.0 on PATH');
function run(args:string[],success=true){const start=performance.now(),r=Bun.spawnSync(args,{cwd:root,env:{...process.env,BEND_NO_TELEMETRY:'1'}}),output=r.stdout.toString()+r.stderr.toString();if(success)assert.equal(r.exitCode,0,output);return {milliseconds:performance.now()-start,status:r.exitCode,output};}
await mkdir(join(root,'generated'),{recursive:true});await mkdir(join(root,'results'),{recursive:true});
const proof=run([bend,'PROOF.bend','--verdict']);run(['bun','generate-puzzle.ts']);const cubeProof=run([bend,'generated/PUZZLE-PROOF.bend','--verdict']);
for(const name of ['lex','parse','lower','resolve','bounds'])run([bend,`${name}.bend`,'-o',`generated/${name}.mjs`]);run([bend,'generated/puzzle.bend','-o','generated/puzzle.mjs']);run(['bun','node_modules/typescript/bin/tsc','--noEmit']);
const {runCases}=await import('./cases');const local=runCases();console.log('parser, private scopes, graph checks and rigid 3d poses: passed');
const {compileLibrary,words,notation,parse}=await import('./api'),{snapshot,execute}=await import('./puzzle');const puzzle=await cube3x3x3.kpuzzle();
let seed=0x9e3779b9;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
function expression(depth:number):string{if(depth===0)return ['R','U','F','Rw','M','x'][random()%6]!+['',"'",'2'][random()%3]!;const a=expression(depth-1);switch(random()%4){case 0:return `(${a})${random()%4}`;case 1:return `(${a})'`;case 2:return `[${a},${expression(depth-1)}]`;default:return `[${a}:${expression(depth-1)}]`;}}
const normalize=(value:unknown)=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
for(let i=0;i<100;i++){const text=expression(3),result=compileLibrary([{id:0,text,locals:{},links:{}}],0);assert.equal(result.$,'Compiled',text);const actual=snapshot(execute(words(result.moves as never)));const expected=Object.fromEntries(Object.entries(puzzle.algToTransformation(text).transformationData).map(([o,d])=>[o,{pieces:d.permutation,orientation:d.orientationDelta}]));assert.equal(normalize(actual),normalize(expected),text);}
// Parsing and name lowering are tested boundaries; the proof contracts stay unchanged.
const scratch=await mkdtemp(join(tmpdir(),'furl-parser-faults-'));const sources=(await readdir(root)).filter(name=>name.endsWith('.bend'));
async function reset(){for(const name of sources)await copyFile(join(root,name),join(scratch,name));}
await reset();const parserSource=await readFile(join(scratch,'parse.bend'),'utf8');await writeFile(join(scratch,'parse.bend'),parserSource.replace('case ConjugateKind{}: ConjugateText{a, b}','case ConjugateKind{}: CommutatorText{a, b}'));
assert.match(run([bend,join(scratch,'PROOF.bend'),'--verdict']).output,/ALL PROOFS CHECK/);run([bend,join(scratch,'parse.bend'),'-o',join(scratch,'wrong-parser.mjs')]);const wrongParser=(await import(pathToFileURL(join(scratch,'wrong-parser.mjs')).href)).default;
const lexed=parse('[R:U]');assert.equal(lexed.$,'Parsed');
const token=(head:unknown,tail:unknown)=>({$:'Tokens',head,tail}),mark=($:string)=>({$:'MarkToken',mark:{$},start:0,end:0});
const tokens=token(mark('SquareOpen'),token({$:'MoveToken',alias:'R',amount:1,start:0,end:1},token(mark('ColonMark'),token({$:'MoveToken',alias:'U',amount:1,start:0,end:1},token(mark('SquareClose'),{$:'NoTokens'})))));
const aliases={$:'Aliases',alias:'R',family:1,tail:{$:'Aliases',alias:'U',family:0,tail:{$:'NoAliases'}}};const wrong=wrongParser.parse(tokens,aliases,5,100,128);assert.equal(wrong.$,'Parsed');assert.throws(()=>assert.equal(wrong.expr.$,'ConjugateText'));assert.equal(wrong.expr.$,'CommutatorText');
await reset();const lower=await readFile(join(scratch,'lower.bend'),'utf8');await writeFile(join(scratch,'lower.bend'),lower.replace('Nat.is_eq(scope, owner) && String.eq(name, alias)','True{} && String.eq(name, alias)'));const scopeFault=run([bend,join(scratch,'PROOF.bend'),'--verdict'],false);assert.notEqual(scopeFault.status,0);assert.match(scopeFault.output,/private_symbol_fixture/);
console.log('100 oracle expressions and injected parser/scope faults: passed');
const build=await Bun.build({entrypoints:[join(root,'browser.ts')],target:'browser'});assert.ok(build.success,JSON.stringify(build.logs));const bundle=await build.outputs[0]!.text(),html=await readFile(join(root,'index.html'),'utf8');
const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(request){return new URL(request.url).pathname==='/app.js'?new Response(bundle,{headers:{'content-type':'text/javascript'}}):new Response(html,{headers:{'content-type':'text/html'}});}}),url=`http://127.0.0.1:${server.port}`;
type Research={snapshot:()=>unknown;state:()=>{cursor:number;length:number;valid:boolean;busy:boolean};pixels:()=>number;report:()=>unknown[];runCases:()=>unknown;frame:(i:number,p:number)=>{id:string;position:number[]}[]};
const get=(page:Page)=>page.evaluate(()=>(window as unknown as {research:Research}).research.state());
const results:unknown[]=[];
try{for(const [name,type,options]of [['chromium',chromium,{}],['firefox',firefox,{}],['webkit',webkit,{}],['android-emulation',chromium,devices['Pixel 7']!],['iphone-emulation',webkit,devices['iPhone 15']!]]as const){
 const browser=await type.launch({headless:true,...(name==='firefox'?{env:{...process.env,CFFIXED_USER_HOME:await mkdtemp(join(tmpdir(),'furl-parser-firefox-'))}}:{})});
 try{
  const context=await browser.newContext(options),page=await context.newPage(),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url);await page.waitForFunction(()=>Boolean((window as unknown as {research:Research}).research));
  const computation=await page.evaluate(()=>(window as unknown as {research:Research}).research.runCases());
  assert.ok(await page.evaluate(()=>(window as unknown as {research:Research}).research.pixels())>5000,'WebGL drew no visible cube');
  const click=(selector:string)=>'hasTouch'in options&&options.hasTouch?page.tap(selector):page.click(selector);
  assert.equal((await get(page)).length,4);for(let i=1;i<=4;i++){await click('#next');assert.equal((await get(page)).cursor,i);}
  await page.screenshot({path:join(root,'results',`${name}-cube.png`),fullPage:true});
  for(let i=3;i>=0;i--){await click('#previous');assert.equal((await get(page)).cursor,i);}
  const original=await page.evaluate(()=>(window as unknown as {research:Research}).research.snapshot());
  await click('#camera');assert.equal(normalize(await page.evaluate(()=>(window as unknown as {research:Research}).research.snapshot())),normalize(original),'camera changed exact state');
  const midpoint=await page.evaluate(()=>(window as unknown as {research:Research}).research.frame(0,.5));const corner=midpoint.find(p=>p.id==='CORNERS:0')!.position;assert.ok(Math.abs(corner[0]!-1)<1e-7&&Math.abs(corner[1]!-Math.SQRT2)<1e-7&&Math.abs(corner[2]!)<1e-7,'wrong rendered R arc');await click('#reset');
  await page.locator('#source').fill('R2');assert.equal((await get(page)).length,1);await click('#next');assert.equal((await get(page)).cursor,1);
  const lastValid=await page.evaluate(()=>(window as unknown as {research:Research}).research.snapshot());await page.locator('#source').fill('[R,');assert.equal((await get(page)).valid,false);assert.ok(await page.locator('#next').isDisabled());assert.equal(await page.locator('#status').getAttribute('data-stale'),'true');assert.equal(normalize(await page.evaluate(()=>(window as unknown as {research:Research}).research.snapshot())),normalize(lastValid));assert.match((await page.locator('#error').textContent())!,/incomplete notation/);
  await page.locator('#source').fill('$missing');assert.equal((await get(page)).valid,false);await page.locator('#source').fill('$setup $saved');assert.equal((await get(page)).valid,true);
  await page.locator('#source').fill('R U');await click('#animate');await page.locator('#source').fill('F');await page.waitForTimeout(250);assert.equal((await get(page)).cursor,0,'old animation committed after new edit');assert.equal((await get(page)).length,1);assert.equal(normalize(await page.evaluate(()=>(window as unknown as {research:Research}).research.snapshot())),normalize(original));
  await page.focus('#next');await page.keyboard.press('Enter');assert.equal((await get(page)).cursor,1);await page.locator('#step').fill('0');assert.equal((await get(page)).cursor,0);
  assert.deepEqual(errors,[]);
  await page.goto(`${url}/?fault=axis`);await page.waitForFunction(()=>Boolean((window as unknown as {research:Research}).research));const wrongArc=await page.evaluate(()=>(window as unknown as {research:Research}).research.frame(0,.5));assert.ok(Math.abs(wrongArc.find(p=>p.id==='CORNERS:0')!.position[1]!-Math.SQRT2)>1,'visual oracle failed to distinguish wrong arc');
  await page.goto(`${url}/?fault=click`);await page.waitForFunction(()=>Boolean((window as unknown as {research:Research}).research));await click('#next');assert.equal((await get(page)).cursor,0,'disconnected click fault not exposed');
  results.push({name,version:browser.version(),computation,webgl:true,visualAndInteractionFaultsDetected:true});console.log(`${name}: parser, private scopes, WebGL, animation and stale-edit checks passed`);
 }finally{await browser.close();}
}}finally{await server.stop(true);}
const lawCount=(await Promise.all(['LAWS.bend','BOUNDS-LAWS.bend','REFERENCE-LAWS.bend','generated/PUZZLE-LAWS.bend'].map(name=>readFile(join(root,name),'utf8')))).join('\n').match(/^law /gm)!.length;
const measurements={laws:lawCount,proofMilliseconds:proof.milliseconds,cubeProofMilliseconds:cubeProof.milliseconds,bundleBytes:new TextEncoder().encode(bundle).length,local,oracleExpressions:100,browsers:results,faults:{parser:'runtime test detected; semantic proof gate does not cover parsing',privateScope:'proof gate rejected',visualAxis:'rendered-pose assertion distinguished',click:'cursor assertion distinguished'}};
await Bun.write(join(root,'results/measurements.json'),JSON.stringify(measurements,null,2)+'\n');console.log(JSON.stringify(measurements,null,2));
