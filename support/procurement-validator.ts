import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { SubmittedMaterialRequest } from "./material-request.fixture";
import { readDocument } from "./document-reader";
import fixture from "../test-data/purchase-order.json";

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

export interface ProcurementExpectation {
    ordered: number;
    outstanding: number;
    status: string;
    orderQuantities: number[];
}

export async function reconcileProcurement(
    page: Page,
    request: SubmittedMaterialRequest,
    purchaseOrderIds: readonly string[],
    expectation: ProcurementExpectation
) {
    const { ordered: expectedOrdered, outstanding: expectedOutstanding,
        status: expectedStatus, orderQuantities: expectedQuantities } = expectation;
    assert.ok(expectedQuantities.every(qty => Number.isFinite(qty) && qty > 0), "Invalid expected order quantities");
    const mr = await readDocument<MaterialRequestState>(page, "Material Request", request.id);
    assert.equal(mr.name, request.id);
    assert.equal(mr.docstatus, 1);
    assert.equal(mr.items.length, 1, "Expected one Material Request item");
    const item = mr.items[0];
    assert.equal(item.name, request.itemIds[0], "Material Request row mismatch");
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
    assert.equal(purchaseOrderIds.length, expectedQuantities.length, "Unexpected order count");
    assert.equal(new Set(purchaseOrderIds).size, purchaseOrderIds.length, "Duplicate PO IDs");

    const actualQuantities: number[] = [];
    for (const id of purchaseOrderIds) {
        const po = await readDocument<PurchaseOrderState>(page, "Purchase Order", id);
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

    return {
        materialRequest: mr.name,
        purchaseOrders: [...purchaseOrderIds],
        individualQuantities: actualQuantities,
        requested,
        ordered,
        outstanding,
        status: mr.status,
        orderedPercentage: mr.per_ordered
    };
}
