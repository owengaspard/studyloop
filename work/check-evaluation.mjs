import 'dotenv/config';
import {createAgent} from '../server/agent.js';
const agent=createAgent({fetchImpl:async(...args)=>{const r=await fetch(...args);const body=await r.clone().json(); console.log(JSON.stringify({status:r.status,servedModel:body.model,finish:body.choices?.[0]?.finish_reason,content:body.choices?.[0]?.message?.content,error:body.error?.code}));return r;}});
try{console.log(await agent.evaluate({mode:'live',prompt:'Solve 2x + 4 = 10',answer:'x = 3',solution:'Subtract 4 from both sides, then divide by 2.',sources:[]},'x = 5','I subtracted 4 from only the left side: 2x = 10, so x = 5.'));}catch(e){console.log('EVALUATION_FAIL',e.message);process.exitCode=1;}
