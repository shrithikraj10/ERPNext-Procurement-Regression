import assert from "node:assert/strict";
import type { Locator, Page, Response} from "playwright";
import type { SubmittedMaterialRequest } from "../support/material-request.fixture";
import type fixture from "../test-data/purchase-order.json"

type ExpectedOrder = typeof fixture.expected;
type OrderItem = ExpectedOrder["items"][number] & {
    material_request?: string;
    material_request_item?: string;
}
type OrderForm = {doctype: string; items: OrderItem[]; total: number; grand_total: number};
type SavedOrder = { doctype: string; name: string; docstatus: number};
declare const cur_frm: { doc?: OrderForm } | undefined;

export class PurchaseOrderPage {
    static readonly listPath = "/desk/purchase-order";
    private readonly locators;

    constructor(private readonly page: Page) {
        // Locators and variables defined 
        const button = (name: string) => page.getByRole("button", {name, exact: true});
        const dialog = page.locator(".modal:visible");

        this.locators = {
            newOrderButton: button("Add Purchase Order"),
            getItemsFromButton: button("Get Items From"),
            materialRequestMenuItem: page.getByRole("menuitem", { name: "Material Request", exact: true}),
            requestDialogHeading: dialog.getByRole("heading", {name: "Select Material Request", exact: true}),
            requestSearchInput: dialog.locator('[data-fieldname="search_term"] input'),
            requestCheckbox: (id: string) => dialog.locator(`input.list-row-check[data-item-name = "${id}"]`),
            getItemsButton: dialog.getByRole("button", {name: "Get Items", exact: true}),
            firstSourcedItem: page.locator('[data-fieldname="items"] .grid-row[data-name] [data-fieldname="item_code"] a').first(),
            supplierInput: page.locator('input[data-doctype="Purchase Order"][data-fieldname="supplier"]:visible'),
            suppplierSuggestion: (supplier: string)=> {
                const name = supplier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                return page.getByRole("option", {name: new RegExp(`^${name}\\b`)});
            },
            saveButton: button("Save"),
            submitButton: button("Submit"),
            confirmSubmitButton: dialog.getByRole("button", {name: "Yes", exact: true})
        };
    }

    async openNew() {
        //Method to open a new purchase order creation workflow
        const origin = new URL(this.page.url()).origin;
        const currentPath = new URL(this.page.url()).pathname.replace(/\/$/, "");
        if (currentPath !== PurchaseOrderPage.listPath) {
            await this.page.goto(new URL(PurchaseOrderPage.listPath, origin).href);
        }
        await this.locators.newOrderButton.click();
        await this.page.waitForURL(url => url.origin === origin &&
            /\/purchase-order\/new-purchase-order-[^/]+\/?$/.test(url.pathname), {timeout: 15_000});
        await this.locators.supplierInput.waitFor();
    }

    async sourceItemsFromMaterialRequest(id: string) {
        //Method to select the source items from material request workflow
        await this.locators.getItemsFromButton.click();
        await this.locators.materialRequestMenuItem.isVisible();
        await this.locators.materialRequestMenuItem.click();
        await this.locators.requestDialogHeading.waitFor();
        await this.locators.requestSearchInput.fill(id);
        await this.locators.requestCheckbox(id).check();
        await this.locators.getItemsButton.click();
        await this.locators.firstSourcedItem.waitFor();
    }

    async updateItemQuantity(quantity: number) {
        assert.ok(Number.isFinite(quantity) && quantity > 0, "Quantity must be positive");
        // Do not reopen the editor when ERPNext has already sourced the requested quantity.
        // The following feature assertion still checks all financial values.
        const current = await this.readForm();
        if (Number(current.items[0]?.qty) === quantity) return;
        const row = this.page.locator('[data-fieldname="items"] .grid-row[data-name]').first();
        await row.waitFor({ state: "visible" });
        await row.scrollIntoViewIfNeeded();
        const input = row.locator('.form-in-grid input[data-fieldname="qty"]:visible');
        if (!(await input.isVisible())) {
            await row.locator(".btn-open-row").click({ timeout: 15_000 });
        }
        await input.waitFor({ state: "visible", timeout: 15_000 });
        await input.fill(String(quantity));
        await input.press("Tab");
        await this.page.waitForFunction(expected => {
            if (typeof cur_frm === "undefined" || cur_frm.doc?.doctype !== "Purchase Order") return false;
            const item = cur_frm.doc.items?.[0];
            return !!item && Number(item.qty) === expected &&
                Math.abs(Number(item.amount) - expected * Number(item.rate)) < 0.01;
        }, quantity, { timeout: 15_000 });
        const editor = row.locator(".form-in-grid");
        if (await editor.isVisible()) {
            await editor.locator(".grid-collapse-row").click({ timeout: 10_000 });
            await editor.waitFor({ state: "hidden", timeout: 10_000 });
        }
        const { items } = await this.readForm();
        assert.equal(Number(items[0].qty), quantity, "Purchase Order quantity was not updated");
    }

    async verifyRequestUnavailable(id: string) {
        await this.locators.getItemsFromButton.click();
        await this.locators.materialRequestMenuItem.click();
        await this.locators.requestDialogHeading.waitFor();
        // Require a successful search for this exact ID, rather than passing on a missing element.
        const [response] = await Promise.all([
            this.page.waitForResponse(res => {
                const url = new URL(res.url());
                if (!url.pathname.endsWith("/frappe.desk.search.search_widget")) return false;
                const request = res.request();
                let txt = url.searchParams.get("txt");
                let doctype = url.searchParams.get("doctype");
                if (request.method() === "POST") {
                    try {
                        const body = request.postDataJSON() as { txt?: string; doctype?: string } | null;
                        txt = body?.txt ?? txt;
                        doctype = body?.doctype ?? doctype;
                    } catch {
                        const body = new URLSearchParams(request.postData() ?? "");
                        txt = body.get("txt") ?? txt;
                        doctype = body.get("doctype") ?? doctype;
                    }
                }
                return txt === id && doctype === "Material Request";
            }, { timeout: 15_000 }),
            this.locators.requestSearchInput.fill(id)
        ]);
        assert.ok(response.ok(), `Material Request search returned HTTP ${response.status()}`);
        const result = await response.json() as { message?: unknown; exc?: unknown };
        assert.ok(!result.exc, "Material Request search returned a server exception");
        assert.ok(Array.isArray(result.message), "Expected an array of Material Request search results");
        const names = result.message.map((row: unknown) => {
            if (Array.isArray(row)) {
                assert.equal(typeof row[0], "string", "Unexpected search row");
                return row[0] as string;
            }
            assert.ok(row && typeof row === "object", "Unexpected search row");
            const record = row as { name?: string; value?: string };
            const name = record.name ?? record.value;
            assert.equal(typeof name, "string", "Search row has no document identifier");
            return name;
        });
        assert.ok(!names.includes(id), `Fully ordered Material Request ${id} is still available for sourcing`);
        await this.locators.requestCheckbox(id).waitFor({ state: "hidden", timeout: 10_000 });
    }

    async selectSupplier(supplier: string) {
        //Method to select a supplier from list of suppliers by searching using character
        const input = this.locators.supplierInput;
        await input.click();
        await input.press("ControlOrMeta+A");
        await input.press("Backspace");
        await input.pressSequentially(supplier.charAt(0).toLowerCase());
        await this.locators.suppplierSuggestion(supplier).click();
        assert.equal(await input.inputValue(), supplier, "The order should retain the selected supplier");
    }

    async verifySourceDetails(expected: ExpectedOrder) {
        // Wait for supplier-dependent price and total calculations to settle.
        try {
            await this.page.waitForFunction(target => {
                if (typeof cur_frm === "undefined" || cur_frm.doc?.doctype !== "Purchase Order") return false;
                const { items, total, grand_total } = cur_frm.doc;
                return Array.isArray(items) && items.length === target.items.length &&
                    items.every((item, index) =>
                        Number(item.qty) === target.items[index].qty &&
                        Number(item.rate) === target.items[index].rate &&
                        Number(item.amount) === target.items[index].amount
                    ) &&
                    Number(total) === target.total &&
                    Number(grand_total) === target.grand_total;
            }, expected, { timeout: 10_000 });
        } catch (error) {
            // Preserve the actual-versus-expected assertion diagnostics on timeout.
            if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
        }
        const {items, total, grand_total} = await this.readForm();
        const values = items.map(({ item_code, qty, uom, rate, amount}) => ({item_code, qty, uom, rate, amount}))
        assert.deepEqual(values, expected.items, "The order total should match");
        assert.equal(total, expected.total, "The order total should match");
        assert.equal(grand_total, expected.grand_total, "The grand total should match");

        for (const { item_code, qty, rate, amount} of items) {
            assert.ok(Math.abs(amount - qty * rate) < 0.01, `${item_code}: amount should equal quantity X rate`)
        }
    }

    async verifyMaterialRequestTraceability(request: SubmittedMaterialRequest) {
    // this method evaluates the material request traceability
        const {items} = await this.readForm();
        assert.deepEqual(
            items.map(item => item.material_request),
            request.itemIds.map(() => request.id),
            "Every item should point to this run's Material Request"
        );
        assert.deepEqual(
            items.map(item => item.material_request_item),
            request.itemIds,
            "Every item should point to its original Material Request row"
        );
    }

    private async readForm() {
    // Private method to return the form read elements
        const order = await this.page.evaluate(() => {
            if (typeof cur_frm === "undefined" || !cur_frm.doc) return null;
            const { doctype, items, total, grand_total} = cur_frm.doc;
            return {doctype, items, total, grand_total};
        });
        assert.ok(order?.doctype === "Purchase Order" && Array.isArray(order.items), "expected an active Purchase Order");
        return order;
    }

    private async documentAction(action: "Save" | "Submit", button: Locator): Promise<Response> {
    // Method is used/helps document the actions on the page
        const [response] = await Promise.all([
            this.page.waitForResponse(res => {
                const req = res.request();
                return req.method() === "POST" &&
                new URL(res.url()).pathname.endsWith("/frappe.desk.form.save.savedocs") &&
                req.postDataJSON()?.action === action;
            }, {timeout: 30_000}),
            button.click()
        ]);
        if (!response.ok()) {
            const error = await response.json().catch(() => ({})) as { exc_type?: string } | null;
            assert.fail(
                `Purchase Order ${action} failed. HTTP: ${response.status()}. ` +
                `Exception: ${error?.exc_type ?? "Unknown"}. ` +
                `Document: ${new URL(this.page.url()).pathname}`
            );
        }
        assert.equal(await response.finished(), null, `Purchase Order ${action} response should finish`);
        return response;
    }

    async saveAndSubmit(): Promise<string> {
    // Method is used to save and submit on the PO page
        const saved = await this.documentAction("Save", this.locators.saveButton);
        const { docs } = await saved.json() as {docs?: SavedOrder[]};
        const draft = docs?.find(doc => doc.doctype === "Purchase Order");
        assert.ok(draft?.name, "ERPNext should return a saved Purchase Order ID");
        assert.equal(draft.docstatus, 0, `Purchase Order ${draft.name} should be a draft`);

        // Reopen the saved draft because Frappe can leave the original form unfinished - safety step
        const url = new URL(`${PurchaseOrderPage.listPath}/${encodeURIComponent(draft.name)}`, this.page.url());
        await this.page.goto(url.href);
        await this.locators.submitButton.click({ timeout: 15_000});
        await this.documentAction("Submit", this.locators.confirmSubmitButton);
        return draft.name;
    }

    async verifySubmitted(id: string) {
    // This Method is used to verify the submission of PO actually went through
        const baseUrl = process.env.BASE_URL;
        assert.ok(baseUrl, "BASE_URL must be configured");
        const url = new URL(`/api/resource/Purchase%20Order/${encodeURIComponent(id)}`, baseUrl);
        const response = await this.page.request.get(url.href, {timeout: 5_000, maxRedirects: 0});
        assert.ok(response.ok(), `Reading ${id} returned HTTP ${response.status()}`);
        const { data: order } = await response.json() as {data?: SavedOrder };
        await response.dispose();
        assert.equal(order?.name, id, "ERPNext should return the order saved by this run");
        assert.equal(order.docstatus, 1, `${id} should be submitted`);
    }

}
