// Isolated test database: no access to app storage or production keys.
export function openTestStore(supply=globalThis.indexedDB){
 return new Promise((resolve,reject)=>{
  const r=supply.open('tk-download-smoke-20261221-rc1',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('records')};
  r.onerror=()=>reject(Error('TEST_STORAGE_UNAVAILABLE'));
  r.onblocked=()=>reject(Error('TEST_STORAGE_BLOCKED'));
  r.onsuccess=()=>{
   const db=r.result;
   db.onversionchange=()=>db.close();
   const op=(mode,fn)=>new Promise((ok,fail)=>{
    const tx=db.transaction('records',mode),s=tx.objectStore('records');
    let req,answer;
    tx.oncomplete=()=>ok(answer);
    tx.onabort=()=>fail(tx.error||Error('STORAGE_ABORT'));
    try{req=fn(s);req.onsuccess=()=>{answer=req.result}}
    catch(e){tx.abort();fail(e)}
   });
   resolve({
    enabled:async()=>await op('readonly',s=>s.get('enabled'))===true,
    setEnabled:value=>op('readwrite',s=>s.put(value===true,'enabled')),
    get:day=>op('readonly',s=>s.get('day:'+day)),
    claim:async ticket=>{
     try{await op('readwrite',s=>s.add(ticket,'day:'+ticket.day));return true}
     catch(e){if(e?.name==='ConstraintError')return false;throw e}
    },
    days:async()=> (await op('readonly',s=>s.getAllKeys())).filter(k=>typeof k==='string'&&k.startsWith('day:')).map(k=>k.slice(4)).sort().reverse()
   });
  };
 });
}
