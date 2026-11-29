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

    this.browser = await chromium.launch({ headless: process.env.HEADLESS !== "false" });
    this.context = await this.browser.newContext();
    this.page = await this.context.newPage();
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
