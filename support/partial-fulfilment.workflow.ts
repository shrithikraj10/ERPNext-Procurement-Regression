import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { LoginPage } from "../pages/login.page";
import { PurchaseOrderPage } from "../pages/purchase_order.page";
import { createSubmittedMaterialRequest } from "./material-request.fixture";
import { expectedOrder } from "./expected-order";
import { reconcileProcurement } from "./procurement-validator";
import type { CustomWorld } from "./world";
import fixture from "../test-data/purchase-order.json";

// Load optional regression data only when a configured-quantity step is executed.
// The original positive workflow does not depend on this file.
function configuredQuantity(): number {
    const path = resolve(__dirname, "../test-data/partial-fulfilment.json");
    const data: unknown = JSON.parse(readFileSync(path, "utf8"));
    assert.ok(data && typeof data === "object" && "secondOrderQuantity" in data,
        "partial-fulfilment.json must define secondOrderQuantity");
    const quantity = data.secondOrderQuantity;
    assert.ok(typeof quantity === "number" && Number.isFinite(quantity) && quantity > 0,
        "secondOrderQuantity must be a positive finite number");
    return quantity;
}

export async function createRequest(this: CustomWorld, quantity: number) {
    await new LoginPage(this.page).signIn(PurchaseOrderPage.listPath);
    this.materialRequest = await createSubmittedMaterialRequest(this.page, {
        ...fixture, expected: expectedOrder(quantity)
    });
    this.log(`Submitted Material Request ${this.materialRequest.id}; requested quantity ${quantity}`);
}

export async function changeQuantity(this: CustomWorld, quantity: number) {
    await this.purchaseOrder.updateItemQuantity(quantity);
}

export async function validateOrder(this: CustomWorld, quantity: number) {
    await this.purchaseOrder.verifySourceDetails(expectedOrder(quantity));
    this.log(`Verified order quantity ${quantity} and financial values`);
}

export async function reconcileOrders(this: CustomWorld, ordered: number, outstanding: number, status: string, orderQuantities: string) {
    const result = await reconcileProcurement(this.page, this.materialRequest, this.purchaseOrderIds, {
        ordered, outstanding, status,
        orderQuantities: orderQuantities.split(",").map(value => Number(value.trim()))
    });
    this.log(JSON.stringify(result, null, 2));
}

export async function validateEligibility(this: CustomWorld) {
    await this.purchaseOrder.verifyRequestUnavailable(this.materialRequest.id);
    this.log(`Fully ordered Material Request ${this.materialRequest.id} is unavailable in the sourcing picker`);
}

export async function applyConfiguredQuantity(this: CustomWorld) {
    const quantity = configuredQuantity();
    this.log(`Attempting second Purchase Order quantity: ${quantity}; Material Request: ${this.materialRequest.id}`);
    await changeQuantity.call(this, quantity);
}

export async function validateConfiguredQuantity(this: CustomWorld) {
    const quantity = configuredQuantity();
    await validateOrder.call(this, quantity);
    this.log(`Verified configured second order quantity ${quantity} and financial values before submission`);
}
