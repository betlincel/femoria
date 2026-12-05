// Kullanım: ROUTE=/rehber W=1280 SCROLL=800 node masaustu-gorunum.cjs  (yalnız görünür alan)
const { open } = require("./harness-masaustu.cjs");
(async () => {
  const width = +(process.env.W || 1280);
  const t = await open({ width, height: +(process.env.H || 900), loggedIn: process.env.OUT !== "1", deviceScaleFactor: 1 });
  await t.go(process.env.ROUTE || "/rehber");
  await t.page.evaluate((y) => window.scrollTo(0, y), +(process.env.SCROLL || 0));
  await t.page.waitForTimeout(400);
  console.log("ovf", await t.overflow());
  await t.shot(process.env.NAME || "gorunum", { full: false });
  await t.close();
})();
