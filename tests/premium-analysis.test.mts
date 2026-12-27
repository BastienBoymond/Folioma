import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { analysisSelection, analyseFees, analysisBreakdown, simulateNewEtf, createPremiumAnalysis, parseEtfFee, ETF_CATALOG, buildCompanyExposure, parseIsharesComposition, ETF_SOURCES } from "@folioma/core";
import { createApiClient } from "@folioma/api-client";
import type { EtfFee, FundComposition, PremiumAnalysisProps } from "@folioma/shared-types";
import { analysisContext, analysisFees, analysisCompositions } from "./fixtures/premium-analysis.mts";
import { isharesCsv } from "./fixtures/exposure-data.mts";
const close = (a: number, b: number) => assert.ok(Math.abs(a-b)<1e-8, `${a} != ${b}`);
const fixture = () => structuredClone(analysisContext);
const props = (changes: Partial<PremiumAnalysisProps> = {}): PremiumAnalysisProps => ({ premium: true, scopeKey: "1", initialPortfolioId: "1", load: async () => fixture(), loadFees: async () => analysisFees, loadCompositions: async () => analysisCompositions, onUpgrade() {}, ...changes });
const later = <T>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { resolve, promise }; };

test("selection isolates portfolios, preserves repeated lot IDs and converts FX/pence once", () => {
  const context = fixture();
  const one = analysisSelection(context, ["1","1","other"]), both = analysisSelection(context, ["1","2"]);
  assert.equal(one.allocation.totalValue,1600); assert.equal(both.allocation.totalValue,1700);
  assert.equal(new Set(both.holdings.map(row => row.id)).size,4);
  assert.equal(analysisSelection(context,["3"]).allocation.totalValue,0);
  assert.equal(analysisSelection(context,[]).holdings.length,0);
  context.portfolios[1].quotes[0]!.currency = "GBX";
  assert.equal(analysisSelection(context,["2"]).allocation.totalValue,4);
  context.rates.status="unavailable";
  assert.equal(analysisSelection(context,["2"]).allocation.totalValue,null);
  assert.equal(analysisSelection(context,["1"]).allocation.totalValue,1600);
});

test("fees use current EUR value, exclude missing data and show exact documented coverage", () => {
  const c=fixture(), saved=structuredClone(c);
  const result=analyseFees(analysisSelection(c,["1"]),analysisFees);
  close(result.annual!,2.75); assert.equal(result.coverage,1); assert.equal(result.rows.length,2);
  const absent=analyseFees(analysisSelection(c,["1"]),analysisFees.filter(row=>row.isin!=="FR0011871128"));
  assert.equal(absent.annual,2); close(absent.coverage!,2/3); assert.equal(absent.missing,1);
  assert.equal(analyseFees(analysisSelection(c,["1"]),[]).annual,null);
  c.portfolios[0].quotes[0]=null;
  const noQuote=analyseFees(analysisSelection(c,["1"]),analysisFees);
  assert.equal(noQuote.rows.length,2); assert.equal(noQuote.missing,1); assert.equal(noQuote.annual,.75);
  assert.deepEqual(analysisContext,saved);
});

test("underlying geography and sectors preserve missing weights and never count ETF domicile", () => {
  const selection=analysisSelection(fixture(),["1","2"]);
  const summary=buildCompanyExposure(selection.holdings,selection.stocks,selection.currency,analysisCompositions);
  const apple=summary.companies.find(item=>item.id==="issuer:apple")!;
  assert.equal(apple.value,290); assert.equal(summary.totalValue,1700);
  for(const dimension of ["country","sector"] as const){
    const groups=analysisBreakdown(selection,analysisCompositions,dimension);
    close(groups.reduce((sum,item)=>sum+item.value,0),1700);
    assert.ok(groups.find(item=>item.label==="Non documenté"));
    assert.ok(!groups.some(item=>item.label==="Irlande" || item.label==="Luxembourg"));
  }
  const parsed=parseIsharesComposition(isharesCsv,ETF_SOURCES.find(item=>item.isin==="IE00B4L5Y983")!);
  assert.equal(parsed.holdings[0].country,"United States"); assert.equal(parsed.holdings[0].sector,"Technology");
});

test("new ETF simulation computes overlap, new identities and concentration without mutating positions", () => {
  const c=fixture(), original=structuredClone(c), selected=analysisSelection(c,["1"]);
  const preview=simulateNewEtf(selected,analysisCompositions,"IE00B4L5Y983","1000");
  assert.equal(preview.error,null); const result=preview.result!;
  assert.equal(result.before.totalValue,1600); assert.equal(result.after.totalValue,2600);
  assert.equal(result.newCompanies,1); assert.equal(result.overlapping,1); assert.equal(result.overlapAmount,500);
  assert.equal(result.after.companies.find(item=>item.name==="Apple")!.value,690);
  close(result.after.coverage.otherValue,100); close(result.after.coverage.missingValue,1490);
  assert.deepEqual(c,original);
  for(const amount of ["0","-1","1e3","1,234","Infinity","1000000001"]) assert.equal(simulateNewEtf(selected,analysisCompositions,"IE00B4L5Y983",amount).result,null);
  assert.equal(simulateNewEtf(selected,[],"IE00B4L5Y983","1000").result,null);
  assert.ok(simulateNewEtf(selected,analysisCompositions,"IE00B4L5Y983","1000,25").result);
});

test("fee parsing binds exact share class, accepts zero and rejects ambiguous or irrelevant percentages", () => {
  const world=ETF_CATALOG.find(row=>row.isin==="IE00B4L5Y983")!, amundi=ETF_CATALOG[0];
  assert.equal(parseEtfFee(`<b>ISIN</b> ${world.isin} Total Expense Ratio 0.20% Performance 9%`,world).rate,.002);
  assert.equal(parseEtfFee(`ISIN ${world.isin} Total Expense Ratio 0.00%`,world).rate,0);
  const doc=`${amundi.isin} - Devise : EUR Date de production du document d‘informations clés : 28/04/2026. Frais de gestion et autres coûts administratifs\nou d’exploitation\n0,20% de la valeur`;
  assert.deepEqual(parseEtfFee(doc,amundi),{rate:.002,documentDate:"2026-04-28",metric:"Frais de gestion et autres coûts administratifs ou d’exploitation"});
  for(const html of [`ISIN WRONG Total Expense Ratio 0.2% ${world.isin}`,`ISIN ${world.isin} Performance 0.2%`,`ISIN ${world.isin} Total Expense Ratio 0.2% Total Expense Ratio 0.3%`]) assert.throws(()=>parseEtfFee(html,world));
  assert.throws(()=>parseEtfFee(doc.replace("28/04/2026","31/02/2026"),amundi));
});

test("store cancels stale selections, preserves empty selection and erases data on late entitlement denial", async () => {
  let pending: ReturnType<typeof later<FundComposition[]>> | undefined, denied=false;
  const store=createPremiumAnalysis(props({ loadCompositions: async ()=> { if(denied) throw Object.assign(new Error("denied"),{status:403}); return pending?.promise ?? analysisCompositions; } }));
  await store.refresh(); assert.deepEqual(store.getSnapshot().selected,["1"]);
  const old = later<FundComposition[]>(); pending=old; store.select("2"); pending=undefined; store.select("1");
  await new Promise(resolve=>setTimeout(resolve,0)); assert.deepEqual(store.getSnapshot().selected,["2"]);
  old.resolve([]); await new Promise(resolve=>setTimeout(resolve,0)); assert.equal(store.getSnapshot().compositions.length,analysisCompositions.length);
  store.select("2"); await store.refresh(); assert.deepEqual(store.getSnapshot().selected,[]);
  denied=true; store.select("1"); await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(store.getSnapshot().status,"forbidden"); assert.equal(store.getSnapshot().context,null); assert.deepEqual(store.getSnapshot().fees,[]);
  store.dispose();
  let calls=0; const free=createPremiumAnalysis(props({premium:false,load:async()=>{calls++;return fixture();}})); await free.refresh(); assert.equal(calls,0);
  const deferred=later<EtfFee[]>(), stale=createPremiumAnalysis(props({loadFees:async()=>deferred.promise}));
  const read=stale.refresh(); await new Promise(resolve=>setTimeout(resolve,0)); stale.dispose(); deferred.resolve(analysisFees); await read; assert.deepEqual(stale.getSnapshot().fees,[]);
});

Object.assign(process.env,{JWT_SECRET:"analysis-test",BILLING_ENABLED:"true",STRIPE_SECRET_KEY:"fixture",STRIPE_WEBHOOK_SECRET:"fixture"});
test("API and client check live Premium, session, privacy, ownership scope and bounded requests",async()=>{
  const {createPremiumAnalysisRoutes}=await import("../apps/backend/src/routes/premium-analysis.routes.ts");
  let paid=true,reads=0;
  const app=express(); app.use(express.json()); app.use("/premium-analysis",createPremiumAnalysisRoutes({paid:async()=>paid,
    portfolios:async userId=>{reads++;return userId===1?fixture().portfolios.slice(0,1):[];}, quotes:async()=>fixture().portfolios[0].quotes,
    rates:async()=>({base:"EUR",rates:{EUR:1},updatedAt:new Date().toISOString(),status:"fresh"}), fees:async isins=>analysisFees.filter(row=>isins.includes(row.isin))}));
  const server=app.listen(0,"127.0.0.1");await new Promise<void>(resolve=>server.once("listening",resolve));const address=server.address();assert.ok(address&&typeof address==="object");const baseUrl=`http://127.0.0.1:${address.port}`;
  const token=jwt.sign({userId:"1",tier:"paid"},process.env.JWT_SECRET!);
  const request=(auth:string|null=token,body?:unknown)=>fetch(`${baseUrl}/premium-analysis${body?"/fees":""}`,{method:body?"POST":"GET",headers:{"Content-Type":"application/json",...(auth?{Authorization:`Bearer ${auth}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
  try{
    assert.equal((await request(null)).status,401);assert.equal((await request(jwt.sign({userId:"1"},process.env.JWT_SECRET!,{expiresIn:-1}))).status,401);
    paid=false;assert.equal((await request()).status,403);assert.equal(reads,0);paid=true;
    const r=await request();assert.equal(r.status,200);assert.match(r.headers.get("cache-control")!,/no-store/);assert.equal((await r.json()).portfolios.length,1);
    assert.equal((await (await request(jwt.sign({userId:"2"},process.env.JWT_SECRET!))).json()).portfolios.length,0);
    assert.equal((await request(token,{isins:Array(51).fill(ETF_CATALOG[0].isin)})).status,400);
    assert.equal((await request(token,{isins:[],userId:2})).status,400);
    const client=createApiClient({baseUrl,deviceLabel:"test",storage:{get:async()=>({user:{id:1,email:"test@example.test",tier:"paid"},tokens:{accessToken:token,refreshToken:"fixture",expiresAt:Date.now()+100000}}),set:async()=>{},clear:async()=>{}}});
    assert.equal((await client.getPremiumAnalysis()).portfolios.length,1);
    assert.equal((await client.getEtfFees([ETF_CATALOG[0].isin,ETF_CATALOG[0].isin])).length,1);
    paid=false;await assert.rejects(()=>client.getEtfFees([ETF_CATALOG[0].isin]),error=>(error as {status:number}).status===403);
  }finally{await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
});

test("fee service shares downloads, persists provenance and falls back visibly on source failure",async()=>{
  const {createEtfFeeService}=await import("../apps/backend/src/services/etf-fee.service.ts");
  let time=Date.parse("2026-11-29T10:00:00Z"),calls=0,offline=false;
  const entry=ETF_CATALOG.find(item=>item.isin==="IE00B4L5Y983")!, cache=new Map<string,unknown>();
  const service=createEtfFeeService({storage:{get:async key=>cache.get(key),set:async(key,value)=>{cache.set(key,value);}},now:()=>time,fetch:async()=>{calls++;return offline?new Response("offline",{status:503}):new Response(`ISIN ${entry.isin} Total Expense Ratio 0.20%`);}});
  const results=await Promise.all([service.get([entry.isin]),service.get([entry.isin])]); assert.equal(calls,1);assert.equal(results[0][0].rate,.002);
  time+=86400001;offline=true;
  const [stale]=await service.get([entry.isin]);assert.equal(stale.status,"stale");assert.equal(stale.fetchedAt,results[0][0].fetchedAt);
  await service.get([entry.isin]);assert.equal(calls,3);
  assert.equal((await service.get(["US0378331005"]))[0].status,"unsupported");
  assert.equal((await service.get(["IE00B5BMR087"]))[0].rate,null);
});
