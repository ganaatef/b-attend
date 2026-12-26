import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { proxy } from "@/proxy";
const secret="synthetic-admin-proxy-test-key-only";
async function call(path:string, kind:"platform"|"tenant"|null, native = true){
 vi.stubEnv("SESSION_SECRET",secret);
 const token = kind && await new SignJWT({sub:"synthetic-"+kind,kind,role:kind==="platform"?"SUPER_ADMIN":"EMPLOYEE",...(kind==="tenant"?{tenantId:"synthetic"}:{})}).setProtectedHeader({alg:"HS256"}).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(secret));
 const headers:Record<string,string>={ "x-forwarded-for":"192.0.2.10", "user-agent":native?"Mozilla TeamLanoAdmin/1.0":"Mozilla" };
 if(token)headers.cookie="battend_session="+token;
 return proxy(new NextRequest("https://teamlano.example.com"+path,{headers}));
}
afterEach(()=>vi.unstubAllEnvs());
describe("native platform shell role separation",()=>{
 it("requires a platform-authenticated cookie for the new endpoint",async()=>{
  expect((await call("/api/platform-admin/push",null)).status).toBe(401);
  expect((await call("/api/platform-admin/push","tenant")).status).toBe(403);
  expect((await call("/api/platform-admin/push","platform")).headers.get("x-middleware-next")).toBe("1");
 });
 it("refuses tenant UI in native admin but keeps ordinary employee web flows",async()=>{
  const denied=await call("/dashboard","tenant");
  expect(denied.status).toBe(307);
  expect(new URL(denied.headers.get("location")!).pathname).toBe("/login");
  expect((await call("/dashboard","tenant",false)).headers.get("x-middleware-next")).toBe("1");
 });
});
