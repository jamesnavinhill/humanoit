import test from 'node:test'
import assert from 'node:assert/strict'
import config from '../../vite.config.js'

function call(middleware,url){
  return new Promise(resolve=>{
    const res={writeHead(status,headers){this.status=status;this.headers=headers},end(body){resolve({status:this.status,headers:this.headers,body})}}
    middleware({url},res,()=>resolve({next:true}))
  })
}
async function plugin(mode){
  const resolved=typeof config==='function'?await config({mode,command:'serve'}):config
  return (resolved.plugins||[]).flat(Infinity).find(item=>item?.name==='humanoit-retire-web-worker')
}

test('the dev backend retires a stale web pack worker',async()=>{
  const retire=await plugin('backend')
  assert.ok(retire)
  const middlewares=[]
  retire.configureServer({middlewares:{use:fn=>middlewares.push(fn)}})
  assert.equal(middlewares.length,1)
  const hit=await call(middlewares[0],'/pack-worker.js?x=1')
  assert.equal(hit.status,200)
  assert.match(hit.headers['Content-Type'],/^text\/javascript/)
  assert.equal(hit.headers['Cache-Control'],'no-store')
  assert.match(hit.body,/skipWaiting/)
  assert.match(hit.body,/self\.registration\.unregister\(\)/)
  assert.deepEqual(await call(middlewares[0],'/other'),{next:true})
  assert.equal(await plugin('web'),undefined)
})
