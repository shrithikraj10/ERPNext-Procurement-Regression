import assert from "node:assert/strict";
import type { Page } from "playwright";
import type testData from "../test-data/purchase-order.json";

export interface SubmittedMaterialRequest {
    id: string;
    itemIds: string[];
}

interface MaterialRequestRecord {
    name: string;
    docstatus: number;
    items: { name: string }[];
}

export async function createSubmittedMaterialRequest(
    page: Page,
    fixture: typeof testData
): Promise<SubmittedMaterialRequest> {
    const csrfToken = await page.evaluate(() => {
        const desk = window as Window & { frappe?: { csrf_token?: string } };
        return desk.frappe?.csrf_token;
    });
    assert.ok(csrfToken, "Expected a CSRF token from the signed-in ERPNext Desk");

    const requestUrl = new URL("/api/v2/document/Material%20Request", page.url());
    const post = async (url: string, data?: object) => {
        const response = await page.request.post(url, {
            data,
            headers: { "X-Frappe-CSRF-Token": csrfToken },
            timeout: 10_000,
            maxRedirects: 0
        });
        assert.ok(response.ok(), `POST ${new URL(url).pathname} returned HTTP ${response.status()}`);
        return response.json();
    };
    const today = new Date();
    const requiredBy = new Date(today);
    requiredBy.setUTCDate(requiredBy.getUTCDate() + 30);
    const scheduleDate = requiredBy.toISOString().slice(0, 10);
    const { company, warehouse, buyingPriceList } = fixture.materialRequest;

    const { data: draft } = await post(requestUrl.href, {
        title: `QA PO automation ${today.toISOString()}`,
        material_request_type: "Purchase",
        company,
        buying_price_list: buyingPriceList,
        transaction_date: today.toISOString().slice(0, 10),
        schedule_date: scheduleDate,
        items: fixture.expected.items.map(({ item_code, qty, uom }) => ({
            item_code, qty, uom, warehouse, schedule_date: scheduleDate
        }))
    }) as { data?: MaterialRequestRecord };
    assert.ok(draft?.name, "ERPNext should return an ID for the new QA Material Request");

    const submitUrl = `${requestUrl.href}/${encodeURIComponent(draft.name)}/method/submit`;
    const { docs } = await post(submitUrl) as { docs?: MaterialRequestRecord[] };
    const submitted = docs?.find(doc => doc.name === draft.name);
    assert.equal(submitted?.docstatus, 1, `QA Material Request ${draft.name} should be submitted`);

    const itemIds = submitted.items.map(item => item.name);
    assert.equal(itemIds.length, fixture.expected.items.length, `QA Material Request ${draft.name} item count`);
    assert.ok(itemIds.every(Boolean), `QA Material Request ${draft.name} should have saved item IDs`);
    return { id: draft.name, itemIds };
}
