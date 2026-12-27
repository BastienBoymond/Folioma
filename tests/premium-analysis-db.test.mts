import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import jwt from "jsonwebtoken";
import express from "express";
import { exposureQuote, exposureHoldings } from "./fixtures/exposure-data.mts";
const url=process.env.FOLIOMA_TEST_DATABASE_URL;
test("actual database isolates all portfolios and revokes Premium independently of stale JWT claims",{skip:!url},async()=>{
  const target=new URL(url!);assert.ok(["localhost","127.0.0.1"].includes(target.hostname)&&target.pathname==="/folioma_test");
  Object.assign(process.env,{DATABASE_URL:url,JWT_SECRET:"premium-analysis-db",BILLING_ENABLED:"true",STRIPE_SECRET_KEY:"fixture",STRIPE_WEBHOOK_SECRET:"fixture"});
  const sql=new pg.Pool({connectionString:url});
  const {createPremiumAnalysisRoutes,premiumAnalysisDependencies}=await import("../apps/backend/src/routes/premium-analysis.routes.ts");
  const {closeDB}=await import("../apps/backend/src/db/index.ts");
  const app=express();app.use(express.json());app.use("/premium-analysis",createPremiumAnalysisRoutes({...premiumAnalysisDependencies,quotes:async holdings=>holdings.map(()=>exposureQuote(exposureHoldings[0]))}));
  const server=app.listen(0,"127.0.0.1");await new Promise<void>(resolve=>server.once("listening",resolve));const address=server.address();assert.ok(address&&typeof address==="object");
  const token=jwt.sign({userId:"98001",tier:"paid"},process.env.JWT_SECRET!);
  const request=()=>fetch(`http://127.0.0.1:${address.port}/premium-analysis`,{headers:{Authorization:`Bearer ${token}`}});
  try{
    await sql.query("INSERT INTO users(id,email,tier) VALUES (98001,'analysis@example.test','paid'),(98002,'private-analysis@example.test','paid')");
    await sql.query("INSERT INTO portfolios(id,user_id,name) VALUES (98011,98001,'PEA'),(98012,98001,'Vide'),(98013,98002,'SECRET')");
    await sql.query("INSERT INTO portfolio_stocks(id,portfolio_id,code,shares,cost_basis,asset_type) VALUES ('analysis-holding',98011,'FR001400U5Q4',2,17,'stock'),('secret-holding',98013,'PRIVATE',999,999,'stock')");
    const response=await request(); assert.equal(response.status,200);const body=await response.json();assert.equal(body.portfolios.length,2);assert.ok(!JSON.stringify(body).includes("SECRET"));assert.ok(!JSON.stringify(body).includes("PRIVATE"));
    assert.equal(body.portfolios.find((p:{id:string})=>p.id==="98011").holdings[0].shares,2);
    await sql.query("UPDATE users SET tier='free' WHERE id=98001");assert.equal((await request()).status,403);
    await sql.query("DELETE FROM users WHERE id=98001");assert.equal((await request()).status,403);
  }finally{await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));await sql.query("DELETE FROM users WHERE id IN (98001,98002)");await sql.end();await closeDB();}
});
