import {ToolRouter} from './live';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {CallToolRequestSchema,ListToolsRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {z} from 'zod';
import {inputs,outputs,type Tool} from './contract.ts';
import {PrivateStore} from './store.ts';
const store=new PrivateStore();
const router=new ToolRouter(store);
const server=new Server({name:'furl',version:'1'},{capabilities:{tools:{}}});
server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:Object.entries(inputs).map(([name,input])=>({name,description:`furl: ${name}`,inputSchema:z.toJSONSchema(input) as any,outputSchema:z.toJSONSchema(outputs[name as Tool]) as any}))}));
server.setRequestHandler(CallToolRequestSchema,async request=>{
 const name=request.params.name as Tool;
 const result=Object.hasOwn(inputs,name)?await router.call(name,request.params.arguments??{}):{contract_version:1,error:{code:'invalid_input',message:'unknown tool'}};
 return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result,...(result.error?{isError:true}:{})};
});
const timer=setInterval(()=>store.sweep(),60000);timer.unref();
server.onclose=()=>{clearInterval(timer);store.clear();};
await server.connect(new StdioServerTransport());
