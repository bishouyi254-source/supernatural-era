// A read-through cache for the existing GameStore. IndexedDB owns the isolated
// durable value and compares the expected bytes in the same transaction as put.
const database = 'supernatural-era.phase-r2-isolated';
const collection = 'snapshots';

export function createResourceStorage(factory = globalThis.indexedDB) {
 const cached = new Map();
 let dbPromise;
 function open() {
  if (!factory) throw Error('IndexedDB unavailable');
  if (!dbPromise) dbPromise = new Promise((resolve,reject) => {
   const request = factory.open(database, 1);
   request.onupgradeneeded = () => request.result.createObjectStore(collection);
   request.onerror = () => reject(request.error);
   request.onblocked = () => reject(Error('Isolated database blocked'));
   request.onsuccess = () => {
    const db = request.result;
    db.onversionchange = () => { db.close(); dbPromise = null; };
    resolve(db);
   };
  }).catch(error => { dbPromise = null; throw error; });
  return dbPromise;
 }

 async function transaction(key, write = null) {
  const db = await open();
  return new Promise((resolve,reject) => {
   const tx = db.transaction(collection, write ? 'readwrite' : 'readonly');
   const table = tx.objectStore(collection);
   const get = table.get(key);
   let accepted = false, durable = null, failure;
   tx.onabort = () => reject(failure || tx.error || Error('Isolated transaction aborted'));
   tx.oncomplete = () => {
    cached.set(key,durable);
    resolve(accepted);
   };
   get.onsuccess = () => {
    durable = get.result ?? null;
    if (!write || write.expected !== durable) return;
    try {
     table.put(write.bytes,key);
     durable = write.bytes;
     accepted = true;
    } catch (error) {
     failure = error;
     tx.abort();
    }
   };
  });
 }

 return Object.freeze({
  getItem: key => cached.get(key) ?? null,
  sync: key => transaction(key),
  compareAndSet: (key,expected,bytes) => transaction(key,{expected,bytes})
 });
}
