import { Given, When, Then } from "@cucumber/cucumber";
import * as workflow from "../support/partial-fulfilment.workflow";

Given("a submitted Purchase Material Request exists for {int} units", workflow.createRequest);
When("the procurement officer changes the order quantity to {int}", workflow.changeQuantity);
Then("the Purchase Order contains {int} units with correct financial values", workflow.validateOrder);
Then("the Material Request has {int} ordered and {int} outstanding with status {string} and order quantities {string}", workflow.reconcileOrders);
Then("the fully ordered Material Request is unavailable for further sourcing", workflow.validateEligibility);
When("the procurement officer applies the configured second order quantity", workflow.applyConfiguredQuantity);
Then("the Purchase Order contains the configured second order quantity with correct financial values", workflow.validateConfiguredQuantity);
