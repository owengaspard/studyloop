import 'dotenv/config';
import {createDb} from '../server/db.js';
import {createAgent} from '../server/agent.js';
import {createBudget} from '../server/budget.js';
import {createApp} from '../server/app.js';
const budget=createBudget({filename:'data/usage.sqlite',limitUsd:.02});
let calls=0;
const agent=createAgent({budget,fetchImpl:async(...args)=>{const r=await fetch(...args);const b=await r.clone().json();console.log(JSON.stringify({call:++calls,status:r.status,costUsd:b.usage?.cost,model:b.model}));return r;}});
const db=createDb(':memory:');const app=createApp({db,agent});const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const base=`http://127.0.0.1:${server.address().port}/api`;
async function req(path,body){const r=await fetch(base+path,body===undefined?{}:body instanceof FormData?{method:'POST',body}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw new Error(`${r.status}: ${data.error}`);return data;}
try{
 const c=await req('/courses',{name:'Live integration check — linear equations'});
 const form=new FormData();form.append('file',new Blob(['Linear equations preserve equality. Apply the same operation to both sides. To solve 2x + 4 = 10, subtract 4 from both sides, giving 2x = 6. Then divide both sides by 2, giving x = 3. Changing only one side is an error. Focus only on balancing linear equations.']),'notes.txt');await req(`/courses/${c.id}/materials`,form);
 console.log('Created isolated test course and uploaded notes.');
 const first=await req(`/courses/${c.id}/next`,{});console.log(JSON.stringify({stage:'question',concepts:first.course.concepts.map(c=>c.name),prompt:first.question.prompt,mode:first.question.mode}));
 const graded=await req(`/courses/${c.id}/answer`,{questionId:first.question.id,answer:'x = 5',work:'I subtracted the constant from only the left side and left the right side unchanged, then divided by the coefficient.'});console.log(JSON.stringify({stage:'evaluation',feedback:graded.feedback,attempts:graded.course.attempts.length}));
 const next=await req(`/courses/${c.id}/next`,{});console.log(JSON.stringify({stage:'adaptation',plan:next.course.logs.filter(l=>l.stage==='Plan').at(-1)?.summary,prompt:next.question?.prompt}));
 console.log('LIVE_LOOP_PASS',JSON.stringify(budget.status()));
}catch(e){console.log('LIVE_LOOP_FAIL',e.message);process.exitCode=1;}finally{await new Promise(r=>server.close(r));db.close();budget.close();}
