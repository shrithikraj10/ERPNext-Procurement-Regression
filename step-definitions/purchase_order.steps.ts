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
