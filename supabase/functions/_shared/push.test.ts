import { assert, assertEquals } from "jsr:@std/assert@1";
import { buildPayload, safePath } from "./push.ts";

Deno.test("safePath: yalnız site içi yol", () => {
  assertEquals(safePath("/sohbet/abc-123"), "/sohbet/abc-123");
  assertEquals(safePath("//evil.test"), null);
  assertEquals(safePath("https://evil.test"), null);
  assertEquals(safePath("javascript:alert(1)"), null);
  assertEquals(safePath(null), null);
});

Deno.test("buildPayload: mesaj metni yok, etiket sohbete göre", () => {
  const p = buildPayload({ kind: "mesaj", subject: "Bahar size yeni bir mesaj gönderdi", body: "\"Mum\" hakkında yeni bir mesajınız var.", link: "/sohbet/c1" });
  assertEquals(p.body, "Okumak için dokunun.");
  assertEquals(p.tag, "m-sohbet-c1");
  assertEquals(p.link, "/sohbet/c1");
});

Deno.test("buildPayload: uzun gövde kırpılır, kötü bağlantı atılır", () => {
  const p = buildPayload({ kind: "kargoda", subject: "S".repeat(200), body: "x ".repeat(300), link: "//evil" });
  assert(p.title.length <= 90 && p.body.length <= 120);
  assertEquals(p.link, null);
  assertEquals(p.tag, "k-kargoda");
});
