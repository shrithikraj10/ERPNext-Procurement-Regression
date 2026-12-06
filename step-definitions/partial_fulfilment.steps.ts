import { Given, Then, When } from "@cucumber/cucumber";
import { LoginPage } from "../pages/login.page";
import { PurchaseOrderPage } from "../pages/purchase_order.page";
import { createSubmittedMaterialRequest } from "../support/material-request.fixture";
import { expectedOrder } from "../support/expected-order";
import { reconcileProcurement } from "../support/procurement-validator";
import type { CustomWorld } from "../support/world";
import fixture from "../test-data/purchase-order.json";
import testData from "../test-data/partial-fulfilment.json";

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

Then("the Material Request has {int} ordered and {int} outstanding with status {string} and order quantities {string}",
    async function (this: CustomWorld, ordered: number, outstanding: number, status: string, orderQuantities: string) {
        const result = await reconcileProcurement(this.page, this.materialRequest, this.purchaseOrderIds, {
            ordered, outstanding, status,
            orderQuantities: orderQuantities.split(",").map(value => Number(value.trim()))
        });
        this.log(JSON.stringify(result, null, 2));
    });

Then("the fully ordered Material Request is unavailable for further sourcing", async function (this: CustomWorld) {
    await this.purchaseOrder.verifyRequestUnavailable(this.materialRequest.id);
    this.log(`Fully ordered Material Request ${this.materialRequest.id} is unavailable in the sourcing picker`);
});

When("the procurement officer applies the configured second order quantity",
    async function (this: CustomWorld) {
        this.log(`Attempting second Purchase Order quantity: ${testData.secondOrderQuantity}; Material Request: ${this.materialRequest.id}`);
        await this.purchaseOrder.updateItemQuantity(testData.secondOrderQuantity);
    });

Then("the Purchase Order contains the configured second order quantity with correct financial values",
    async function (this: CustomWorld) {
        await this.purchaseOrder.verifySourceDetails(expectedOrder(testData.secondOrderQuantity));
        this.log(`Verified configured second order quantity ${testData.secondOrderQuantity} and financial values before submission`);
    });
