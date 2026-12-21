// Dev-server routes for the Local GLB character library. The editor reads
// only verified record.json entries and their served character files.
import {glbLibraryRoot,glbLibraryStatus,glbType,readGlbFile,readGlbManifest} from './glb-library.mjs'

export const glbBase='/api/humanoit/glb'
const json=(res,status,data)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'private, no-store'}).end(JSON.stringify(data))

export const glbService={
  name:'humanoit-glb',
  configureServer(server){
    server.middlewares.use(async(req,res,next)=>{
      if(!req.url||!req.url.startsWith(glbBase+'/'))return next()
      if(req.method!=='GET')return json(res,405,{error:'Unsupported method.'})
      res.setHeader('Cache-Control','private, no-store')
      res.setHeader('X-Content-Type-Options','nosniff')
      const path=req.url.slice(glbBase.length+1).split('?')[0]
      try{
        const root=glbLibraryRoot()
        if(path==='status')return json(res,200,await glbLibraryStatus(root))
        if(path==='manifest')return json(res,200,await readGlbManifest(root))
        if(path.startsWith('file/')){
          const parts=path.slice('file/'.length).split('/').map(decodeURIComponent)
          if(parts.length!==2)return json(res,404,{error:'Unknown Local GLB file.'})
          const bytes=await readGlbFile(parts[0],parts[1],root)
          return res.writeHead(200,{'Content-Type':glbType(parts[1]),'Content-Length':bytes.length}).end(bytes)
        }
        return json(res,404,{error:'Unknown Local GLB route.'})
      }catch(error){
        return json(res,404,{error:error.message})
      }
    })
  }
}
