import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {WebStandardStreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {CallToolRequestSchema,ListToolsRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {z} from 'zod';
import {ToolRouter,hostedTools,liveInputs,liveOutputs} from '../src/mcp/live';
import {PrivateStore} from '../src/mcp/store';
import type {ConnectionStore} from './store';
import type {createRelay} from './relay';
export function createMcpHttp(options:{connections:ConnectionStore;relay:ReturnType<typeof createRelay>;now?:()=>number;trustProxy?:boolean}){
 const failures=new Map<string,number[]>(),now=options.now??Date.now;
 let lastSweep=0;
 const error=(status:number,code:string,reason:string,message:string,headers:Record<string,string>={})=>Response.json({contract_version:1,error:{code,reason,message}},{status,headers:{'cache-control':'no-store',...headers}});
 const scratch=new Map<string,PrivateStore>();
 return {revoke(id:string){scratch.get(id)?.clear();scratch.delete(id);},async handle(request:Request,address?:string):Promise<Response>{
  if(request.method!=='POST')return error(405,'invalid_input','bad_frame','use POST',{Allow:'POST'});
  if(request.headers.has('origin'))return error(403,'access_denied','origin','browser origins are not accepted');
  const time=now();if(time-lastSweep>=60000){lastSweep=time;for(const [ip,times] of failures){const recent=times.filter(t=>time-t<60000);if(recent.length)failures.set(ip,recent);else failures.delete(ip);}}
  const key=(options.trustProxy??process.env.FURL_TRUST_PROXY==='1')?request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()||address||'unknown':address||'unknown';
  const header=request.headers.get('authorization'),match=header?.match(/^Bearer ([^\s]+)$/);
  const row=match?options.connections.authenticate(match[1]!,time):null;
  if(!row){if(header!==null){const recent=(failures.get(key)??[]).filter(t=>time-t<60000);if(recent.length>=60)return error(429,'access_denied','rate_limited','too many failed tokens',{'Retry-After':String(Math.max(1,Math.ceil((recent[0]!+60000-time)/1000)))});recent.push(time);failures.set(key,recent);if(failures.size>10000)failures.delete(failures.keys().next().value!);}return error(401,'access_denied','bad_token','invalid or missing token',{'WWW-Authenticate':'Bearer realm="furl"'});}
  if(row.last_used_at===time)options.relay.connectionsChanged(row.device_id);
  let store=scratch.get(row.id);
  if(!store){store=new PrivateStore(now);scratch.set(row.id,store);}
  const cap=1024*1024;if(Number(request.headers.get('content-length'))>cap)return error(413,'invalid_input','bad_frame','request too large');
  const reader=request.body?.getReader();let size=0;const chunks:Uint8Array[]=[];
  if(reader){for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>cap){await reader.cancel();return error(413,'invalid_input','bad_frame','request too large');}chunks.push(value);}}
  let parsedBody:unknown;try{parsedBody=JSON.parse(Buffer.concat(chunks).toString());}catch{return error(400,'invalid_input','bad_frame','body is not json');}
  const server=new Server({name:'furl',version:'1'},{capabilities:{tools:{}}});
  const router=new ToolRouter(store,options.relay.link(row));
  server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:hostedTools.map(name=>({name,description:`furl: ${name}`,inputSchema:z.toJSONSchema((liveInputs as any)[name]) as any,outputSchema:{...z.toJSONSchema(liveOutputs[name]!),type:'object'} as any}))}));
  server.setRequestHandler(CallToolRequestSchema,async r=>{if(scratch.get(row.id)!==store)throw new Error('connection revoked');const result=hostedTools.includes(r.params.name)?await router.call(r.params.name,r.params.arguments??{}):{contract_version:1,error:{code:'invalid_input',message:'unknown tool'}};return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result,...(result.error?{isError:true}:{})};});
  const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
  try{await server.connect(transport);return await transport.handleRequest(request,{parsedBody});}finally{await server.close();}
 }};
}
