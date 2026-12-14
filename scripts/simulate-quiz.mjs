// Run from the repository root with node --conditions=react-server --import tsx scripts/simulate-quiz.mjs
// All prices and offers are synthetic, in memory only.
import {readFileSync} from 'node:fs'
import {parseAnswers,toParams} from '../src/lib/answers.ts'
import * as q from '../src/lib/queries.ts'
import * as e from '../src/lib/engine.ts'
import {catalogLeads} from '../src/lib/pistes.ts'
import {rankProfiles} from '../src/lib/advice.ts'
import {getDb} from '../src/lib/db.ts'
const db = getDb()
const pub = q.publicationSecurity()
const today = new Date('2026-12-13T12:00:00Z')
const enrich = m => ({...m, measured:q.specMap(q.specsFor(m.id),'mesure'), support:q.displaySupportFor(m.id,pub), reviews:q.pressReviewsFor(m.id)})
const catalog = q.catalogSummaries().map(enrich)
const conditions = ['neuf','reconditionne','occasion']
const audited = db.prepare('select m.*,a.net5g from models m join catalog_audit a on a.model_id=m.id where a.public=1 order by m.id').all()
const models = audited.map((m,i)=>{
 const configs = q.configsFor(m.id).map((c,k)=>{
  const price = 60+(i*137+k*43)%1100
  const offer = {id:c.id+'-test',seller:'Simulation',price,shipping:5,mandatory_fees:2,available:true,checked_at:today.toISOString(),condition:conditions[i%3]}
  return {...c,offers:[offer,{...offer,id:c.id+'-unknown',price:price-10,shipping:null},
   {...offer,id:c.id+'-old',price:1,checked_at:'2025-01-01'}, {...offer,id:c.id+'-out',price:1,available:false}]}
 })
 return enrich({...m,specs:q.specMap(q.specsFor(m.id)),configs})
})
const stats={catalog:catalog.length,audited:models.length,withConfig:models.filter(m=>m.configs.length).length,profiles:0,priced:0,leads:0,empty:0,violations:0,unconfirmed:0,dominated:0,examples:[]}
const priorities=Object.keys(e.PRIORITY_LABELS)
const budgets=[100,150,200,250,300,350,399,400,500,700,800,801,1000,1500]
let seed=88731
function draw(n){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
function bad(x,a){return !e.meetsModelRequirements(x,a)}
const unique=new Set()
stats.neutralChecks=0
for(const m of models)for(const p of ['photo','video','autonomie']){
 const measure=verdict=>e.rawMetric(p,{model:{...m,reviews:verdict?{[p]:{verdict}}:{}},config:m.configs[0]??{ram_gb:null},total:null},{budget:350,priorities:[p],conditions,os:'any'},today)
 const base=measure()
 if((base!==null&&!Number.isFinite(base))||base!==measure('correct')||base!==measure('partage'))stats.violations++
 stats.neutralChecks++
}
for(let j=0;j<9000;j++){
 const p=priorities[j%priorities.length], solo=j<2000
 const a={budget:budgets[draw(budgets.length)],priorities:solo?[p]:[...new Set([p,priorities[draw(10)],priorities[draw(10)]])],
 os:['any','ios','android'][draw(3)],conditions:draw(2)?conditions:[conditions[draw(3)]]}
 if(!solo)Object.assign(a,{minStorage:[null,128,256,512][draw(4)],needWireless:!draw(8),needWater:!draw(6),needDualSim:!draw(7),esim:!draw(6),need5g:!draw(2),
 size:['compact','standard','grand','pliable'][draw(4)],sizeStrict:!draw(4),usage:['leger','moyen','intensif'][draw(3)],keepYears:[null,2,4,6][draw(4)],
 includeBrands:!draw(6)?[models[draw(models.length)].brand_id]:[],excludeBrands:!draw(5)?['samsung']:[]})
 if(j>=6000){
  a.priorities = j%2 ? ['photo','video'] : ['video','photo']
  a.preferZoom = !draw(2)
  a.preferOis = !draw(2)
  a.forWho = ['enfant','senior',null][draw(3)]
  a.usages = [['photo'],['video'],['jeux'],['media','travail'],['appels']][draw(5)]
 }
 const decoded=parseAnswers(Object.fromEntries(toParams(a)))
 unique.add(toParams(a).toString())
 if(!decoded || toParams(decoded).toString()!==toParams(a).toString())stats.violations++
 stats.profiles++
 const picks=e.topChoices(a,models,today)
 const entries=e.admissibleEntries(a,models,today)
 const confirmed=new Set(entries.map(r=>r.model.id))
 const leads=rankProfiles(catalogLeads(catalog,a,Infinity,today),a,today).slice(0,3)
 if(!picks.length)stats.empty++
 stats.priced+=picks.length;stats.leads+=leads.length
 if(new Set(picks.map(x=>x.model.id)).size!==picks.length||new Set(leads.map(x=>x.id)).size!==leads.length||(!picks.length&&entries.length))stats.violations++
 for(const x of picks){
  if(bad(x.model,a)||x.config.storage_gb<(a.minStorage||0)||!a.conditions.includes(x.offer.condition)||(x.total??x.shown)>a.budget||!x.offer.available||x.offer.id.endsWith('-old'))stats.violations++
  if(x.total===null&&confirmed.has(x.model.id))stats.unconfirmed++
 }
 for(const x of leads)if(bad(x,a)||!Number.isFinite(x.score)||(a.minStorage&&!x.storages.some(v=>v>=a.minStorage)))stats.violations++
 if(solo&&picks[0]?.total!=null&&p!=='prix'){
  const best=picks[0]
  const mask=e.photoMask(entries.map(x=>x.model.specs))
  const value=x=>e.rawMetric(p,x,a,today,mask)
  const other=entries.find(x=>x.total<best.total&&value(x)!=null&&value(x)>value(best))
  if(other){stats.dominated++;if(stats.examples.length<3)stats.examples.push([p,best.model.id,best.total,other.model.id,other.total])}
 }
}
const find=id=>catalog.find(m=>m.id===id)
const pairs=[['samsung-galaxy-s22','samsung-galaxy-a27-5g'],['samsung-galaxy-s23-ultra','samsung-galaxy-a57-5g']]
stats.comparisons=[]
for(const pair of pairs)for(const p of ['fluidite','jeux','video','photo']){
 const pool=pair.map(find)
 if(pool.every(Boolean)){
  const ranked=rankProfiles(pool,{budget:500,priorities:[p],os:'any',conditions},today)
  stats.comparisons.push([pair[0],pair[1],p,ranked[0].score===ranked[1].score?'tie':ranked[0].id])
 }
}
stats.uniqueProfiles=unique.size
if(process.argv[2]){
 const rules=JSON.parse(readFileSync(process.argv[2],'utf8'))
 stats.privateChecks=0
 for(const [first,second,criteria] of rules)for(const p of criteria){
  const pool=[first,second].map(find)
  if(!pool.every(Boolean))throw Error('Missing reference model '+first+' / '+second)
  const ranked=rankProfiles(pool,{budget:500,priorities:[p],os:'any',conditions},today)
  stats.privateChecks++
  if(ranked[0].id!==first||ranked[0].score===ranked[1].score)stats.violations++
 }
}
console.log(JSON.stringify(stats,null,2))
if(stats.violations||stats.unconfirmed||stats.dominated)process.exitCode=1
