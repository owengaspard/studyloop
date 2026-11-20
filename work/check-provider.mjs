import 'dotenv/config';
const key=process.env.OPENROUTER_API_KEY;
const model=process.env.OPENROUTER_MODEL;
const catalog=await fetch('https://openrouter.ai/api/v1/models').then(r=>r.json());
console.log(JSON.stringify({model,catalogMatch:catalog.data?.find(m=>m.id===model)?.id||null,related:catalog.data?.filter(m=>m.id.includes('llama-3.3')||m.id==='openrouter/free').map(m=>({id:m.id,parameters:m.supported_parameters}))}));
for(const jsonMode of [true,false]){
const r=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({model,max_tokens:30,...(jsonMode?{response_format:{type:'json_object'}}:{}),messages:[{role:'user',content:'Return only JSON: {"ok":true}'}]})});
const b=await r.json();console.log(JSON.stringify({jsonMode,status:r.status,error:b.error?.message?.split(key).join('[REDACTED]'),output:b.choices?.[0]?.message?.content}));
}
