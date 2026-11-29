import { World, setWorldConstructor } from "@cucumber/cucumber";
import type { Browser, BrowserContext, Page } from "playwright";
import type { PurchaseOrderPage } from "../pages/purchase_order.page";
import type { SubmittedMaterialRequest } from "./material-request.fixture";

export class CustomWorld extends World {
    browser?: Browser;
    context?: BrowserContext;
    page!: Page;
    purchaseOrder!: PurchaseOrderPage;
    materialRequest!: SubmittedMaterialRequest;
    purchaseOrderId!: string;
    purchaseOrderIds: string[] = [];
}

setWorldConstructor(CustomWorld);
