import {dayOf,runTrial,verifyTrial} from './download-core.mjs';
import {openTestStore} from './download-store.mjs';
const $=id=>document.getElementById(id),out=(id,text)=>{$(id).textContent=text};
let store,active=true;
addEventListener('pagehide',()=>{active=false});
const visible=()=>active&&document.visibilityState==='visible';
async function refresh(){
 const enabled=await store.enabled();
 out('enabled',enabled?'有効':'停止中');$('arm').disabled=enabled;$('stop').disabled=!enabled;
 const days=await store.days(),selected=$('day').value;
 $('day').replaceChildren(...days.map(day=>{const x=document.createElement('option');x.value=day;x.textContent=day;return x}));
 if(days.includes(selected))$('day').value=selected;
 $('day').disabled=!days.length;$('file').disabled=!days.length;
 const current=await store.get(dayOf(Date.now()));
 out('detail',current?`本日の試験：${current.name}（${current.size} B）／タップ直後の操作権限：${current.userActivation?'あり':'なし'}`:'本日の試験記録なし');
 await expected();
}
async function expected(){
 const ticket=await store.get($('day').value);
 out('expected',ticket?'対象：'+ticket.name:'対象なし');out('result','');
}
$('day').addEventListener('change',expected);
$('file').addEventListener('change',async()=>{
 const ticket=await store.get($('day').value),file=$('file').files?.[0];
 if(!file)return;
 try{await verifyTrial(ticket,file);const latest=await store.get($('day').value);if(active&&latest?.id===ticket.id)out('result','合格：保存ファイルのSHA-256・復号内容が一致しました。')}
 catch{out('result','不合格：試験ファイルが一致しません。対象の検証ファイルを選択してください。')}
 finally{$('file').value=''}
});
$('arm').addEventListener('click',async()=>{
 $('arm').disabled=true;
 try{await store.setEnabled(true);location.reload()}
 catch{out('state','試験設定を保存できません。実行していません。');$('arm').disabled=false}
});
$('stop').addEventListener('click',async()=>{
 active=false;try{await store.setEnabled(false);out('state','試験を停止しました。');await refresh()}
 catch{out('state','停止設定の保存に失敗しました。このページを閉じてください。')}
});
function dispatch(ticket,bytes){
 const blob=new Blob([bytes],{type:'application/octet-stream'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');
 try{anchor.href=url;anchor.download=ticket.name;anchor.hidden=true;document.body.append(anchor);anchor.click()}
 finally{anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
}
async function attempt(){
 if(!visible())return;
 try{
  const result=await runTrial({store,visible,dispatch,activation:()=>navigator.userActivation?.isActive});
  const labels={'inactive':'試験停止中／非表示のため実行なし','activation-not-clear':'操作権限が残っているか未判定です。画面に触れず少し待ってください。','already-attempted':'本日は試行済み。重複ダウンロードは行いません。','claimed-no-dispatch':'記録後に中断しました。自動再試行は行いません。','download-requested-unverified':'ダウンロード要求を実行しました。保存結果は未確認です。','dispatch-unknown':'ダウンロード結果不明。自動再試行は行いません。'};
  out('state',labels[result]);await refresh();
  if(result==='activation-not-clear'&&navigator.userActivation?.isActive===true)setTimeout(attempt,2000);
 }catch{out('state','試験処理に失敗しました。保存結果は未確認です。')}
}
try{
 store=await openTestStore();await refresh();
 // Run after page navigation, outside the button gesture.
 setTimeout(attempt,1500);
 document.addEventListener('visibilitychange',()=>{if(visible())setTimeout(attempt,1500)});
}catch{out('enabled','端末内の試験記録を利用できません');out('state','安全のためダウンロードを実行しません。')}
