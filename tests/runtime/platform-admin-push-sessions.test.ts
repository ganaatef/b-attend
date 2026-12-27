import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
const mocks=vi.hoisted(()=>({session:vi.fn(), cookie:vi.fn()}));
vi.mock("next/headers",()=>({cookies:async()=>({get:mocks.cookie})}));
vi.mock("@/lib/auth/session",()=>({getSession:mocks.session}));
vi.mock("@/lib/notifications/push",()=>({pushEnabled:()=>true,sendPlatformFcm:vi.fn()}));
import { POST } from "@/app/api/platform-admin/push/route";
import { platformPushSessionData, revokePlatformPushSession } from "@/lib/auth/platform-push-session";
const db = new PrismaClient();
const suffix=randomUUID();
let id:string;
const cookie="synthetic-browser-cookie-"+suffix;
const token="synthetic-fcm-token-"+suffix;
const installationId=randomUUID();
const session=()=>({sub:id,kind:"platform",role:"SUPER_ADMIN",iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600});
function request(){return new NextRequest("https://teamlano.example.com/api/platform-admin/push",{method:"POST",headers:{origin:"https://teamlano.example.com","x-teamlano-admin":"native-v1","content-type":"application/json"},body:JSON.stringify({installationId,token,locale:"ar"})})}
beforeAll(async()=>{
 id=(await db.platformUser.create({data:{email:"qa-"+suffix+"@example.com",name:"Synthetic QA only",passwordHash:"not-real",role:"SUPER_ADMIN",status:"ACTIVE"}})).id;
 mocks.cookie.mockReturnValue({value:cookie});
 mocks.session.mockImplementation(async()=>session());
});
afterAll(async()=>{if(id)await db.platformUser.delete({where:{id}});await db.$disconnect()});
describe("isolated real PostgreSQL platform push lifecycle",()=>{
 it("preserves a logout tombstone against concurrent token registration, without tenant records",async()=>{
   expect((await POST(request())).status).toBe(200);
   let data=platformPushSessionData(cookie,session());
   expect(await db.platformPushDevice.findUniqueOrThrow({where:{installationId}})).toMatchObject({sessionId:data.id,token});
   const attempted=await Promise.all([POST(request()),revokePlatformPushSession(cookie,session())]);
   expect([200,401]).toContain(attempted[0].status);
   expect((await db.platformPushSession.findUniqueOrThrow({where:{id:data.id}})).revokedAt).not.toBeNull();
   expect((await POST(request())).status).toBe(401);
   // A different signed-up browser session can rebind this installation.
   const fresh="synthetic-fresh-"+suffix;
   mocks.cookie.mockReturnValue({value:fresh});
   expect((await POST(request())).status).toBe(200);
   data=platformPushSessionData(fresh,session());
   expect(await db.platformPushDevice.findUniqueOrThrow({where:{installationId}})).toMatchObject({sessionId:data.id,token});
   expect(await db.pushDevice.count({where:{token}})).toBe(0);
 });
});
