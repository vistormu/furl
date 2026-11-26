import lexModule from './generated/lex.mjs';
import parseModule from './generated/parse.mjs';
import lowerModule from './generated/lower.mjs';
import resolveModule from './generated/resolve.mjs';
import boundsModule from './generated/bounds.mjs';
export type Data={$:string;[field:string]:unknown};
export const module=(raw:unknown)=>raw as Record<string,(...args:unknown[])=>Data>;
const lexer=module(lexModule),parser=module(parseModule),compiler=module(lowerModule),resolver=module(resolveModule),expander=module(boundsModule);
export const families=['U','R','F','D','L','B','Uw','Rw','Fw','Dw','Lw','Bw','M','E','S','x','y','z'];
const aliases=Object.fromEntries(families.map((name,id)=>[name,id]));
for(const [id,name] of families.entries())if(name.endsWith('w'))aliases[name[0]!.toLowerCase()]=id;
export const cubeCatalog=aliases;
const markTags:Record<string,string>={'(':'ParenOpen',')':'ParenClose','[':'SquareOpen',']':'SquareClose',',':'CommaMark',':':'ColonMark',"'":'PrimeMark'};
const tag=($:string,fields:Record<string,unknown>={}):Data=>({$,...fields});
export function list(items:unknown[],cons:string,end:string,head='head',tail='tail'):Data {
  return items.reduceRight<Data>((rest,item)=>tag(cons,{[head]:item,[tail]:rest}),tag(end));
}
function runes(text:string):Data {
  const values:Data[]=[];let start=0;
  for(const char of text){const end=start+char.length;let kind:Data;
    if(/\s/u.test(char))kind=tag('SpaceRune');
    else if(char==='$')kind=tag('DollarRune');
    else if(markTags[char])kind=tag('MarkRune',{mark:tag(markTags[char]!)});
    else if(/[0-9]/u.test(char))kind=tag('DigitRune',{digit:Number(char)});
    else if(/[\p{L}_]/u.test(char))kind=tag('LetterRune');
    else if(/\p{Nd}/u.test(char))kind=tag('NameDigitRune');
    else kind=tag('BadRune');
    values.push(tag('Rune',{char,kind,start,end}));start=end;
  }
  return list(values,'Runes','NoRunes');
}
export function parse(text:string,catalog:Record<string,number>=cubeCatalog):Data {
  if(text.length>32768)throw new Error('research text-size envelope');
  for(const [alias,family] of Object.entries(catalog))if(!alias||!Number.isSafeInteger(family)||family<0)throw new Error('invalid puzzle catalog');
  if(Object.keys(catalog).length>64)throw new Error('research catalog-size envelope');
  const lexed=lexer.lex!(runes(text),text.length,4*text.length+8);
  if(lexed.$!=='Lexed')return lexed;
  const entries=Object.entries(catalog).map(([alias,family])=>({alias,family}));
  const table=entries.reduceRight<Data>((tail,row)=>tag('Aliases',{...row,tail}),tag('NoAliases'));
  return parser.parse!(lexed.tokens,table,text.length,4*text.length+8,128);
}
export type Definition={id:number;text:string;locals:Record<string,string>;links:Record<string,number>};
export type Turn={family:number;amount:number;reversed:boolean};
export function words(moves:Data):Turn[]{
  const result:Turn[]=[];let node=moves;
  while(node.$==='Next'){if(result.length>100000)throw new Error('research output envelope');const move=node.move as Data;result.push({family:move.family as number,amount:move.amount as number,reversed:move.reversed as boolean});node=node.tail as Data;}
  if(node.$!=='End')throw new Error('invalid emitted moves');return result;
}
export function compileLibrary(definitions:Definition[],active:number,output=10000,catalog=cubeCatalog):Data {
  if(definitions.length>100)throw new Error('research definition envelope');
  if(!Number.isSafeInteger(output)||output<0||output>100000)throw new Error('research output envelope');
  const totalText=definitions.reduce((n,d)=>n+d.text.length+Object.values(d.locals).reduce((sum,text)=>sum+text.length,0),0);
  if(totalText>65536||definitions.reduce((n,d)=>n+Object.keys(d.locals).length+Object.keys(d.links).length,0)>1000)throw new Error('research total input envelope');
  const ids=new Set<number>(),symbolRows:Data[]=[],roots=new Map<number,Data>(),localRows:{scope:number;name:string;id:number;text:string}[]=[];
  for(const def of definitions){
    if(!Number.isSafeInteger(def.id)||def.id<0||ids.has(def.id))throw new Error('invalid or duplicate sequence identity');ids.add(def.id);
    if(Object.keys(def.locals).length+Object.keys(def.links).length>1000)throw new Error('research binding envelope');
    const names=new Set<string>();let index=0;
    for(const [name,text] of Object.entries(def.locals)){
      if(!/^[\p{L}_][\p{L}\p{Nd}_]*$/u.test(name)||names.has(name))throw new Error('invalid binding name');names.add(name);
      const key=tag('LocalKey',{scope:def.id,id:index});symbolRows.push(tag('Symbols',{scope:def.id,name,key}));localRows.push({scope:def.id,name,id:index++,text});
    }
    for(const [name,target] of Object.entries(def.links)){
      if(!/^[\p{L}_][\p{L}\p{Nd}_]*$/u.test(name)||names.has(name)||!Number.isSafeInteger(target)||target<0)throw new Error('invalid linked binding');names.add(name);
      symbolRows.push(tag('Symbols',{scope:def.id,name,key:tag('SavedKey',{id:target})}));
    }
  }
  const symbols=symbolRows.reduceRight<Data>((tail,row)=>({...row,tail}),tag('NoSymbols'));
  function lower(text:string,scope:number):Data {
    const parsed=parse(text,catalog);if(parsed.$!=='Parsed')return tag('DefinitionParseFailure',{scope,detail:parsed});
    const lowered=compiler.lower!(parsed.expr,scope,symbols,100000);return lowered.$==='Lowered'?lowered:tag('DefinitionBindingFailure',{scope,detail:lowered});
  }
  const bindingRows:Data[]=[];
  for(const row of localRows){const lowered=lower(row.text,row.scope);if(lowered.$!=='Lowered')return lowered;bindingRows.push(tag('Binding',{key:tag('LocalKey',{scope:row.scope,id:row.id}),value:lowered.source}));}
  for(const def of definitions){const lowered=lower(def.text,def.id);if(lowered.$!=='Lowered')return lowered;roots.set(def.id,lowered.source as Data);bindingRows.push(tag('Binding',{key:tag('SavedKey',{id:def.id}),value:lowered.source}));}
  if(!roots.has(active))throw new Error('missing active sequence');
  const env=bindingRows.reduceRight<Data>((tail,row)=>({...row,tail}),tag('NoBindings'));
  const graphRows=bindingRows.map(row=>{const key=row.key as Data;return key.$==='SavedKey'?{...row,value:compiler.graph_source!(symbols,key.id,row.value)}:row;});
  const graphEnv=graphRows.reduceRight<Data>((tail,row)=>({...row,tail}),tag('NoBindings'));
  // Validate every stored dependency, including unused locals and library aliases.
  for(const row of bindingRows){const validation=resolver.resolve!(tag('Reference',{key:row.key}),graphEnv,20000,128);if(validation.$!=='Resolved')return tag('DefinitionGraphFailure',{key:row.key,detail:validation});}
  const resolved=resolver.resolve!(roots.get(active),env,20000,128);if(resolved.$!=='Resolved')return resolved;
  const expanded=expander.bounded!(resolved.expr,tag('Forward'),100000,128,output);
  return expanded.$==='Expanded'?tag('Compiled',{moves:expanded.moves}):expanded;
}
export function notation(turns:Turn[],catalog=families):string {
  return turns.map(move=>`${catalog[move.family]}${move.amount===1?'':move.amount}${move.reversed?"'":''}`).join(' ');
}
