import {existsSync,linkSync,unlinkSync} from 'node:fs';
import {Database} from 'bun:sqlite';
import {Store} from './store';
export function verifyDatabase(path:string){
  const db=new Database(path,{readonly:true});
  try {const result=db.query('PRAGMA integrity_check').get() as {integrity_check:string};if(result.integrity_check!=='ok')throw new Error('backup integrity check failed');}finally{db.close();}
  const store=new Store(path);try{return store.snapshot();}finally{store.close();}
}
export function backupDatabase(sourcePath:string,destPath:string){
  if(existsSync(destPath))throw new Error('backup destination already exists');
  const db=new Database(sourcePath,{readonly:true});
  try{db.query('VACUUM INTO ?').run(destPath);}finally{db.close();}
  return verifyDatabase(destPath);
}
/** Install a backup as the live database under a new epoch, so clients holding the old epoch reset on their next sync.
 * The copy is finished in a staging file next to the destination and linked into place, so an interrupted restore never leaves a live-path database with the old epoch. */
export function restoreDatabase(backupPath:string,destPath:string){
  if(existsSync(destPath))throw new Error('restore destination already exists');
  verifyDatabase(backupPath);
  const staging=`${destPath}.restoring-${process.pid}-${Date.now()}`;
  const cleanup=()=>{for(const suffix of ['','-wal','-shm'])try{unlinkSync(staging+suffix);}catch{}};
  try{
    const db=new Database(backupPath,{readonly:true});
    try{db.query('VACUUM INTO ?').run(staging);}finally{db.close();}
    const store=new Store(staging);let snapshot;
    try{store.rotateEpoch();snapshot=store.snapshot();}finally{store.close();}
    // link fails with EEXIST instead of replacing a destination that appeared meanwhile
    try{linkSync(staging,destPath);}catch(error){if((error as NodeJS.ErrnoException).code==='EEXIST')throw new Error('restore destination already exists');throw error;}
    return snapshot;
  }finally{cleanup();}
}

if(import.meta.main){
  const [source,dest]=process.argv.slice(2);
  try{if(!source||!dest||process.argv.length!==4)throw new Error('usage: bun run server/backup.ts <source> <dest>');backupDatabase(source,dest);}
  catch(error){console.error(error instanceof Error?error.message:String(error));process.exitCode=1;}
}
