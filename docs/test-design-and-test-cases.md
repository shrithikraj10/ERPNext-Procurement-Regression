# ERPNext Buying Test Design and Test Cases

## Test case description

This assessment covers the ERPNext Buying workflow from a Purchase Material Request through a submitted Purchase Order. The workflow includes source eligibility, item and quantity transfer, supplier selection, pricing and totals, source-row traceability, and submission permissions. A downstream case checks the handoff to receiving and invoicing. The assessment uses a private ERPNext trial with QA master data.

A failure in this flow can order the wrong goods or quantities, apply an incorrect buying price, lose the link to the approved demand, or let a user submit an order outside their permissions. Each case below addresses one or more of those risks.

## Test strategy

- Use a fresh request for each run of PO-001. The setup creates and submits it through the authenticated Frappe API and records the generated request and item row IDs.
- Drive the Purchase Order through Chromium with Playwright. Use the browser to source the request, select the supplier, save the draft, reopen that same draft by ID, and submit it.
- Compare the active form to the fixture and check the line calculation separately. Compare the order's references with the IDs returned by setup. After submission, read the saved order by ID and assert `docstatus = 1`. [Frappe document states](https://docs.frappe.io/framework/doctypes/docstatus)
- Use the Cucumber HTML report to capture the run result and both generated IDs. The failure hook attaches a screenshot. Each scenario uses a new browser context.
- Implement and record PO-001. The other cases below are planned follow-up coverage and have individual setup, actions, and expected outcomes.

## Rationale and priorities

PO-001 is P1 and the case selected for the video. One run verifies the core purchasing path from existing demand to a committed order. It also checks that the values and source links survive the transition between two documents.

Playwright provides scoped UI locators and lets the test synchronize with ERPNext's Save and Submit responses. TypeScript makes the fixture and document fields explicit. Cucumber keeps the business steps visible and lets the evaluator trace each one to its implementation. API setup avoids repeated preparation through the UI. Each run uses ERPNext's own generated IDs, so the evaluator can repeat the same command with the same fixture.

P1 follow-ups cover conditions that can block purchasing, cause a duplicate commitment, allow a wrong price to pass, or permit an unauthorized submission. P2 follow-ups cover additional valid data combinations and the handoff after submission.

## Common test data

PO-001 uses company **Test**, warehouse **Stores - T**, supplier **QA Test Supplier**, and **QA-PO-ITEM** on the **Standard Buying** price list. The item unit is **Nos** and the buying rate is **USD 100.00**. The request quantity is **2** and the expected line amount, total, and grand total are **USD 200.00**, with no taxes or discounts in this fixture. The date is calculated at runtime and the required-by date is 30 days later.

Use the same baseline master data for the follow-ups unless their setup specifies a variation. Create separate QA transactions for each case so eligibility and quantities can be attributed to that case.

## PO-001 Create and submit a Purchase Order from a submitted Material Request

**Priority and execution** — P1, positive, automated and selected for the recording.

**Preconditions** — The common master data exists on the private trial. The configured test user can create, read, and submit Material Requests and Purchase Orders. Enable `ALLOW_PO_SUBMISSION=true`. The Given step creates the source request for the run.

| Step | Gherkin step | Action and expected result |
| --- | --- | --- |
| 1 | Given a submitted Purchase Material Request exists for this run | Sign in to the trial. Create and submit a Purchase Material Request through the API using the fixture. ERPNext returns a new request ID, `docstatus = 1`, and the saved source item row ID. |
| 2 | When the procurement officer opens a new ERPNext Purchase Order | Click **Add Purchase Order**. The new-order route opens and the Supplier input is visible. |
| 3 | And sources items from that Material Request | Open **Get Items From → Material Request**. Search for the ID created in step 1, select it, and click **Get Items**. A populated item link appears in the grid. |
| 4 | And selects the configured active Supplier | Choose **QA Test Supplier** from autocomplete. The Supplier input retains that exact value. |
| 5 | Then the Purchase Order contains the expected sourced procurement details | The active form has one **QA-PO-ITEM** row for **2 Nos** at **USD 100.00**. Its amount, the order total, and grand total are each **USD 200.00**. The line amount equals quantity multiplied by rate. |
| 6 | And each sourced item retains the originating Material Request reference | The Purchase Order line has the exact Material Request ID and the corresponding source item row ID from step 1. |
| 7 | When the procurement officer saves and submits the Purchase Order | Click **Save**. The Save response returns the Purchase Order ID and draft status `0`. Reopen that draft, click **Submit**, confirm **Yes**, and wait for the successful Submit response. |
| 8 | Then the Purchase Order should be submitted successfully | Read the persisted Purchase Order using the ID from step 7. ERPNext returns that exact ID with `docstatus = 1`. |

**Evidence** — Show the headed scenario result and the HTML report with the Material Request and Purchase Order IDs. Open the matching record in ERPNext to show the visible quantity, total, and submitted order status.

## Planned follow-up test cases

### PO-002 Missing supplier

**Priority and execution** — P1, negative, manual. **Setup** — Create a submitted QA request with the common data. Open a new Purchase Order and source the request.

1. Leave **Supplier** empty and select **Save**. ERPNext identifies Supplier as a required field.
2. Confirm the form remains unsaved and no assigned Purchase Order ID appears for this attempt. [ERPNext Purchase Order setup](https://docs.frappe.io/erpnext/purchase-order)

### PO-003 Draft request eligibility

**Priority and execution** — P1, negative, manual. **Setup** — Save a Purchase Material Request as a draft with the common data. Use the same company on the Purchase Order.

1. Open the Material Request picker from a new Purchase Order and search for the draft request ID. The draft is unavailable for selection.
2. Submit that request and reopen the picker. The same ID is now selectable. This confirms the test account and company can see the request once it is eligible. [ERPNext sourcing filters](https://github.com/frappe/erpnext/blob/version-16/erpnext/buying/doctype/purchase_order/purchase_order.js#L484)

### PO-004 Fully ordered request

**Priority and execution** — P1, boundary, manual. **Setup** — Submit a request for two units. Source and submit an order for both units.

1. Open the source request. Its status shows **Ordered**.
2. Open a new Purchase Order and search the Material Request picker for that exact source ID. The fully ordered request is unavailable. [ERPNext Material Request status](https://docs.frappe.io/erpnext/material-request) · [ERPNext sourcing filters](https://github.com/frappe/erpnext/blob/version-16/erpnext/buying/doctype/purchase_order/purchase_order.js#L484)

### PO-005 Price mismatch detection

**Priority and execution** — P1, negative, controlled check of the automation. **Setup** — Use a separate copy of the fixture and change only the expected rate to USD 101.00. The trial price stays at USD 100.00.

1. Run PO-001 using the altered fixture. The value assertion fails after sourcing the actual USD 100.00 rate and the report identifies the mismatch.
2. Confirm the Purchase Order save-and-submit step is skipped. The Given still creates the dedicated QA Material Request.

### PO-006 Multiple source rows

**Priority and execution** — P2, positive, manual. **Setup** — Add a second QA item with unit Nos and a USD 25.00 buying price. Create and submit one request for two units of **QA-PO-ITEM** and three units of the second item. Use a fixture with zero taxes and discounts.

1. Source the request and choose **QA Test Supplier**. Two distinct order rows appear with their respective item codes, units, and quantities.
2. Check the amounts and grand total. The rows show USD 200.00 and USD 75.00, with a grand total of USD 275.00.
3. Compare each line's source reference with its request row. Both lines point to the same request and each points to its own original row. [ERPNext source-row mapping](https://github.com/frappe/erpnext/blob/version-16/erpnext/stock/doctype/material_request/material_request.py#L752)

### PO-007 Partial ordering and remaining quantity

**Priority and execution** — P1, boundary, manual. **Setup** — Submit a request for two units. Source it into a first Purchase Order, change the order quantity to one unit, and submit that order.

1. Open the request. Its status is **Partially Ordered** and one unit remains.
2. Source that same request from a new Purchase Order. The new order imports one unit and retains the same source item row ID.
3. Select the configured supplier. The line amount and total are USD 100.00 under the common data. [ERPNext Material Request status](https://docs.frappe.io/erpnext/material-request) · [ERPNext source quantity logic](https://github.com/frappe/erpnext/blob/version-16/erpnext/stock/doctype/material_request/material_request.py#L652)

### PO-008 User cannot submit

**Priority and execution** — P1, negative, manual. **Setup** — Use a QA account permitted to read, create, and save a Purchase Order but without Submit permission. Use the common fixture and a submitted request.

1. Create and save a valid Purchase Order as the restricted user. ERPNext assigns an ID and retains the draft.
2. Reopen that order as the same user. The Submit action is unavailable and the persisted document remains in draft state. [Frappe roles and permissions](https://docs.frappe.io/framework/user/en/basics/users-and-permissions)

### PO-009 Receiving and invoice handoff

**Priority and execution** — P2, downstream integration, manual. **Setup** — Use a submitted two-unit Purchase Order for the stock item from the common data. Use a QA account authorized for receiving and invoicing.

1. From the submitted Purchase Order, create a Purchase Receipt. The draft receipt shows the ordered item, quantity, and source Purchase Order.
2. Submit the QA receipt and create a Purchase Invoice through the receiving flow. The draft invoice carries the supplier, item, quantity, and source references for the received goods. [ERPNext purchase cycle](https://docs.frappe.io/erpnext/purchase-order)

## Live coding and submission

Start the video by showing PO-001 and explaining its business risk, strategy, and expected outcomes. Briefly show the prepared runner and fixture, then implement the feature, Page Object, and step definitions. Run PO-001 headed and match the result and generated IDs to the case above. A second run can demonstrate independent test data if recording time allows.

Submit an accessible video link and a public GitHub repository link. Include the automation sources used in the recording and this written test design in the repository. Include the README, lockfile, and example environment configuration so an evaluator can set up the project.

## Regression extension

The development framework now includes a single additional scenario, `features/partial_fulfilment.feature`, combining the partial-order and fully-ordered picker coverage from PO-007 and PO-004. It uses a fresh 100-unit Material Request and two submitted Purchase Orders (60 and 40 units), checking persisted quantities, statuses and exact source-row references. It retains PO-001 as a separate smoke scenario. The extended workflow is implemented but requires live verification; picker exclusion is not proof of server-side over-order rejection.
