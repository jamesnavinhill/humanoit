import {symlink} from 'node:fs/promises'

// Creating file symlinks on Windows needs Developer Mode or elevation. Tests
// that only exercise linked-path rejection skip that one fixture when the host
// refuses symlink creation, while still running every other assertion.
export async function trySymlink(target,path,type='file'){
  try{await symlink(target,path,process.platform==='win32'&&type==='dir'?'junction':type);return true}
  catch(error){
    if(process.platform==='win32'&&(error.code==='EPERM'||error.code==='EACCES'))return false
    throw error
  }
}
