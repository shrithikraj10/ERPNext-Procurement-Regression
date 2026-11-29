import assert from "node:assert/strict";
import type { Page } from "playwright";

export async function readDocument<T>(page: Page, doctype: string, id: string): Promise<T> {
    const url = new URL(`/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(id)}`, page.url());
    const response = await page.request.get(url.href, { timeout: 10_000, maxRedirects: 0 });
    try {
        assert.ok(response.ok(), `Reading ${doctype} ${id}: HTTP ${response.status()}`);
        const { data } = await response.json() as { data?: T };
        assert.ok(data, `No persisted document returned for ${id}`);
        return data;
    } finally {
        await response.dispose();
    }
}
