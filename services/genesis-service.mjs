// Dev-server route for the local Genesis 9 pack. Only files listed in the
// privately installed pack manifest are served, after size/sha256 checks.
import {genesisPackPath,genesisType,readGenesisFile,readGenesisManifest,verifyGenesisPack} from './genesis-pack.mjs'

export const genesisBase='/api/humanoit/genesis'
const json=(res,status,data)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'private, no-store'}).end(JSON.stringify(data))

export const genesisService={
  name:'humanoit-genesis',
  configureServer(server){
    server.middlewares.use(async(req,res,next)=>{
      if(!req.url||!req.url.startsWith(genesisBase+'/'))return next()
      if(req.method!=='GET')return json(res,405,{error:'Unsupported method.'})
      res.setHeader('Cache-Control','private, no-store')
      res.setHeader('X-Content-Type-Options','nosniff')
      const path=req.url.slice(genesisBase.length+1).split('?')[0]
      try{
        if(path==='status'){
          const result=await verifyGenesisPack(genesisPackPath(),{hash:false})
          return json(res,200,{installed:result.installed,characters:result.characters||[],files:result.files,bytes:result.bytes,created:result.created})
        }
        if(path==='manifest'){
          const manifest=await readGenesisManifest(genesisPackPath())
          return manifest?json(res,200,manifest):json(res,404,{error:'Genesis 9 pack is not installed.'})
        }
        if(path.startsWith('file/')){
          const rel=path.slice('file/'.length).split('/').map(decodeURIComponent).join('/')
          const bytes=await readGenesisFile(rel)
          return res.writeHead(200,{'Content-Type':genesisType(rel),'Content-Length':bytes.length}).end(bytes)
        }
        return json(res,404,{error:'Unknown Genesis 9 route.'})
      }catch(error){
        return json(res,404,{error:error.message})
      }
    })
  }
}