import { expect, it } from "vitest";
import { platformFcmPayload } from "@/lib/notifications/push";
it("sends a data-only generic platform event; the app may discard it after logout", () => {
  expect(platformFcmPayload("synthetic-token")).toEqual({message:{
    token:"synthetic-token",
    data:{kind:"platform_update"},
    android:{priority:"high",ttl:"3600s"}
  }});
});
