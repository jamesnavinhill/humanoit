// Local GLB character library routes, shared by the Vite dev backend and the
// paired production Companion. The editor reads only verified record.json
// entries and their served character files.
import {glbCharacterId,glbLibraryRoot,glbLibraryStatus,glbType,readGlbFile,readGlbManifest} from './glb-library.mjs'

export const glbBase='/api/humanoit/glb'
const json=(res,status,data)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'private, no-store'}).end(JSON.stringify(data))

export function glbMiddleware(){
  return async(req,res,next)=>{
    let pathname=req.url||''
    // Vite/Connect and the Companion strip the mounted prefix before calling;
    // accept both stripped and unstripped URLs for direct tests and previews.
    if(pathname.startsWith(glbBase))pathname=pathname.slice(glbBase.length)
    if(!pathname.startsWith('/'))return next()
    if(req.method!=='GET')return json(res,405,{error:'Unsupported method.'})
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const path=pathname.replace(/^\//,'').split('?')[0]
    try{
      const root=glbLibraryRoot()
      if(path==='status')return json(res,200,await glbLibraryStatus(root))
      if(path==='manifest')return json(res,200,await readGlbManifest(root))
      if(path.startsWith('file/')){
        const parts=path.slice('file/'.length).split('/').map(decodeURIComponent)
        if(parts.length!==2||!glbCharacterId(parts[0]))return json(res,404,{error:'Unknown Local GLB file.'})
        const bytes=await readGlbFile(parts[0],parts[1],root)
        return res.writeHead(200,{'Content-Type':glbType(parts[1]),'Content-Length':bytes.length}).end(bytes)
      }
      return json(res,404,{error:'Unknown Local GLB route.'})
    }catch(error){
      return json(res,404,{error:error.message})
    }
  }
}

const mount=handler=>server=>{
  server.middlewares.use(glbBase,handler)
}

// Used by Vite dev backend and preview.
export const glbService={name:'humanoit-glb',configureServer:mount(glbMiddleware()),configurePreviewServer:mount(glbMiddleware())}
// Used by the paired production Companion (prefix mounted by companion/main).
export const glbCompanionService={name:'humanoit-glb',configureServer:mount(glbMiddleware())}
