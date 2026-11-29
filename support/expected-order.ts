import assert from "node:assert/strict";
import fixture from "../test-data/purchase-order.json";

// Derive order expectations without modifying the original smoke fixture.
export function expectedOrder(quantity: number): typeof fixture.expected {
    assert.ok(Number.isFinite(quantity) && quantity > 0, "Quantity must be positive");
    assert.equal(fixture.expected.items.length, 1, "Regression expects a single item");
    const item = fixture.expected.items[0];
    const amount = quantity * item.rate;
    return { items: [{ ...item, qty: quantity, amount }], total: amount, grand_total: amount };
}
