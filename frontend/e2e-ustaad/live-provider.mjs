// Opt-in smoke test. Uses the application's normal proxy and may consume Sarvam credits.
import config from './playwright.config.mjs';
if (!process.argv.includes('--live')) throw new Error('Pass --live to allow provider requests');
async function check(route, data) {
  const opts = !data ? {} : data instanceof FormData ? {method:'POST',body:data} :
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};
  const r = await fetch(new URL('/api/ustaad/'+route,config.baseUrl),{...opts,signal:AbortSignal.timeout(40000)});
  console.log(route,r.status);
  if(!r.ok) throw new Error(route+' failed with '+r.status);
  return route==='tts' ? r.blob() : r.json();
}
const health = await check('health');
console.log(health.ai_available,health.reason);
if(!health.ai_available) throw new Error('Provider unavailable');
const {reply} = await check('chat',{message:'Why does an LED need a resistor? Answer in one sentence.'});
if(!reply?.trim()) throw new Error('No answer');
console.log(reply.slice(0,100));
const {translated}=await check('translate',{text:'The light is on.',target_lang:'ta-IN'});
if(!/[\u0b80-\u0bff]/.test(translated)) throw new Error('No Tamil translation');
const speech=await check('tts',{text:'Light the LED.',lang:'en-IN'});
const request=new FormData();
request.append('audio',speech,'speech.wav');
request.append('lang','en-IN');
const {transcript}=await check('stt',request);
if(!transcript?.trim()) throw new Error('No transcript');
console.log(transcript);
