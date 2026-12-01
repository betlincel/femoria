import { assert, assertEquals } from "jsr:@std/assert@1";
import { secretEquals } from "./secure.ts";
import { isAllowedOrigin, safeReturnUrl } from "./cors.ts";

Deno.test("secretEquals: doğru, yanlış ve boş sır", async () => {
  assert(await secretEquals("abc", "abc"));
  assert(!(await secretEquals("abd", "abc")));
  assert(!(await secretEquals("", "")));      // sır tanımsızsa kapalı
  assert(!(await secretEquals("abc", "")));
});

Deno.test("safeReturnUrl: javascript: ve başka şemalar yedeğe düşer", () => {
  assertEquals(safeReturnUrl("javascript:alert(1)", "https://x.test/"), "https://x.test/");
  assertEquals(safeReturnUrl("", "https://x.test/"), "https://x.test/");
  assert(isAllowedOrigin("http://localhost:5173"));
  assert(!isAllowedOrigin("https://evil.test"));
});
