import assert from "node:assert/strict";
import {Given, Then, When} from "@cucumber/cucumber";

import { LoginPage } from "../pages/login.page";
import { PurchaseOrderPage } from "../pages/purchase_order.page";
import { createSubmittedMaterialRequest } from "../support/material-request.fixture";
import type { CustomWorld } from "../support/world";
import fixture from "../test-data/purchase-order.json"

Given("a submitted Purchase Material Request exists for this run", async function (this: CustomWorld){
    await new LoginPage(this.page).signIn(PurchaseOrderPage.listPath);
    this.materialRequest = await createSubmittedMaterialRequest(this.page, fixture);
    this.log(`Submitted Material Request ${this.materialRequest.id}`);
});

When("the procurement officer opens a new ERPNext Purchase Order", async function (this: CustomWorld){
    await this.purchaseOrder.openNew();
});

When("sources items from that Material Request", async function (this: CustomWorld){
    await this.purchaseOrder.sourceItemsFromMaterialRequest(this.materialRequest.id);
});

When("selects the configured active Supplier", async function (this: CustomWorld){
    await this.purchaseOrder.selectSupplier(fixture.supplier);
});

Then("the Purchase Order contains the expected sourced procurement details", async function (this: CustomWorld){
    await this.purchaseOrder.verifySourceDetails(fixture.expected);
});

Then("each sourced item retains the originating Material Request reference", async function (this: CustomWorld){
    await this.purchaseOrder.verifyMaterialRequestTraceability(this.materialRequest);
});

When("the procurement officer saves and submits the Purchase Order", async function (this: CustomWorld){
    this.purchaseOrderId = await this.purchaseOrder.saveAndSubmit();
    this.purchaseOrderIds.push(this.purchaseOrderId);
    this.log(`Purchase Order ${this.purchaseOrderId}`);
});

Then("the Purchase Order should be submitted successfully", async function (this: CustomWorld){
    await this.purchaseOrder.verifySubmitted(this.purchaseOrderId);
});

// Derive order expectations without modifying the original smoke fixture.
function expectedOrder(quantity: number): typeof fixture.expected {
    assert.ok(Number.isFinite(quantity) && quantity > 0, "Quantity must be positive");
    assert.equal(fixture.expected.items.length, 1, "Regression expects a single item");
    const item = fixture.expected.items[0];
    const amount = quantity * item.rate;
    return { items: [{ ...item, qty: quantity, amount }], total: amount, grand_total: amount };
}

Given("a submitted Purchase Material Request exists for {int} units", async function (this: CustomWorld, quantity: number) {
    await new LoginPage(this.page).signIn(PurchaseOrderPage.listPath);
    this.materialRequest = await createSubmittedMaterialRequest(this.page, {
        ...fixture, expected: expectedOrder(quantity)
    });
    this.log(`Submitted Material Request ${this.materialRequest.id}; requested quantity ${quantity}`);
});

When("the procurement officer changes the order quantity to {int}", async function (this: CustomWorld, quantity: number) {
    await this.purchaseOrder.updateItemQuantity(quantity);
});

Then("the Purchase Order contains {int} units with correct financial values", async function (this: CustomWorld, quantity: number) {
    await this.purchaseOrder.verifySourceDetails(expectedOrder(quantity));
    this.log(`Verified order quantity ${quantity} and financial values`);
});

interface MaterialRequestState {
    name: string;
    docstatus: number;
    status: string;
    per_ordered: number;
    items: { name: string; item_code: string; qty: number; stock_qty: number; ordered_qty: number; conversion_factor: number }[];
}

interface PurchaseOrderState {
    name: string;
    docstatus: number;
    items: { item_code: string; qty: number; stock_qty: number; material_request: string; material_request_item: string }[];
}

async function readDocument<T>(world: CustomWorld, doctype: string, id: string): Promise<T> {
    const url = new URL(`/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(id)}`, world.page.url());
    const response = await world.page.request.get(url.href, { timeout: 10_000, maxRedirects: 0 });
    try {
        assert.ok(response.ok(), `Reading ${doctype} ${id}: HTTP ${response.status()}`);
        const { data } = await response.json() as { data?: T };
        assert.ok(data, `No persisted document returned for ${id}`);
        return data;
    } finally {
        await response.dispose();
    }
}

Then("the Material Request has {int} ordered and {int} outstanding with status {string} and order quantities {string}",
    async function (this: CustomWorld, expectedOrdered: number, expectedOutstanding: number, expectedStatus: string, orderQuantities: string) {
        const expectedQuantities = orderQuantities.split(",").map(value => Number(value.trim()));
        assert.ok(expectedQuantities.every(qty => Number.isFinite(qty) && qty > 0), "Invalid expected order quantities");
        const mr = await readDocument<MaterialRequestState>(this, "Material Request", this.materialRequest.id);
        assert.equal(mr.name, this.materialRequest.id);
        assert.equal(mr.docstatus, 1);
        assert.equal(mr.items.length, 1, "Expected one Material Request item");
        const item = mr.items[0];
        assert.equal(item.name, this.materialRequest.itemIds[0], "Material Request row mismatch");
        assert.equal(item.item_code, fixture.expected.items[0].item_code);
        assert.equal(Number(item.conversion_factor), 1, "Scenario requires a 1:1 UOM conversion");

        const requested = Number(item.qty);
        const ordered = Number(item.ordered_qty);
        const outstanding = requested - ordered;
        assert.equal(Number(item.stock_qty), requested, "Stock quantity mismatch");
        assert.equal(requested, expectedOrdered + expectedOutstanding, "Requested quantity mismatch");
        assert.equal(ordered, expectedOrdered, "Ordered quantity mismatch");
        assert.equal(outstanding, expectedOutstanding, "Outstanding quantity mismatch");
        assert.equal(mr.status, expectedStatus, "Material Request status mismatch");
        assert.ok(Math.abs(Number(mr.per_ordered) - expectedOrdered / requested * 100) < 0.01,
            "Ordered percentage mismatch");
        assert.equal(this.purchaseOrderIds.length, expectedQuantities.length, "Unexpected order count");
        assert.equal(new Set(this.purchaseOrderIds).size, this.purchaseOrderIds.length, "Duplicate PO IDs");

        const actualQuantities: number[] = [];
        for (const id of this.purchaseOrderIds) {
            const po = await readDocument<PurchaseOrderState>(this, "Purchase Order", id);
            assert.equal(po.name, id);
            assert.equal(po.docstatus, 1, `${id} must be submitted`);
            assert.equal(po.items.length, 1);
            const row = po.items[0];
            assert.equal(row.item_code, item.item_code, `${id} item mismatch`);
            assert.equal(row.material_request, mr.name, `${id} source document mismatch`);
            assert.equal(row.material_request_item, item.name, `${id} source row mismatch`);
            assert.equal(Number(row.stock_qty), Number(row.qty), `${id} stock UOM mismatch`);
            actualQuantities.push(Number(row.qty));
        }
        assert.deepEqual(actualQuantities, expectedQuantities, "Individual order quantities mismatch");
        assert.equal(actualQuantities.reduce((sum, qty) => sum + qty, 0), ordered, "Submitted quantities do not reconcile");
        this.log(JSON.stringify({ materialRequest: mr.name, purchaseOrders: this.purchaseOrderIds,
            individualQuantities: actualQuantities, requested, ordered, outstanding,
            status: mr.status, orderedPercentage: mr.per_ordered }, null, 2));
    });

Then("the fully ordered Material Request is unavailable for further sourcing", async function (this: CustomWorld) {
    await this.purchaseOrder.verifyRequestUnavailable(this.materialRequest.id);
    this.log(`Fully ordered Material Request ${this.materialRequest.id} is unavailable in the sourcing picker`);
});
