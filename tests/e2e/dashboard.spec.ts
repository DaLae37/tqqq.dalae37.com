import { readFile } from "node:fs/promises";
import { test, expect, type Locator } from "@playwright/test";

// The embed is isolated from third-party availability in automated UI checks.
const widgetScript = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
test.beforeEach(async ({ page }) => {
  await page.route(widgetScript, (route) => route.fulfill({ contentType: "application/javascript", body: `(() => { const script = document.currentScript; const frame = document.createElement("iframe"); frame.src = "https://www.tradingview-widget.com/embed-widget/advanced-chart/?fixture=1"; frame.style.cssText = "width:100%;height:100%;border:0"; script.parentElement.querySelector(".tradingview-widget-container__widget").append(frame); })();` }));
  await page.route("https://www.tradingview-widget.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>TradingView test fixture</title><p>Isolated widget fixture</p>" }));
});

test("all pages and RSC are public, missing data stays empty and demo routes are removed", async ({ request }) => {
  for (const path of ["/", "/strategy", "/backtest", "/market", "/trades", "/portfolio", "/engine", "/status", "/dashboard", "/healthz"]) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["www-authenticate"]).toBeUndefined();
    if (path !== "/healthz") expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.text()).not.toContain("8023.76");
  }
  for (const path of ["/", "/strategy", "/backtest", "/market", "/trades", "/portfolio", "/engine", "/status", "/dashboard"]) expect((await request.get(path, { headers: { RSC: "1" } })).status()).toBe(200);
  for (const path of ["/demo", "/demo/market", "/demo/trades", "/api/demo/status", "/api/demo/market", "/api/dashboard/market"]) expect((await request.get(path)).status()).toBe(404);
  const response = await request.get("/api/dashboard/status");
  expect(response.status()).toBe(503);
  expect(await response.json()).toMatchObject({ source: "disabled", data: null, error: "not_configured" });
});

test("engine guide works without a connection and leads to the status page", async ({ page }) => {
  await page.goto("/dashboard/engine");
  await expect(page.getByRole("heading", { name: "거래 엔진", exact: true })).toBeVisible();
  await expect(page.locator(".engine-flow li")).toHaveCount(4);
  await expect(page.locator(".engine-stack")).toContainText("Python 3.12");
  await expect(page.getByRole("link", { name: "엔진 소스 코드 (private) ↗" })).toHaveAttribute("href", "https://github.com/DaLae37/tqqq.dalae37.com-engine");
  await expect(page.locator(".engine-strip, .data-error, .refresh-controls")).toHaveCount(0);
  await page.getByRole("link", { name: "현재 엔진 상태 보기" }).click();
  await expect(page).toHaveURL("/status");
  for (const path of ["/status", "/health", "/dashboard/health", "/dashboard/status"]) {
    await page.goto(path);
    await expect(page).toHaveTitle("엔진 상태 — 200TQQQ");
    await expect(page.getByRole("heading", { name: "엔진 상태", exact: true })).toBeVisible();
    await expect(page.locator(".engine-strip")).toHaveCount(1);
    await expect(page.getByRole("navigation").getByRole("link", { name: "Status" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".health-panel")).toContainText("읽기 API 준비");
  }
});

test("Dashboard shows only QQQ daily candles and a single 200-period SMA study", async ({ page }) => {
  for (const path of ["/", "/dashboard"]) {
    await page.goto(path);
    await expect(page.locator(".engine-strip")).toHaveCount(1);
    await expect(page.locator(".engine-strip")).not.toContainText("SGOV");
    await expect(page.getByRole("heading", { name: "QQQ 일봉과 SMA200" })).toBeVisible();
    const script = page.locator(`.chart-panel script[src="${widgetScript}"]`);
    await expect(script).toHaveCount(1);
    const settings = JSON.parse((await script.textContent())!);
    expect(settings).toMatchObject({ symbol: "NASDAQ:QQQ", interval: "D", style: "1", hide_volume: true });
    expect(settings.studies).toEqual([{ id: "MASimple@tv-basicstudies", inputs: { length: 200 } }]);
  }
});

test("Market stacks all four official charts in order and follows the site theme without engine data", async ({ page }) => {
  await page.goto("/market");
  await expect(page.locator(".engine-strip, .data-error, .refresh-controls")).toHaveCount(0);
  const symbols = ["NASDAQ:QQQ", "NASDAQ:TQQQ", "AMEX:SPYM", "NYSE:SGOV"];
  await expect(page.locator(".chart-stack h3")).toHaveText(["QQQ", "TQQQ", "SPYM", "SGOV"]);
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    for (const symbol of symbols) {
      const ticker = symbol.split(":")[1];
      const chart = page.getByRole("region", { name: ticker, exact: true });
      await expect(chart.getByRole("link")).toHaveAttribute("href", `https://www.tradingview.com/symbols/${symbol.replace(":", "-")}/`);
      await expect(chart.getByTitle(`${ticker} 시세 — TradingView 공식 위젯`)).toBeVisible();
      const script = chart.locator(`script[src="${widgetScript}"]`);
      await expect.poll(async () => JSON.parse((await script.textContent())!)).toMatchObject({
        symbol, interval: "D", allow_symbol_change: false, theme,
      });
      await expect(script).not.toHaveText(/token|orders|signals|fills|8023/);
      const settings = JSON.parse((await script.textContent())!);
      expect(settings.hide_volume).toBeUndefined();
      if (ticker === "QQQ" || ticker === "TQQQ") {
        expect(settings.studies).toEqual([{ id: "MASimple@tv-basicstudies", inputs: { length: 200 } }]);
      } else {
        expect(settings.studies).toBeUndefined();
      }
    }
  }
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const frames = page.locator(".chart-panel iframe");
    await expect(frames).toHaveCount(symbols.length);
    const rects = await frames.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON()));
    for (let i = 1; i < rects.length; i++) {
      expect(rects[i].top).toBeGreaterThan(rects[i - 1].bottom);
      expect(rects[i].left).toBe(rects[0].left);
    }
  }
  await expect(page.locator("footer").getByRole("link", { name: "TradingView", exact: true })).toBeVisible();
});

test("chart credits retain readable contrast after the embed injects its styles", async ({ page }) => {
  for (const path of ["/", "/market"]) {
    await page.goto(path);
    const count = path === "/" ? 1 : 4;
    const charts = page.locator('.chart-stack > section[data-state="ready"]');
    await expect(charts).toHaveCount(count);
    await page.addStyleTag({ content: `
      .tradingview-widget-copyright span { color: #b2b5be !important; }
      .tradingview-widget-copyright .blue-text { color: #2962ff !important; }
    ` });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      // A theme change replaces each iframe. The previous theme may still be ready for a frame.
      const scripts = charts.locator(`script[src="${widgetScript}"]`);
      await expect.poll(async () => (await scripts.allTextContents()).map(text => JSON.parse(text).theme))
        .toEqual(Array(count).fill(colorScheme));
      await expect(charts.locator("iframe")).toHaveCount(count);
      const credits = page.locator(".chart-stack .tradingview-widget-copyright");
      await expect(credits).toHaveCount(count);
      const ratios = await credits.evaluateAll(nodes => {
        function luminance(color: string) {
          const [r, g, b] = color.match(/\d+/g)!.map(value => {
            const channel = Number(value) / 255;
            return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
          });
          return .2126 * r + .7152 * g + .0722 * b;
        }
        return nodes.flatMap(node => {
          const background = luminance(getComputedStyle(node.closest(".panel")!).backgroundColor);
          return [...node.querySelectorAll("span")].map(span => {
            const text = luminance(getComputedStyle(span).color);
            return (Math.max(text, background) + .05) / (Math.min(text, background) + .05);
          });
        });
      });
      expect(ratios).toHaveLength(count * 2);
      expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
      for (const credit of await credits.all()) {
        await expect(credit).toBeVisible();
        await expect(credit).toContainText("chart by TradingView");
      }
    }
  }
});

test("blocked widget offers retry and a source link without synthetic prices", async ({ page }) => {
  await page.route(widgetScript, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByText("TradingView 위젯을 불러오지 못했습니다.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 불러오기", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "QQQ chart", exact: true })).toHaveAttribute("href", "https://www.tradingview.com/symbols/NASDAQ-QQQ/");
  await expect(page.locator(".chart-heading")).not.toContainText("$");
  await expect(page.locator(".summary-card")).toHaveCount(4);
});

test("public BFF rejects arbitrary resources, URLs, invalid pagination and writes", async ({ request }) => {
  for (const path of ["/api/dashboard/status?url=https://example.com", "/api/dashboard/orders?limit=201", "/api/dashboard/orders?offset=-1", "/api/dashboard/overview?url=https://example.com"]) expect((await request.get(path)).status()).toBe(400);
  expect((await request.get("/api/dashboard/anything")).status()).toBe(404);
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) expect((await request.fetch("/api/dashboard/orders", { method })).status()).toBe(405);
});

test("mobile navigation shares the width equally and keeps enlarged labels inside their links", async ({ page }) => {
  const links = page.locator(".main-nav a");
  for (const path of ["/", "/portfolio"]) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    await expect(links).toHaveCount(8);
    for (const [width, size] of [[320, 16], [390, 16], [433, 24]]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
      const layout = await links.evaluateAll(anchors => anchors.map(link => {
        const box = link.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(link.firstElementChild ?? link);
        const text = range.getBoundingClientRect();
        return { width: box.width, top: box.top, fits: range.getClientRects().length === 1 && text.left >= box.left - .5 && text.right <= box.right + .5 };
      }));
      const context = `${path} at ${width}px with ${size}px text`;
      expect(new Set(layout.map(link => link.top)).size, context).toBe(2);
      expect(layout.every(link => link.fits), context).toBe(true);
      if (size === 16) {
        const widths = layout.map(link => link.width);
        expect(Math.max(...widths) - Math.min(...widths), context).toBeLessThanOrEqual(.5);
      }
    }
  }
});

test.describe("mobile menu taps", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("the brand and both external links keep their labels visible on tap", async ({ page }) => {
    await page.goto("/backtest");
    const links = page.locator(".brand, .header-links a");
    await expect(links).toHaveCount(3);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const highlight = await page.locator(".main-nav a:not([aria-current])").first()
        .evaluate(link => getComputedStyle(link).getPropertyValue("-webkit-tap-highlight-color"));
      expect(highlight).toMatch(/^rgba\(.+, 0\.\d+\)$/);
      for (const link of await links.all()) {
        await expect(link).toHaveCSS("-webkit-tap-highlight-color", highlight);
      }
    }
  });

  test("tapping the current menu keeps its text contrast over the selected background", async ({ page }) => {
    await page.goto("/backtest");
    const current = page.locator(".main-nav a[aria-current]");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [320, 390, 720]) {
        await page.setViewportSize({ width, height: 844 });
        const ratio = await current.evaluate(link => {
          const style = getComputedStyle(link);
          const tap = style.getPropertyValue("-webkit-tap-highlight-color");
          const ctx = document.createElement("canvas").getContext("2d")!;
          // The native tap color covers both the text and the selected background.
          function luminance(...layers: string[]) {
            ctx.clearRect(0, 0, 1, 1);
            for (const color of layers) {
              ctx.fillStyle = color;
              ctx.fillRect(0, 0, 1, 1);
            }
            const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, value => {
              const channel = value / 255;
              return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
            });
            return .2126 * r + .7152 * g + .0722 * b;
          }
          const bg = luminance(getComputedStyle(link.closest("header")!).backgroundColor, style.backgroundColor, tap);
          const fg = luminance(style.color, tap);
          return { tap, contrast: (Math.max(bg, fg) + .05) / (Math.min(bg, fg) + .05) };
        });
        expect(ratio.tap).toMatch(/^rgba\(.+, 0\.\d+\)$/);
        expect(ratio.contrast, `${colorScheme} at ${width}px`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("the tap highlight stays inside each link and the next row remains tappable", async ({ page }) => {
    const menu = page.locator(".main-nav");
    const links = menu.getByRole("link");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/backtest");
      await page.evaluate(() => document.fonts.ready);
      await expect(links).toHaveCount(8);
      // Chrome includes the hidden sizing labels in the tap highlight if they overflow the link.
      const overflow = await links.evaluateAll(nodes => nodes
        .filter(link => link.scrollHeight > link.clientHeight).map(link => link.textContent));
      expect(overflow, colorScheme).toEqual([]);
      const highlight = await menu.locator("[aria-current]").evaluate(link => getComputedStyle(link).backgroundColor);
      expect(highlight).not.toBe("rgba(0, 0, 0, 0)");
      // Chrome paints the tap highlight over the label, not behind it.
      expect(highlight, colorScheme).toMatch(/^rgba\(.+, 0\.\d+\)$/);
      for (const name of ["Engine", "Status"]) {
        const link = menu.getByRole("link", { name, exact: true });
        await expect(link).toHaveCSS("-webkit-tap-highlight-color", highlight);
        await link.tap();
        await expect(link).toHaveAttribute("aria-current", "page");
      }
    }
  });
});

test("mobile navigation reflows when enlarged text and letter spacing no longer fit", async ({ page }) => {
  const menu = page.locator(".main-nav");
  async function check(width: number, rows: number) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => menu.evaluate(nav => {
      const root = document.documentElement;
      const links = [...nav.querySelectorAll("a")];
      const outside = links.filter(link => {
        const box = link.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(link.firstElementChild ?? link);
        const text = range.getBoundingClientRect();
        return box.left < -.5 || box.right > root.clientWidth + .5 || range.getClientRects().length !== 1 ||
          text.left < box.left - .5 || text.right > box.right + .5;
      });
      return {
        links: links.length, rows: new Set(links.map(link => link.getBoundingClientRect().top)).size,
        outside: outside.map(link => link.textContent), menuOverflow: nav.scrollWidth - nav.clientWidth,
        pageOverflow: root.scrollWidth - root.clientWidth,
      };
    }), { message: `navigation at ${width}px` }).toEqual({ links: 8, rows, outside: [], menuOverflow: 0, pageOverflow: 0 });
  }
  for (const path of ["/", "/portfolio"]) {
    await page.goto(path);
    await page.evaluate(() => { document.documentElement.style.fontSize = "24px"; });
    await page.evaluate(() => document.fonts.ready);
    await check(433, 2);
    const spacing = await page.addStyleTag({ content: ".main-nav a { letter-spacing: .12em; }" });
    for (const width of [433, 440, 432, 390, 320]) await check(width, 4);
    await check(620, 2);
    await check(433, 4);
    await spacing.evaluate(style => { style.parentNode?.removeChild(style); });
    await check(433, 2);
  }
});

test("enlarged navigation stays in place when the active page changes", async ({ page }) => {
  await page.goto("/");
  await page.addStyleTag({ content: "html { font-size: 24px; } .main-nav a { letter-spacing: .12em; }" });
  const menu = page.locator(".main-nav");
  const layout = () => menu.evaluate(nav => {
    const links = [...nav.querySelectorAll("a")].map(link => link.getBoundingClientRect());
    return {
      mainTop: document.querySelector("main")!.getBoundingClientRect().top,
      links: links.map(box => [box.left, box.top, box.width, box.height]),
    };
  });
  for (const width of [480, 481, 482]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    const dashboard = await layout();
    for (const name of ["Portfolio", "Dashboard"]) {
      const link = menu.getByRole("link", { name, exact: true });
      await link.click();
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(link).toHaveCSS("font-weight", "700");
      await expect(link).toHaveCSS("font-size", "21px");
      expect(await layout(), `${name} at ${width}px`).toEqual(dashboard);
    }
  }
});

test("keyboard focus stays below the top edge on the brand and every menu link", async ({ page, browserName }) => {
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await page.goto("/backtest");
  await page.evaluate(() => document.fonts.ready);
  const links = page.locator(".brand, .main-nav a");
  await expect(links).toHaveCount(9);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [390, 1200, 1201, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator(".skip-link").focus();
      for (const link of await links.all()) {
        await page.keyboard.press(tab);
        await expect(link).toBeFocused();
        const focus = await link.evaluate(element => {
          const style = getComputedStyle(element);
          const extent = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
          return {
            visible: element.matches(":focus-visible"), outline: style.outlineStyle, extent,
            fits: element.getBoundingClientRect().top >= extent, scrollY: window.scrollY,
          };
        });
        expect(focus, `${colorScheme} at ${width}px, ${await link.textContent()}`).toEqual({
          visible: true, outline: "solid", extent: 5, fits: true, scrollY: 0,
        });
      }
    }
  }
});

test("mobile navigation keeps keyboard focus inside the viewport and clear of adjacent links", async ({ page, browserName }) => {
  const links = page.locator(".main-nav").getByRole("link");
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  for (const [path, width, size, spacing, rows] of [
    ["/", 320, 32, .12, 4], ["/strategy", 320, 32, .12, 4], ["/", 320, 16, 0, 2],
    ["/portfolio", 433, 24, 0, 2], ["/", 465, 24, .12, 4], ["/", 490, 24, .12, 2],
  ] as const) {
    const context = `${path} at ${width}px with ${size}px text and ${spacing}em spacing`;
    await page.setViewportSize({ width, height: 844 });
    await page.goto(path);
    await page.addStyleTag({ content: `html { font-size: ${size}px; } .main-nav a { letter-spacing: ${spacing}em; }` });
    await page.evaluate(() => document.fonts.ready);
    await expect(links).toHaveCount(8);
    expect(await links.evaluateAll(nodes => new Set(nodes.map(node => node.getBoundingClientRect().top)).size), context).toBe(rows);
    await page.locator(".brand").focus();
    for (const link of await links.all()) {
      await page.keyboard.press(tab);
      await expect(link).toBeFocused();
      const focus = await link.evaluate(element => {
        const root = document.documentElement;
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        // The outline is painted outside the link and does not contribute to scrollWidth.
        const extent = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        const clear = [...document.querySelectorAll(".main-nav a")].every(other => {
          const next = other.getBoundingClientRect();
          return other === element || next.top !== box.top || box.right + extent <= next.left || box.left - extent >= next.right;
        });
        return {
          visible: element.matches(":focus-visible"), outline: style.outlineStyle, width: style.outlineWidth, offset: style.outlineOffset,
          fits: box.left >= extent && box.right + extent <= root.clientWidth && box.top >= extent && box.bottom + extent <= root.clientHeight,
          clear, aboveActiveLink: Number(style.zIndex) > 0,
        };
      });
      expect(focus, `${context}, focus on ${await link.textContent()}`).toEqual({
        visible: true, outline: "solid", width: "2px", offset: "3px", fits: true, clear: true, aboveActiveLink: true,
      });
    }
  }
});

test("mobile menu focus fits when enlarged branding and external links widen the header", async ({ page, browserName }) => {
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await page.goto("/backtest");
  await page.addStyleTag({ content: `
    html { font-size: 20px; }
    * { letter-spacing: .12em !important; word-spacing: .16em !important; line-height: 1.5 !important; }
  ` });
  await page.evaluate(() => document.fonts.ready);
  const links = page.locator(".main-nav a");
  await expect(links).toHaveCount(8);
  for (const width of [360, 361, 362, 363]) {
    await page.setViewportSize({ width, height: 844 });
    const overlap = await page.locator(".header-inner").evaluate(header => {
      const brand = header.querySelector(".brand")!.getBoundingClientRect();
      const external = header.querySelector(".header-links")!.getBoundingClientRect();
      return brand.right > external.left && brand.bottom > external.top;
    });
    expect(overlap, `header at ${width}px`).toBe(false);
    await page.locator(".brand").focus();
    for (const link of await links.all()) {
      await page.keyboard.press(tab);
      await expect(link).toBeFocused();
      await expect(link).toHaveCSS("outline-width", "2px");
      await expect(link).toHaveCSS("outline-offset", "3px");
      const space = await link.evaluate(element => {
        const box = element.getBoundingClientRect();
        return Math.min(box.left, document.documentElement.clientWidth - box.right);
      });
      expect(space, `${width}px, focus on ${await link.textContent()}`).toBeGreaterThanOrEqual(5);
    }
  }
});

test("the Impeccable menu example matches the mobile header and its keyboard focus", async ({ page, browserName }) => {
  const design = JSON.parse(await readFile("docs/agent/.impeccable/design.json", "utf8"));
  const menu = design.components.find((component: { kind: string }) => component.kind === "nav");
  await page.goto("/");
  // Isolate the example so the application's focus rules cannot hide missing styles.
  await page.evaluate(({ html, css }) => {
    const host = document.createElement("div");
    document.body.prepend(host);
    host.attachShadow({ mode: "open" }).innerHTML = `<style>${css}</style>${html}`;
  }, menu);
  const header = page.locator(".main-nav a"), example = page.locator(".ds-nav a");
  await expect(example).toHaveCount(8);
  const tapColor = await header.first().evaluate(link => getComputedStyle(link).getPropertyValue("-webkit-tap-highlight-color"));
  await expect(example.first()).toHaveCSS("-webkit-tap-highlight-color", tapColor);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const index of [0, 1]) {
      const color = await header.nth(index).evaluate(link => getComputedStyle(link).getPropertyValue("-webkit-tap-highlight-color"));
      await expect(example.nth(index)).toHaveCSS("-webkit-tap-highlight-color", color);
    }
  }
  // The standalone example has no logo above it to provide space for the outline.
  for (const width of [320, 390, 720, 721, 768, 1200, 1201, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    await example.first().focus();
    await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
    const link = example.nth(1);
    await expect(link).toBeFocused();
    await expect(link).toHaveCSS("outline-width", "2px");
    await expect(link).toHaveCSS("outline-offset", "3px");
    expect(await link.evaluate(node => node.getBoundingClientRect().top)).toBeGreaterThanOrEqual(5);
    const clearance = await example.evaluateAll(links => {
      const header = links[0].closest(".ds-header")!.getBoundingClientRect();
      return Math.min(...links.map(link => {
        const box = link.getBoundingClientRect();
        return Math.min(box.top - header.top, header.bottom - box.bottom);
      }));
    });
    expect(clearance, `menu example at ${width}px`).toBeGreaterThanOrEqual(5);
  }
  const layout = (links: Locator) => links.evaluateAll(nodes => {
    const top = nodes[0].getBoundingClientRect().top;
    return nodes.map(node => {
      const box = node.getBoundingClientRect();
      return {
        label: node.textContent, left: box.left, top: box.top - top, width: box.width, height: box.height,
        overflow: node.scrollHeight - node.clientHeight,
      };
    });
  });
  for (const [width, size, spacing] of [[320, 16, 0], [433, 24, 0], [465, 24, .12], [490, 24, .12], [320, 32, .12]]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
    for (const links of [header, example]) {
      await links.evaluateAll((nodes, spacing) => nodes.forEach(node => { (node as HTMLElement).style.letterSpacing = `${spacing}em`; }), spacing);
    }
    await page.evaluate(() => document.fonts.ready);
    expect(await layout(example), `menu example at ${width}px with ${size}px text`).toEqual(await layout(header));
  }
  await example.first().focus();
  await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
  const strategy = example.nth(1);
  await expect(strategy).toBeFocused();
  await expect(strategy).toHaveCSS("outline-width", "2px");
  await expect(strategy).toHaveCSS("outline-offset", "3px");
  await expect(strategy).toHaveCSS("z-index", "1");
});

for (const [path, width] of [["/", 433], ["/portfolio", 440]] as const) {
  test(`enlarged navigation fits before JavaScript loads and stays in place at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const scripts = Promise.withResolvers<void>();
    let waiting = false;
    const style = "<style>html { font-size: 24px; } .main-nav a { letter-spacing: .12em; }</style>";
    await page.route("**/_next/static/**/*.js", async route => {
      waiting = true;
      await scripts.promise;
      await route.continue();
    });
    await page.route(path, async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace("</head>", `${style}</head>`) });
    });
    const menu = page.locator(".main-nav");
    const layout = () => menu.evaluate(nav => {
      const root = document.documentElement;
      const links = [...nav.querySelectorAll("a")].map(link => link.getBoundingClientRect());
      return {
        rows: new Set(links.map(box => box.top)).size, outside: links.filter(box => box.left < 0 || box.right > root.clientWidth).length,
        overflow: root.scrollWidth - root.clientWidth, menuOverflow: nav.scrollWidth - nav.clientWidth,
        mainTop: document.querySelector("main")!.getBoundingClientRect().top,
      };
    });
    let initial;
    try {
      await page.goto(path, { waitUntil: "commit" });
      await expect.poll(() => waiting).toBe(true);
      await expect(menu.getByRole("link")).toHaveText(["Dashboard", "Strategy", "Backtest", "Engine", "Portfolio", "Trades", "Market", "Status"]);
      await expect(menu.locator("a").first()).toHaveCSS("font-size", "21px");
      // Wait for the menu font without forcing local fallbacks or waiting for blocked scripts in WebKit.
      const loaded = await page.evaluate(async () => {
        const family = getComputedStyle(document.documentElement).getPropertyValue("--font-noto-sans-kr-ui").trim();
        return (await document.fonts.load(`700 21px ${family}`, "Dashboard")).length;
      });
      expect(loaded).toBeGreaterThan(0);
      initial = await layout();
      expect(initial).toMatchObject({ rows: 4, outside: 0, overflow: 0, menuOverflow: 0 });
    } finally {
      scripts.resolve();
    }
    await page.waitForLoadState("load");
    await page.evaluate(() => document.fonts.ready);
    expect(await layout()).toEqual(initial);
  });
}

test("Strategy keeps both SMA200 conditions inside their cards when text is enlarged", async ({ page }) => {
  await page.goto("/strategy");
  const rules = page.locator(".strategy-rules :is(.reference-buy, .reference-sell) dd");
  await expect(rules).toHaveText(["QQQ 종가 > SMA200 × (1 + 매수 완충 폭)", "QQQ 종가 < SMA200 × (1 − 매도 완충 폭)"]);
  await page.evaluate(() => document.fonts.ready);
  for (const summary of await page.locator(".strategy-details summary").all()) await summary.click();
  for (const [width, size] of [[320, 32], [360, 32], [390, 32], [621, 32], [1041, 32], [320, 24], [320, 16]]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
    const layout = await rules.evaluateAll(elements => {
      const root = document.documentElement;
      // A formula can cross its card's padding without making the whole page scroll.
      const outside = elements.filter(element => {
        const box = element.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(element);
        const rects = [...range.getClientRects()];
        return !box.width || !box.height || !rects.length || rects.some(rect => rect.left < box.left - .5 || rect.right > box.right + .5 ||
          rect.top < box.top - .5 || rect.bottom > box.bottom + .5);
      });
      const containers = document.querySelectorAll(".strategy-guide, .strategy-guide .panel, .strategy-guide .table-scroll");
      const overflowing = [...containers].filter(node => node.scrollWidth > node.clientWidth + 1);
      return {
        count: elements.length, overflow: root.scrollWidth - root.clientWidth, outside: outside.map(element => element.textContent),
        overflowing: overflowing.map(node => node.className),
      };
    });
    expect(layout, `Strategy at ${width}px with ${size}px text`).toEqual({ count: 2, overflow: 0, outside: [], overflowing: [] });
  }
});

test("mobile header links fit with enlarged text", async ({ page }) => {
  await page.goto("/engine");
  const links = page.locator(".site-header").getByRole("link");
  await page.evaluate(() => document.fonts.ready);
  for (const size of [16, 24]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
    for (const width of [320, 360, 390, 431, 432, 433]) {
      await page.setViewportSize({ width, height: 844 });
      const layout = await links.evaluateAll(anchors => {
        const root = document.documentElement;
        const outside = anchors.filter(link => {
          const box = link.getBoundingClientRect();
          return !box.width || box.left < -.5 || box.right > root.clientWidth + .5 || link.scrollWidth > link.clientWidth + 1;
        });
        const rows = new Set(anchors.filter(link => link.closest("nav")).map(link => link.getBoundingClientRect().top));
        return { links: anchors.length, rows: rows.size, overflow: root.scrollWidth - root.clientWidth, outside: outside.map(link => link.textContent) };
      });
      expect(layout, `${width}px with ${size}px text`).toEqual({ links: 11, rows: size === 24 && width <= 432 ? 4 : 2, overflow: 0, outside: [] });
    }
  }
});

// A browser minimum enlarges the text without scaling the rem-based layout.
for (const minimum of [18, 24]) {
  test(`header links fit without overlap at a minimum font size of ${minimum}px`, async ({ playwright, baseURL }) => {
    const browser = await playwright.chromium.launch({ args: [`--blink-settings=minimumFontSize=${minimum}`] });
    try {
      const page = await browser.newPage({ baseURL });
      await page.goto("/engine");
      await page.evaluate(() => document.fonts.ready);
      const header = page.locator(".site-header");
      await expect(header.getByRole("link")).toHaveCount(11);
      await expect(header.locator(".main-nav a").first()).toHaveCSS("font-size", `${minimum}px`);
      for (const width of [320, 360, 390, 480, 620, 721, 768, 992, 993, 1200, 1201, 1280, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        const layout = await header.evaluate(element => {
          const viewport = document.documentElement.clientWidth;
          const outside = [...element.querySelectorAll("a")].filter(link => {
            const box = link.getBoundingClientRect();
            return !box.width || box.left < -.5 || box.right > viewport + .5 || link.scrollWidth > link.clientWidth + 1;
          });
          // Grid cells can fit while the text painted inside them overlaps.
          const labels = [...element.querySelectorAll("nav a")].map(link => {
            const range = document.createRange();
            range.selectNodeContents(link);
            return range.getBoundingClientRect();
          });
          const overlap = labels.some((box, i) => labels.slice(i + 1).some(other =>
            box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top));
          return { overflow: element.scrollWidth - viewport, outside: outside.map(link => link.textContent), overlap };
        });
        expect(layout, `header at ${width}px`).toEqual({ overflow: 0, outside: [], overlap: false });
      }
    } finally {
      await browser.close();
    }
  });
}

for (const width of [1440, 768, 390, 320]) {
  test(`public navigation and Light/Dark layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await expect(page.getByTitle("QQQ 시세 — TradingView 공식 위젯")).toBeVisible();
    await expect(page.locator(".chart-panel iframe")).toHaveCount(1);
    await expect(page.getByRole("navigation").getByRole("link")).toHaveText(["Dashboard", "Strategy", "Backtest", "Engine", "Portfolio", "Trades", "Market", "Status"]);
    await expect(page).toHaveTitle("200TQQQ");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("TQQQ 200d MA Strategy Dashboard");
    await expect(page.locator(".site-header")).not.toContainText("TQQQ 200d MA Strategy Dashboard");
    await expect(page.locator("body")).not.toContainText("READ ONLY");
    await expect(page.locator("meta[property='og:title']")).toHaveAttribute("content", "200TQQQ");
    await expect(page.locator(".site-header .brand")).toHaveText("200TQQQ메리츠증권 Open API · Super365");
    const license = page.locator("footer .cc-license");
    await expect(license).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
    await expect(license).toHaveAttribute("rel", "license noreferrer noopener");
    await expect(license).toContainText("CC BY 4.0.");
    await expect(license.locator("img")).toHaveCount(2);
    for (const icon of await license.locator("img").all()) expect(await icon.evaluate((node) => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0)).toBe(true);
    await expect(page.locator(".header-links").getByRole("link", { name: "메리츠 Open API ↗", exact: true })).toHaveAttribute("href", "https://openapi.imeritz.com/");
    await expect(page.locator(".page-heading > div > p:last-child")).toHaveText("메리츠증권 Open API와 Super365 계좌로 운용하는 TQQQ 자동매매 대시보드입니다.");
    await expect(page.getByRole("heading", { name: "200일선 매매 판단" })).toBeVisible();
    await expect(page.locator(".strategy-reference")).toContainText("QQQ 확정 종가와 SMA200을 확인할 수 없습니다.");
    await expect(page.locator(".summary-card").nth(1).locator(".card-label")).toHaveText("평가손익");
    await expect(page.locator(".reference-buy small")).toHaveText("SMA200 × (1 + 매수 완충 폭)");
    await expect(page.locator(".reference-sell small")).toHaveText("SMA200 × (1 − 매도 완충 폭)");
    await expect(page.locator(".summary-card strong")).toHaveText(["미연결", "미연결", "미연결", "미연결"]);
    await expect(page.locator(".summary-card")).toHaveCount(4);
    await expect(page.locator(".chart-toolbar, .table-filters, .strategy-panel, .demo-banner")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/dashboard-${width}.png`, fullPage: true });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => page.locator(`script[src="${widgetScript}"]`).textContent().then((value) => JSON.parse(value!).theme)).toBe("dark");
    await page.screenshot({ path: `test-results/dashboard-${width}-dark.png`, fullPage: true });
    for (const [name, path] of [["Strategy", "/strategy"], ["Backtest", "/backtest"], ["Engine", "/engine"], ["Portfolio", "/portfolio"], ["Trades", "/trades"], ["Market", "/market"], ["Status", "/status"], ["Dashboard", "/"]]) {
      const link = page.getByRole("navigation").getByRole("link", { name, exact: true });
      await link.click(); await expect(page).toHaveURL(path); await expect(link).toHaveAttribute("aria-current", "page");
      const titles: Record<string, string> = { Backtest: "백테스트", Engine: "거래 엔진", Portfolio: "보유 현황", Trades: "거래 이력", Status: "엔진 상태" };
      await expect(page).toHaveTitle(name === "Dashboard" ? "200TQQQ" : `${titles[name] ?? name} — 200TQQQ`);
      const descriptions: Record<string, string> = {
        Strategy: "QQQ의 200일 이동평균선을 기준으로 TQQQ를 매매하는 전략입니다.",
        Backtest: "2020.06.01 ~ 2026.12.17 · 1,647거래일 · 모의 투자",
        Engine: "메리츠증권 Super365 계좌에서 TQQQ 매매와 SPYM 적립, SGOV 파킹을 처리하는 엔진의 동작 원리입니다.",
        Market: "TradingView 공식 위젯으로 QQQ·TQQQ·SPYM·SGOV의 시세와 거래량을 확인합니다.",
        Trades: "TQQQ·SPYM·SGOV 주문을 종목·기간·상태별로 찾고 개별 체결 내역을 확인합니다.",
        Portfolio: "보유 자산과 매매손익, 자금 배분을 확인합니다.",
        Status: "엔진이 실행 중인지, 메리츠증권과 연결되어 있는지 확인합니다. 마지막 전략 평가에서 주문을 보류한 이유도 확인할 수 있습니다.",
        Dashboard: "메리츠증권 Open API와 Super365 계좌로 운용하는 TQQQ 자동매매 대시보드입니다.",
      };
      await expect(page.locator(".page-heading > div > p:last-child")).toHaveText(descriptions[name]);
      await expect(page.locator(".page-heading h1")).toHaveCSS("font-size", width <= 620 ? "24px" : "28px");
      await expect(page.locator(".engine-strip")).toHaveCount(name === "Dashboard" || name === "Status" ? 1 : 0);
      await expect(page.locator(".refresh-controls")).toHaveCount(name === "Backtest" || name === "Engine" || name === "Market" ? 0 : 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      if (name === "Engine") {
        const stages = page.locator(".engine-flow li");
        const first = await stages.nth(0).boundingBox(), second = await stages.nth(1).boundingBox();
        if (width === 1440) expect(second!.x).toBeGreaterThan(first!.x + first!.width);
        else expect(second!.y).toBeGreaterThan(first!.y + first!.height);
        await page.locator(".engine-guide").screenshot({ path: `test-results/engine-guide-${width}.png` });
      }
      if (name === "Strategy") {
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Strategy");
        await expect(page.getByRole("heading", { name: "QQQ SMA200으로 판단하고 TQQQ를 매매" })).toBeVisible();
        await expect(page.getByText("전략 명세 1.5", { exact: true })).toBeVisible();
        await expect(page.locator(".strategy-panel .strip-version b")).toHaveText("미연결");
        for (const summary of await page.locator(".strategy-details summary").all()) await summary.click();
        const examples = page.locator(".profit-examples table");
        await expect(examples.first().locator("tbody tr").nth(3).locator("td")).toHaveText(["+50%", "17주", "69주"]);
        await expect(examples.last().locator("tbody tr").nth(1).locator("td")).toHaveText(["+10%", "0주", "8주"]);
        await expect(page.getByRole("link", { name: "백테스트 결과 보기 ↗" })).toHaveAttribute("href", "/backtest");
        await expect(page.locator(".backtest, .backtest-table")).toHaveCount(0);
        await expect(page.locator("main")).not.toContainText("+665.44%");
        const parking = page.locator(".strategy-guide .panel").filter({ has: page.getByRole("heading", { name: "SGOV 달러 파킹" }) });
        await expect(parking.locator("ol li")).toHaveCount(6);
        await expect(parking.locator("ol li").nth(1)).toContainText("추가로 체결된 수량");
        await expect(parking.locator("ol li").nth(4)).toContainText("여전히 유효한지");
        await expect(page.getByText(/매도일 다음 미국 거래일부터 5거래일/)).toBeVisible();
        for (const table of await page.locator(".strategy-guide .table-scroll").all()) {
          expect(await table.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
        }
        await expect(page.getByText("확대 2회", { exact: true })).toBeVisible();
        await expect(parking).toContainText("프리마켓과 애프터마켓");
        await expect(page.locator(".strategy-guide")).toContainText("5거래일이 지난 금액만");
        await expect(page.getByText("이후 100%p마다", { exact: true })).toBeVisible();
        await page.emulateMedia({ colorScheme: "light" });
        for (const phrase of await page.locator(".strategy-nowrap").all()) {
          expect(await phrase.evaluate((element) => {
            const range = document.createRange(); range.selectNodeContents(element);
            return [...range.getClientRects()].length;
          })).toBe(1);
        }
        await page.locator(".strategy-guide > .panel").first().screenshot({ path: `test-results/strategy-opening-${width}.png` });
        await parking.screenshot({ path: `test-results/strategy-parking-${width}.png` });
        await page.screenshot({ path: `test-results/strategy-${width}-light.png`, fullPage: true });
        await page.emulateMedia({ colorScheme: "dark" });
        await page.screenshot({ path: `test-results/strategy-${width}-dark.png`, fullPage: true });
      }
      if (name === "Backtest") {
        const report = page.locator(".backtest");
        await expect(report.getByRole("heading", { level: 1 })).toHaveText("200TQQQ 전략 1.5 백테스트");
        await expect(report.getByRole("link", { name: "전략 설명 보기 →" })).toHaveAttribute("href", "/strategy");
        await expect(report).toContainText("모의 투자");
        await expect(report.locator(".summary-card strong")).toHaveText(["$5,740.81", "+665.44%", "+36.47%", "−21.19%"]);
        await expect(report.locator(".backtest-bar")).toHaveCount(8);
        await expect(report).not.toContainText(/전략 1\.4|678\.30%|5,837\.25/);
        await expect(report.locator(".backtest-table").first()).toContainText("TQQQ 장기 보유");
        await expect(report.locator(".backtest-table").first()).toContainText("−81.37%");
        await expect(report).toContainText("−9.09%");
        await expect(report).toContainText("익절 16회");
        await expect(report).toContainText("43개 구간");
        await expect(report).toContainText("미래 수익을 보장하지 않습니다");
        await report.locator("summary").click();
        await expect(report.getByText("$68,951.42", { exact: true })).toBeVisible();
        for (const table of await report.locator(".table-scroll").all()) {
          expect(await table.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
        }
        await page.emulateMedia({ colorScheme: "light" });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: `test-results/backtest-${width}-light.png` });
        await page.emulateMedia({ colorScheme: "dark" });
        await report.locator(".panel").nth(1).screenshot({ path: `test-results/backtest-annual-${width}-dark.png` });
      }
    }
    expect(errors).toEqual([]);
  });
}

test("mobile navigation, summary and chart shortcuts work without engine data", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/");
  // macOS WebKit includes links in keyboard navigation with Option+Tab.
  await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
  await expect(page.getByRole("link", { name: "본문 바로가기" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
  await expect(page.locator(".summary-card").last()).toBeInViewport();
  await expect(page.locator(".summary-grid")).not.toContainText("0 USD");
  await page.goto("/trades");
  await expect(page.locator(".empty-state")).toContainText("엔진 미연결");
  await page.goto("/trades/missing");
  await expect(page.locator(".empty-state")).toContainText("엔진 미연결");
  await page.goto("/market");
  await page.getByRole("link", { name: "SGOV", exact: true }).click();
  await expect(page.locator("#chart-SGOV")).toBeInViewport();
  await page.goto("/strategy");
  await page.getByRole("link", { name: "전략 상태 보기" }).click();
  await expect(page.locator("#strategy-state-title")).toBeInViewport();
});

test("a delayed chart shows loading, times out and recovers on retry", async ({ page }) => {
  const start = Date.now();
  await page.clock.install({ time: start - 60000 });
  await page.clock.pauseAt(start);
  await page.route(widgetScript, route => route.fulfill({ contentType: "application/javascript", body: "" }), { times: 1 });
  await page.goto("/");
  const chart = page.locator(".chart-stack > section");
  // Loading markup is server-rendered. The client starts the timeout just before inserting the script.
  await expect(chart.locator(`script[src="${widgetScript}"]`)).toHaveCount(1);
  await expect(chart.getByRole("status")).toContainText("불러오고 있습니다");
  await expect(chart.locator(".tradingview-host")).toHaveAttribute("aria-busy", "true");
  await page.clock.fastForward(14999);
  await expect(chart.getByRole("status")).toContainText("불러오고 있습니다");
  await expect(chart.getByRole("button", { name: "다시 불러오기" })).toHaveCount(0);
  await page.clock.fastForward(1);
  await expect(chart.getByRole("status")).toContainText("불러오지 못했습니다");
  await expect(chart.locator(".tradingview-host")).toHaveAttribute("aria-busy", "false");
  await page.clock.resume();
  await chart.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(chart.getByTitle("QQQ 시세 — TradingView 공식 위젯")).toBeVisible();
  await expect(chart.locator(".tradingview-host")).toHaveAttribute("aria-busy", "false");
  await expect(chart.getByRole("status")).toHaveCount(0);
});
