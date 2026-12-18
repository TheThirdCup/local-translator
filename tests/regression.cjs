// Run only on a trusted checkout: node --test regression.cjs (cwd = repository root).
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=f=>fs.readFileSync(f,'utf8');
console.log('Local Translator',JSON.parse(src('manifest.json')).version);
function el(){
 const attrs={},classes=new Set(),items={},handlers={};
 const e={value:'',textContent:'',style:{},classList:{add:(...a)=>a.forEach(x=>classes.add(x)),remove:(...a)=>a.forEach(x=>classes.delete(x)),contains:x=>classes.has(x),toggle:(x,b)=>b?classes.add(x):classes.delete(x)},
 setAttribute:(k,v)=>attrs[k]=v,hasAttribute:k=>k in attrs,getAttribute:k=>attrs[k],closest:()=>null,getBoundingClientRect:()=>({width:200,height:30}),
 querySelector:k=>items[k]??=el(),addEventListener:(k,fn)=>handlers[k]=fn,fire:k=>handlers[k]?.({target:e,stopPropagation(){}}),
 insertBefore(x){x.parentNode=e;e.child=x},removeChild(x){x.parentNode=null;e.child=null},appendChild(x){e.insertBefore(x)}};return e;
}
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function setup(){
 const noop=()=>{},calls=[],notes=[],listeners=[],node={nodeValue:'Original message',parentNode:el(),parentElement:el()};
 const c=vm.createContext({node,notes,el,console,AbortController,document:{body:el(),createElement:el,addEventListener:noop,querySelectorAll:()=>[]},window:{addEventListener:noop},history:{pushState:noop,replaceState:noop},location:{href:'about:blank'},getComputedStyle:()=>({}),setInterval:noop,setTimeout:noop,clearTimeout:noop,
 chrome:{commands:{onCommand:{addListener:noop}},storage:{local:{get:(d,cb)=>cb({...d,apiKey:'fixture',model:'fixture',endpoint:'mock',deviceEnabled:false,cacheEnabled:false}),set:noop},onChanged:{addListener:noop}},contextMenus:{onClicked:{addListener:noop}},runtime:{onInstalled:{addListener:noop},onMessage:{addListener:f=>listeners.push(f)},sendMessage:m=>{calls.push(m);return c.respond(m)}}}});
 const run=s=>vm.runInContext(s,c,{timeout:1500});
 run(src('content.js'));run('showToast=t=>notes.push(t);readConfig=async()=>({replaceMode:true,parallelBatches:1});collectNodes=()=>[node];collectAttrUnits=()=>[];isUiChrome=()=>false;applyReplyBallEnabled(true)');
 const panel=run('replyPanel'),field=k=>panel.querySelector('.lt-reply-'+k);
 const background=()=>{run(src('background.js'));c.respond=m=>new Promise(resolve=>listeners.at(-1)(m,{},resolve))};
 const input=v=>{field('input').value=v;field('input').fire('input')};
 return {c,run,node,notes,calls,field,input,background,click:k=>field(k).fire('click')};
}
test('LT01 bilingual: removing span must not erase original',()=>{
 const {node,run}=setup();run(`renderNodeTranslation(node,'译文','bilingual');const removed=node.parentNode.child;node.parentNode.removeChild(removed);pendingRecords=[{type:'childList',removedNodes:[removed]}];flushReapply()`);
 assert.deepEqual([node.nodeValue,node.parentNode.child?.textContent],['Original message','译文']);
});
test('LT02 restore keeps newer page text and attributes',()=>{
 const {node,run}=setup();run(`renderNodeTranslation(node,'译文','replace');const a=el();a.setAttribute('title','Old');renderAttrTranslation(a,'title','旧');node.nodeValue='New';a.setAttribute('title','New');restoreAll()`);
 assert.deepEqual([node.nodeValue,run(`a.getAttribute('title')`)],['New','New']);
});
test('LT02b delayed response must not overwrite new source',async()=>{
 const {node,c,run}=setup();c.respond=()=>{node.nodeValue='New';return {ok:true,results:['旧文的译文']}};await run('translatePage()');assert.equal(node.nodeValue,'New');
});
test('LT03 failed HTTP batch must not show success',async()=>{
 const {c,run,background,notes}=setup();background();let count=0;c.fetch=async()=>{count++;return {ok:false,status:401,text:async()=>'fixture'}};
 await run('translatePage()');console.log('HTTP 401 mock requests',count,'last toast',notes.at(-1));assert.notEqual(notes.at(-1),run(`pageT.done(1,'')`));
});
test('LT03b permanent 401 must not fan out to per-item retries',async()=>{
 const {c,run,background}=setup();background();let count=0;c.fetch=async()=>{count++;return {ok:false,status:401,text:async()=>'fixture'}};
 const response=await c.respond({type:'translate-batch',texts:Array.from({length:24},(_,i)=>'Please review chapter '+i),uiHints:[]});console.log('24 slots, HTTP 401 requests:',count,'batch ok:',response.ok);assert.equal(count,1);
});
test('LT04 target change while translating invalidates English result',async()=>{
 const {input,c,click,field}=setup(),d=defer();input('你好');c.respond=()=>d.promise;const wait=click('translate');field('dst').value='French';field('dst').fire('change');d.resolve({ok:true,result:'Hello'});await wait;assert.notEqual(field('result').textContent,'Hello');
});
test('LT05 edit A to B must invalidate stale polish action',async()=>{
 const {input,c,click,field,calls}=setup();c.respond=async()=>({ok:true,result:'Friday'});input('周五');await click('translate');input('周六');if(!field('result-actions').classList.contains('lt-hide')&&!field('polish').disabled)await click('polish');assert.equal(calls.some(x=>x.type==='polish-reply'&&x.sourceText==='周五'),false);
});
test('LT06 deadline remains active while body is pending',async()=>{
 const {c,run,background}=setup();background();let armed=false,d=defer(),entered=defer();c.setTimeout=()=>{armed=true;return 1};c.clearTimeout=()=>{armed=false};c.fetch=async()=>({ok:true,json:()=>{entered.resolve();return d.promise}});
 const r=run(`callAPI([],{endpoint:'mock'})`);await entered.promise;const observed=armed;d.resolve({choices:[{message:{content:'ok'}}]});await r;assert.equal(observed,true);
});
test('LT07 empty translation must hide stale copy/polish actions',async()=>{
 const {input,c,click,field}=setup();c.respond=async()=>({ok:true,result:'Hello'});input('你好');await click('translate');input('');await click('translate');console.log('empty result:',field('result').textContent);assert.ok(field('result-actions').classList.contains('lt-hide')||field('copy').disabled&&field('polish').disabled);
});
test('LT08 page collection supports non-Latin letters',()=>{
 const {node,run}=setup();const missed=['こんにちは','안녕하세요','Добрый день','مرحبا'].filter(t=>{node.nodeValue=t;return !run('nodeOK(node)')});assert.deepEqual(missed,[]);
});
test('LT09 overlapping starts issue a single batch',async()=>{
 const {run,c,calls}=setup();c.respond=async()=>({ok:true,results:['译文']});await run('Promise.all([translatePage(),translatePage()])');assert.equal(calls.filter(x=>x.type==='translate-batch').length,1);
});
test('LT10 preserve boundary spaces around inline elements',async()=>{
 const {node,c,run}=setup();node.nodeValue=' Hello ';c.respond=()=>({ok:true,results:['Bonjour']});await run('translatePage()');assert.equal(node.nodeValue,' Bonjour ');
});
test('LT11 cached device result should not fix language after changing source',async()=>{
 const {c,run,background}=setup();background();const store={};let lang='en';
 c.chrome.storage.local.get=(d,cb)=>cb(d===null||Array.isArray(d)?store:{...d,model:'fixture',apiKey:'fixture',endpoint:'mock',cacheEnabled:true,deviceEnabled:true,deviceSourceLang:lang,targetLang:'简体中文'});
 c.chrome.storage.local.set=(d,cb)=>{Object.assign(store,d);cb?.()};
 run(`getDeviceSession=async src=>({translate:async()=>src==='en'?'礼物':'毒药'})`);
 const m={type:'translate-batch',texts:['Gift'],uiHints:[1]};const first=await c.respond(m);assert.equal(first.results[0],'礼物');lang='de';const next=await c.respond(m);console.log('de device result',next.results[0], 'cache hits',next.cacheHits);assert.equal(next.results[0],'毒药');
});
test('control: normal replace and restore',()=>{const {run,node}=setup();run(`renderNodeTranslation(node,'译文','replace')`);assert.equal(node.nodeValue,'译文');run('restoreAll()');assert.equal(node.nodeValue,'Original message')});
test('device unavailable: reuse fallback and keep cached slots on 503',async()=>{
 const {c,run,background}=setup();background();const store={};let count=0;
 c.chrome.storage.local.get=(d,cb)=>cb(d===null||Array.isArray(d)?store:{...d,model:'fixture',apiKey:'fixture',endpoint:'mock',cacheEnabled:true,deviceEnabled:true,targetLang:'简体中文'});
 c.chrome.storage.local.set=(d,cb)=>{Object.assign(store,d);cb?.()};
 run('getDeviceSession=async()=>null');
 c.fetch=async()=>++count===1?{ok:true,json:async()=>({choices:[{message:{content:'1|保存'}}]})}:{ok:false,status:503,text:async()=>''};
 const m={type:'translate-batch',texts:['Save'],uiHints:[1]};
 assert.equal((await c.respond(m)).results[0],'保存');
 assert.equal((await c.respond(m)).cacheHits,1);assert.equal(count,1);
  const partial=await c.respond({...m,texts:['Save','New paragraph'],uiHints:[1,0]});
  assert.equal(partial.status,503);assert.deepEqual(Array.from(partial.results),['保存',null]);
  assert.equal(count,3); // cache warm-up + 503 + one documented batch retry
});
test('partial protocol failure keeps valid items and null for failed slot',async()=>{
 const {c,run,background}=setup();background();let n=0;
 c.fetch=async()=>++n===1?{ok:true,json:async()=>({choices:[{message:{content:'1|正常'}}]})}:{ok:false,status:502,text:async()=>''};
 assert.deepEqual(Array.from(await run(`translateBatch(['Normal','Missing'],{targetLang:'简体中文'})`)),['正常',null]);
});
test('cancel during config load prevents submission',async()=>{
 const {c,run,calls}=setup(),d=defer();c.config=d.promise;
 const p=run('readConfig=()=>config;translatePage()');run('cancelTranslation(false,false)');d.resolve({replaceMode:true});
 assert.equal(await p,'cancelled');assert.equal(calls.length,0);
});
test('editing during polish retains draft and invalidates late reply',async()=>{
 const {input,c,click,field}=setup(),d=defer();input('周五');c.respond=async()=>({ok:true,result:'Friday'});await click('translate');
 c.respond=()=>d.promise;const p=click('polish');input('周六');d.resolve({ok:true,result:'Friday!',source:'周五！'});await p;
 assert.equal(field('input').value,'周六');assert.equal(field('result').textContent,'');assert.equal(field('polish').disabled,false);
});
test('control: closing panel rejects late translation',async()=>{const {c,input,click,field}=setup(),d=defer();input('你好');c.respond=()=>d.promise;const p=click('translate');await click('close');d.resolve({ok:true,result:'Hello'});await p;assert.equal(field('result').textContent,'')});
test('control: 429 stops subsequent batches',async()=>{const {c,run,background}=setup();background();let count=0;c.fetch=async()=>{count++;return {ok:false,status:429,text:async()=>'limit'}};await run('collectNodes=()=>Array(50).fill(node);translatePage()');assert.equal(count,1)});
test('control: order by number, not response position',()=>{const {run,background}=setup();background();assert.deepEqual(Array.from(run(`decodeBatch('2|World\\n1|Hello',2)`)),['Hello','World'])});

test('detached text can be reused without losing the original',()=>{
 const {run,node}=setup();
 run(`renderNodeTranslation(node,'译文','replace');node.parentNode=null;node.isConnected=false;
 pendingRecords=[{type:'childList',removedNodes:[node]}];flushReapply();
 node.parentNode=el();node.isConnected=true;restoreAll()`);
 assert.equal(node.nodeValue,'Original message');
});
const success=content=>({ok:true,json:async()=>({choices:[{message:{content}}]})});
const error=status=>({ok:false,status,text:async()=>'fixture'});
for(const status of [400,401,429])test(`preserve good slots on fallback ${status}`,async()=>{
 const {background,c}=setup();background();let count=0;
 c.fetch=async()=>++count===1?success('1|甲'):error(status);
 const r=await c.respond({type:'translate-batch',texts:['First sentence','Second sentence']});
 assert.deepEqual(Array.from(r.results),['甲',null]);assert.equal(count,2);
 assert.equal(!!r.fatal,status===401);assert.equal(!!r.rateLimited,status===429);
});
test('late A selection cannot replace B',async()=>{
 const {c,run}=setup(),a=defer(),b=defer();c.respond=m=>m.text==='A'?a.promise:b.promise;
 const start=t=>run(`selectionText='${t}';positionBubble(5,5);bubble.querySelector('.lt-bubble-btn').fire('click')`);
 const first=start('A'),second=start('B');b.resolve({ok:true,result:'乙'});await second;
 a.resolve({ok:true,result:'甲'});await first;assert.equal(run(`bubble.querySelector('.lt-bubble-result').textContent`),'乙');
});
test('Japanese UI with kanji must reach the device engine',async()=>{
 const {run,background}=setup();background();run(`getDeviceSession=async()=>({translate:async()=>'打开设置'})`);
 assert.deepEqual(Array.from(await run(`translateWithDevice(['設定を開く'],{deviceSourceLang:'ja',targetLang:'简体中文'})`)),['打开设置']);
});
test('one bounded retry on transient batch failure',async()=>{
 const {c,background}=setup();background();let count=0;
 c.fetch=async()=>++count===1?error(503):success('1|成功');
 const r=await c.respond({type:'translate-batch',texts:['Test sentence']});
 assert.equal(r.results[0],'成功');assert.equal(count,2);
});
test('repeat polish uses matching pair, preserves editable draft',async()=>{
 const {input,field,c,click,calls}=setup();input('周五');c.respond=async m=>m.type==='translate-reply'?{ok:true,result:'Friday'}:{ok:true,result:'Friday!',source:'周五！'};
 await click('translate');await click('polish');await click('polish');
 assert.equal(calls.at(-1).sourceText,'周五！');assert.equal(field('input').value,'周五');
});
test('DOM changes remove the final translation and update FAB',async()=>{
 const {run,c}=setup();c.respond=async()=>({ok:true,results:['译文']});await run('translatePage()');
 run(`node.nodeValue='Updated';pendingRecords=[{type:'characterData',target:node}];flushReapply()`);
 assert.equal(run(`fab.classList.contains('lt-state-translated')`),false);
});
test('two toggles before config arrives do not silently stop the first',async()=>{
 const {run,c,calls}=setup(),d=defer();c.config=d.promise;c.respond=async()=>({ok:true,results:['译文']});
 run('readConfig=()=>config;togglePage();togglePage()');d.resolve({replaceMode:true});await new Promise(r=>setImmediate(r));
 assert.equal(calls.length,1);
});
test('spinner click still cancels; stale response cannot replace immediate retry',async()=>{
 const {c,node,run}=setup(),d=defer();let n=0;
 c.respond=()=>++n===1?d.promise:{ok:true,results:['新']};
 const p=run('translatePage()');await new Promise(r=>setImmediate(r));
 run('togglePage()');assert.equal(await run('translatePage()'),'done');
 d.resolve({ok:true,results:['旧']});assert.equal(await p,'cancelled');assert.equal(node.nodeValue,'新');
});
test('body timeout retries once, not per slot',async()=>{
 const {c,background}=setup();background();let n=0;
 let deadline;
 c.setTimeout=fn=>{deadline=fn;return 1};c.clearTimeout=()=>{deadline=null};
 c.fetch=async(_,opts)=>{n++;return {ok:true,json:async()=>{deadline();opts.signal.throwIfAborted()}}};
 const r=await c.respond({type:'translate-batch',texts:['Alpha value','Beta value']});
 assert.equal(r.ok,false);assert.equal(n,2);
});
test('partial polish does not overwrite the last matching pair',async()=>{
 const {c,click,input,field}=setup();input('周五');c.respond=async()=>({ok:true,result:'Friday'});await click('translate');
 c.respond=async()=>({ok:true,result:'Incomplete!',source:null});await click('polish');
 assert.equal(field('result').textContent,'Friday');
});
