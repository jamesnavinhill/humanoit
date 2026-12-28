// Dev-server routes for the local DAZ character bridge library. The editor
// reads only verified bridge.json records and their served character files.
import {dazBridgeRoot,dazBridgeStatus,dazType,readDazFile,readDazManifest} from './daz-bridge.mjs'

export const dazBase='/api/humanoit/daz'
const json=(res,status,data)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'private, no-store'}).end(JSON.stringify(data))

export const dazService={
  name:'humanoit-daz',
  configureServer(server){
    server.middlewares.use(async(req,res,next)=>{
      if(!req.url||!req.url.startsWith(dazBase+'/'))return next()
      if(req.method!=='GET')return json(res,405,{error:'Unsupported method.'})
      res.setHeader('Cache-Control','private, no-store')
      res.setHeader('X-Content-Type-Options','nosniff')
      const path=req.url.slice(dazBase.length+1).split('?')[0]
      try{
        const root=dazBridgeRoot()
        if(path==='status')return json(res,200,await dazBridgeStatus(root))
        if(path==='manifest')return json(res,200,await readDazManifest(root))
        if(path.startsWith('file/')){
          const parts=path.slice('file/'.length).split('/').map(decodeURIComponent)
          if(parts.length!==2)return json(res,404,{error:'Unknown DAZ bridge file.'})
          const bytes=await readDazFile(parts[0],parts[1],root)
          return res.writeHead(200,{'Content-Type':dazType(parts[1]),'Content-Length':bytes.length}).end(bytes)
        }
        return json(res,404,{error:'Unknown DAZ bridge route.'})
      }catch(error){
        return json(res,404,{error:error.message})
      }
    })
  }
}
