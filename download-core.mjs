// Synthetic-only. No authentication, live data access, folder API or network.
import {createRecoveryMaterial,sealLocalBackup,unsealLocalBackup} from './onesync-crypto.mjs';
import {tkRestoreDeepEqual} from './backup-integrity.mjs';
export const TEST_PREFIX='tk-download-smoke-';
export const dayOf=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
export const snapshotAt=t=>({schemaVersion:1,_version:2,_date:new Date(t).toISOString(),
 'tokuhara-master-v2':JSON.stringify({fixedExpenses:[],subscriptions:[],savings:[]}),
 'tokuhara-month-2026-12-v2':JSON.stringify({variableExpenses:[{name:'synthetic download test only',total:123}]})});
export async function makeTrial(now=Date.now()){
 const {key}=await createRecoveryMaterial(),snapshot=snapshotAt(now);
 const {id,bytes,sha256}=await sealLocalBackup(snapshot,key);
 if(bytes.length>10_000_000)throw Error('LIMIT');
 const recovered=await unsealLocalBackup(bytes,key,{expectedId:id,expectedHash:sha256});
 if(!tkRestoreDeepEqual(snapshot,recovered))throw Error('VERIFY');
 return {ticket:{day:dayOf(now),createdAt:now,id,key,sha256,name:TEST_PREFIX+id+'.tkb',size:bytes.length},bytes};
}
export async function verifyTrial(ticket,file){
 if(!ticket||file.name!==ticket.name||file.size!==ticket.size)throw Error('WRONG_TEST_FILE');
 const restored=await unsealLocalBackup(new Uint8Array(await file.arrayBuffer()),ticket.key,{expectedHash:ticket.sha256,expectedId:ticket.id});
 if(!tkRestoreDeepEqual(snapshotAt(ticket.createdAt),restored))throw Error('VERIFY');
 return true;
}
// Claim must be persisted before dispatch. An ambiguous or blocked browser download is never retried automatically.
export async function runTrial({now=Date.now,store,visible,dispatch,activation}){
 if(!visible()||!(await store.enabled()))return 'inactive';
 const t=now(),day=dayOf(t);
 if(await store.get(day))return 'already-attempted';
 if(activation()!==false)return 'activation-not-clear';
 const {ticket,bytes}=await makeTrial(t);
 if(!visible()||dayOf(now())!==day||!(await store.enabled()))return 'inactive';
 if(activation()!==false)return 'activation-not-clear';
 ticket.userActivation=false;
 if(!(await store.claim(ticket)))return 'already-attempted';
 // A new page/stop after the claim may mean no download; never claim it completed.
 if(!visible()||dayOf(now())!==day||!(await store.enabled())||activation()!==false)return 'claimed-no-dispatch';
 try{dispatch(ticket,bytes);return 'download-requested-unverified'}
 catch{return 'dispatch-unknown'}
}
