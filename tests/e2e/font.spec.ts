import { test, expect, type Response } from "@playwright/test";

// CSS.getPlatformFontsForNode is available only through Chromium's DevTools Protocol.
test.use({ browserName: "chromium" });

test("mobile UI uses the local variable WOFF2 and loads the full font only for missing glyphs", async ({ page }) => {
  const files: Response[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "font") files.push(response);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/strategy");
  const session = await page.context().newCDPSession(page);
  await session.send("DOM.enable");
  await session.send("CSS.enable");
  const { root } = await session.send("DOM.getDocument");

  // The requested font family alone cannot tell us if a system font rendered the text.
  const checkGlyphs = async (text: string) => {
    await page.evaluate(async (text) => {
      const probe = document.createElement("span");
      probe.id = "font-probe";
      probe.textContent = text;
      document.body.append(probe);
      probe.getBoundingClientRect();
      await document.fonts.ready;
    }, text);
    const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#font-probe" });
    const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
    expect(fonts).toEqual([expect.objectContaining({ familyName: expect.stringMatching(/^Noto Sans KR/), isCustomFont: true, glyphCount: text.length })]);
    await page.locator("#font-probe").evaluate((element) => element.remove());
  };
  await checkGlyphs("매수·매도0123456789KST₩$−%");
  expect(files).toHaveLength(1);
  expect(files[0].url()).toMatch(/\.woff2$/);
  expect((await files[0].body()).byteLength).toBeLessThan(500_000);
  expect(await page.evaluate(() => [...document.fonts].some((face) => face.status === "loaded" && face.weight === "100 900"))).toBe(true);

  await checkGlyphs("힣漢");
  expect(files).toHaveLength(2);
  expect(files[1].url()).toMatch(/\.ttf$/);
  await session.detach();
});
