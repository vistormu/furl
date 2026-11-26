import {parse,compileLibrary,words,notation,families,type Data,type Definition,type Turn} from './api';
import {execute,snapshot,solved,applyTurn} from './puzzle';
import {targetPoses,interpolated,axes} from './render';
import fixtures from './puzzle-fixtures.json';
const equal=(actual:unknown,expected:unknown,label:string)=>{if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(`${label}: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);};
const canonical=(value:unknown)=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
function compiled(text:string,locals:Record<string,string>={},catalog?:Record<string,number>):Turn[]{const result=compileLibrary([{id:0,text,locals,links:{}}],0,10000,catalog);if(result.$!=='Compiled')throw new Error(`${text}: ${JSON.stringify(result)}`);return words(result.moves as Data);}
const near=(a:number[],b:number[],label:string)=>{if(a.some((v,i)=>Math.abs(v-b[i]!)>1e-7))throw new Error(`${label}: ${a} != ${b}`);};
export function runCases(){
  const exact:[string,string][]=[
    ['', ''],['()', ''],["R U R' U'","R U R' U'"],['(R U)0',''],['(R U)3','R U R U R U'],["(R U)3'","U' R' U' R' U' R'"],["(R U)'3","U' R' U' R' U' R'"],
    ['[R,U]',"R U R' U'"],['[R:U]',"R U R'"],['([R:U] F)2',"R U R' F R U R' F"],['R2', 'R2'],["R2'","R2'"],['(R)2','R R'],['r u f d l b','Rw Uw Fw Dw Lw Bw'],
  ];
  for(const [input,expected]of exact)equal(notation(compiled(input)),expected,'written expansion fixture');
  equal(compiled('R2').length,1,'half-turn is one primitive');equal(compiled('(R)2').length,2,'explicit repetition preserves step count');
  const bad:[string,string,number,number,boolean][]=[
    ['$', 'ExpectedName',0,1,true],['$3','ExpectedName',0,2,false],['(R','MissingClose',2,2,true],['[R,','MissingClose',3,3,true],['[R,]','MissingOperand',3,4,false],['[R]','MissingSeparator',2,3,false],['R)','WrongClose',1,2,false],['(R]','WrongClose',2,3,false],['[R,U,F]','MissingSeparator',4,5,false],['(R)-1','BadCharacter',3,4,false],['(R)1.5','BadCharacter',4,5,false],['Q','UnknownPrimitive',0,1,false],['(R)1000001','NumericLimit',3,10,false],["$name'2",'UnexpectedCount',6,7,false],['$𐐀 !','BadCharacter',4,5,false],
  ];
  for(const [text,issue,start,end,incomplete]of bad){const result=parse(text);if(result.$==='Parsed')throw new Error('invalid notation accepted');const d=result.diagnostic as Data;equal([((d.issue as Data).$),d.start,d.end,d.incomplete],[issue,start,end,incomplete],text);}
  for(const name of ['setup','A2','_temp','α','变量٣','𐐀a'])equal(notation(compiled(`$${name}`,{[name]:'R'})),'R','unicode identifier round trip');
  const unknown=compileLibrary([{id:0,text:'$Setup',locals:{setup:'R'},links:{}}],0);equal(unknown.$,'DefinitionBindingFailure','case-sensitive binding');
  const privateLibrary:Definition[]=[{id:1,text:"$setup R $setup'",locals:{setup:'R U'},links:{}},{id:2,text:'$setup $saved',locals:{setup:'F'},links:{saved:1}}];
  const privateResult=compileLibrary(privateLibrary,2);equal(privateResult.$,'Compiled','private saved locals compile');equal(notation(words(privateResult.moves as Data)),"F R U R U' R'",'caller does not capture callee locals');
  const edited=structuredClone(privateLibrary);edited[1]!.locals.setup='B';equal(notation(words(compileLibrary(edited,2).moves as Data)),"B R U R U' R'",'caller edit only changes caller');
  const missing:Definition[]=[{id:1,text:'$setup',locals:{},links:{}},{id:2,text:'$saved',locals:{setup:'F'},links:{saved:1}}];const missingResult=compileLibrary(missing,2);equal(missingResult.$,'DefinitionBindingFailure','callee cannot borrow caller local');equal((missingResult.detail as Data).issue&&((missingResult.detail as Data).issue as Data).scope,1,'missing-name diagnostic owns callee scope');
  for(const library of [
    [{id:0,text:'R',locals:{a:'$a'},links:{}}],
    [{id:0,text:'R',locals:{a:'$b',b:'$a'},links:{}}],
    [{id:1,text:'R',locals:{},links:{unused:2}},{id:2,text:'U',locals:{},links:{unused:1}}],
    [{id:0,text:'R',locals:{},links:{unused:99}}],
  ])equal(compileLibrary(library,library[0]!.id).$,'DefinitionGraphFailure','unused invalid dependency rejected');
  for(const fixture of fixtures){const turns=compiled(fixture.alg),actual=snapshot(execute(turns));equal(canonical(actual),canonical(fixture.state),`cube oracle ${fixture.alg}`);}
  const tiny=compiled('(T)3',{}, {T:0});equal(tiny.length,3,'puzzle-specific primitive token');const notCube=parse('R',{T:0});equal(notCube.$,'ParseFailed','catalog is selected per puzzle');
  let third=0;for(const turn of tiny)third=(third+turn.amount*(turn.reversed?-1:1)+3)%3;equal(third,0,'third-turn interpretation has its own order');
  // Every family must animate as a rigid turn and meet the exact Bend endpoint.
  for(const [family,name]of families.entries())for(const amount of [1,2,3])for(const reversed of [false,true]){
    const move={family,amount,reversed},before=snapshot(solved()),after=snapshot(applyTurn(solved(),move));
    const almost=interpolated(before,after,move,1-1e-10),endpoint=targetPoses(after);
    for(const [id,pose]of endpoint){const prior=almost.get(id)!;near(prior.position.toArray(),pose.position.toArray(),`${name} position`);if(1-Math.abs(prior.quaternion.dot(pose.quaternion))>1e-7)throw new Error(`${name} orientation mismatch ${id}`);}
  }
  const r:Turn={family:1,amount:1,reversed:false},before=snapshot(solved()),after=snapshot(applyTurn(solved(),r));
  near(interpolated(before,after,r,.5).get('CORNERS:0')!.position.toArray(),[1,Math.SQRT2,0],'R midpoint follows circular arc');
  const wide:Turn={family:7,amount:1,reversed:false};near(interpolated(before,snapshot(applyTurn(solved(),wide)),wide,.5).get('CENTERS:0')!.position.toArray(),[0,Math.SQRT1_2,-Math.SQRT1_2],'wide turn includes middle layer');
  const flat=Array.from({length:1000},()=> 'R').join(' ');equal(compiled(flat).length,1000,'flat composition stays balanced');
  const tooDeep=parse('('.repeat(129)+'R'+')'.repeat(129));equal(((tooDeep.diagnostic as Data).issue as Data).$,'ParseDepthLimit','nesting is bounded');
  return {writtenFixtures:exact.length,diagnosticFixtures:bad.length,unicodeNames:6,cubeFixtures:fixtures.length,animatedTransitions:families.length*3*2,privateBindings:true,unusedGraphs:true};
}
