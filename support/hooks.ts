import assert from "node:assert/strict";
import { After, Before, Status, setDefaultTimeout } from "@cucumber/cucumber";
import { chromium } from "playwright";
import { PurchaseOrderPage } from "../pages/purchase_order.page";
import type { CustomWorld } from "./world";

setDefaultTimeout(60_000);

Before(async function (this: CustomWorld, { pickle }) {
    if (pickle.tags.some(tag => tag.name === "@writes-erpnext")) {
        assert.equal(process.env.ALLOW_PO_SUBMISSION, "true", "Set ALLOW_PO_SUBMISSION=true to run this scenario on the ERPNext trial");
    }

    const headless = process.env.HEADLESS !== "false";
    const fillWindow = !headless && process.platform === "darwin" &&
        process.env.FILL_BROWSER_WINDOW !== "false";

    this.browser = await chromium.launch({ headless });
    this.context = await this.browser.newContext(fillWindow ? { viewport: null } : {});
    this.page = await this.context.newPage();

    if (fillWindow) {
        // Use the desktop work area rather than entering a fullscreen Space.
        const area = await this.page.evaluate(() => {
            const display = window.screen as Screen & { availLeft?: number; availTop?: number };
            return {
                left: Math.round(display.availLeft ?? 0),
                top: Math.round(display.availTop ?? 0),
                width: Math.round(display.availWidth),
                height: Math.round(display.availHeight)
            };
        });
        const cdp = await this.context.newCDPSession(this.page);
        try {
            const { windowId } = await cdp.send("Browser.getWindowForTarget");
            await cdp.send("Browser.setWindowBounds", {
                windowId, bounds: { windowState: "normal" }
            });
            await cdp.send("Browser.setWindowBounds", {
                windowId, bounds: area
            });
        } finally {
            await cdp.detach();
        }
    }
    this.purchaseOrder = new PurchaseOrderPage(this.page);
});

After(async function (this: CustomWorld, scenario) {
    try {
        if (scenario.result?.status === Status.FAILED && this.page) {
            const screenshot = await this.page.screenshot({ timeout: 5000 });
            await this.attach(screenshot, "image/png");
        }
        await this.context?.close();
    } finally {
        await this.browser?.close();
    }
});
