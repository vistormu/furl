import {existsSync} from 'node:fs';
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
/** Install a backup as the live database under a new epoch, so clients holding the old epoch reset on their next sync. */
export function restoreDatabase(backupPath:string,destPath:string){
  if(existsSync(destPath))throw new Error('restore destination already exists');
  verifyDatabase(backupPath);
  const db=new Database(backupPath,{readonly:true});
  try{db.query('VACUUM INTO ?').run(destPath);}finally{db.close();}
  const store=new Store(destPath);try{store.rotateEpoch();return store.snapshot();}finally{store.close();}
}

if(import.meta.main){
  const [source,dest]=process.argv.slice(2);
  try{if(!source||!dest||process.argv.length!==4)throw new Error('usage: bun run server/backup.ts <source> <dest>');backupDatabase(source,dest);}
  catch(error){console.error(error instanceof Error?error.message:String(error));process.exitCode=1;}
}
