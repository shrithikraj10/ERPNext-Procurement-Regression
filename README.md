# ERPNext Purchase Order Automation

A Playwright, TypeScript and Cucumber development repository that verifies Purchase Orders sourced from Material Requests. The original smoke scenario is retained; one additional regression scenario covers partial and complete fulfilment.

## Why this scenario

Creating a Purchase Order from a Material Request is a high-value procurement flow. A failure can cause incorrect supplier commitments, incorrect purchasing values, or loss of source-document traceability. The original smoke scenario verifies the critical positive path end to end while [the test-design document](docs/test-design-and-test-cases.md) records wider risk coverage.

## Design choices

- Two feature files with one scenario each, with separate Page Objects for sign-in and the Purchase Order workflow.
- Gherkin describes the procurement outcome; Playwright implementation details stay in the page object.
- Test data is externalised in [test-data/purchase-order.json](test-data/purchase-order.json), not embedded in steps or page methods.
- The Given step creates and submits a new Purchase Material Request through the authenticated Frappe API. It passes the generated ID into the browser flow.
- The browser saves and submits the Purchase Order. The final assertion reads its persisted submission status from ERPNext.
- Creating and submitting both test transactions requires explicit opt-in.

## Evaluator setup

The assessment trial already has the reusable company, warehouse, supplier, item and buying price in [purchase-order.json](test-data/purchase-order.json). The fixture expects two units at 100 each with no taxes or discounts. For another ERPNext v15+ test site, configure equivalent master data once and update the JSON to match.

```bash
npm ci
npx playwright install chromium
cp .env.example .env
```

In `.env`, set `BASE_URL` to the ERPNext test site and set `ERP_TRIAL_EMAIL` and `ERP_TRIAL_PASSWORD` for a test user who can create, read and submit Material Requests and Purchase Orders. The sign-in step uses the site's Email and Password form. Keep `.env` local.

## Commands

```bash
npm run typecheck
npm run test:dry-run
ALLOW_PO_SUBMISSION=true npm run test:headed
```

Run the same headed command again to repeat the whole workflow. Each run creates a dated QA Material Request and uses the ID ERPNext assigns. Evaluators only configure trial access once.

The headed command retains the QA transactions on the trial for inspection. It writes the latest scenario report to `reports/purchase-order.html` with the generated IDs and a screenshot on failure.

## Automated checks

- the Material Request created for the run is sourced;
- configured supplier is selected;
- item code, quantity, unit of measure, rate and amount stored in the active browser form match the fixture;
- each item amount equals quantity × rate;
- total and grand total match the fixture;
- every sourced item retains its exact Material Request and source item IDs; and
- the saved Purchase Order has `docstatus = 1` in ERPNext after submission through the UI.

## Repository structure

```text
features/                 Business-readable Gherkin
step-definitions/         Shared purchase order steps and regression-specific glue
pages/                    Login and Purchase Order Page Objects
support/                  Browser lifecycle, scenario state, fixture and validation utilities
test-data/                Editable test fixture
docs/                     Test strategy, test cases and coverage
```


## Development extension: partial and complete fulfilment

This AI-assisted development copy adds exactly one regression scenario to the original repository. It is for local testing and review; it is not evidence of an independently performed recording. Preserve the original input and disclose prepared changes as required by the applicable project rules.

The additional scenario creates a fresh Material Request for 100 units, submits a 60-unit order and then a 40-unit order, checks both submitted documents and their item-level source references against the persisted Material Request, and checks that the fully ordered request is excluded from the standard sourcing picker. The picker assertion is not itself a test of server-side rejection. The data-driven investigation below explicitly attempts an excessive quantity with the same workflow. Assumptions: one item, 1:1 stock UOM conversion, no taxes or discounts, English document statuses, and standard sourcing rules. Verify the applicable ordering allowance and permissions on your authorized QA site before running. Transactions are retained for inspection as in the original project; do not run against production.

### Run only the new scenario

```bash
npm run typecheck
npm run test:dry-run
ALLOW_PO_SUBMISSION=true HEADLESS=false npx cucumber-js --tags '@regression' --format html:reports/procurement-regression.html
open -a Safari reports/procurement-regression.html
```

The original `test:headed` script still runs both scenarios. To preserve repeated-run evidence, copy the generated report after each execution (it is overwritten on subsequent executions):

```bash
ALLOW_PO_SUBMISSION=true npm run test:headed
cp reports/purchase-order.html reports/run-1.html
ALLOW_PO_SUBMISSION=true npm run test:headed
cp reports/purchase-order.html reports/run-2.html
```

Separate reports are not automatically merged. Compare the logged MR and PO identifiers and reconciled quantities across runs.

### Validation status of the initial development package

- TypeScript syntax transpilation: passed for six source files using the locally available TypeScript 5.8.3 compiler.
- Static step matching: 29 feature steps across two scenarios each matched exactly one registered expression (simple static matching, not a Cucumber dry run).
- Full dependency-aware typecheck and Cucumber dry run: not executed; the locked npm dependencies could not be installed in the packaging environment.
- Live ERPNext execution: not performed. Verify the quantity grid editor, search endpoint and response shape, persisted field values, and permissions on your deployment. Fix any observed issues without weakening the business assertions.

## Regression architecture

- `features/purchase_order.feature`: original smoke scenario.
- `features/partial_fulfilment.feature`: single additional regression scenario.
- `step-definitions/purchase_order.steps.ts`: original and shared steps, including submitted PO tracking.
- `step-definitions/partial_fulfilment.steps.ts`: seven short step registrations that delegate to the workflow module.
- `support/partial-fulfilment.workflow.ts`: reusable implementations for request creation, quantity editing, financial validation, reconciliation, sourcing eligibility and JSON-driven quantity variation. The optional JSON file is read only when a configured-quantity step executes, so the positive-only workflow can run independently.
- `pages/purchase_order.page.ts`: shared UI actions, including quantity editing and request eligibility checks.
- `support/expected-order.ts`: quantity-based fixture expectations.
- `support/document-reader.ts`: authenticated persisted-document reads.
- `support/procurement-validator.ts`: reconciliation and traceability assertions.
- `support/world.ts`: scenario-scoped state, including the list of submitted order IDs.

The existing Cucumber glob patterns discover both features and both step files without configuration changes. Shared steps are registered once. This refactor separates responsibilities without changing the two business scenarios or adding dependencies. Full typechecking, Cucumber dry-run and live verification of the refactored version remain pending.

## Data-driven ordering investigation (development update)

The AI-assisted development update adds `test-data/partial-fulfilment.json`. Only `secondOrderQuantity` varies; the original demand (100), first order (60), initially sourced balance (40) and final successful reconciliation (100 ordered, 0 outstanding) remain fixed controls. Before submission, the test validates the attempted quantity and financial values. A quantity already matching the sourced value does not need to be re-entered. Failed Save/Submit responses now identify the HTTP status, exception type and current document path.

Use an authorized QA site only. Confirm the effective over-order allowance is zero and no role bypass applies before attempting 50 units. Every run creates new documents and retains them for inspection. Never interpret a locator timeout or unrelated assertion failure as an ordering restriction.

```bash
mkdir -p reports
npm run typecheck && npm run test:dry-run
# With secondOrderQuantity set to 40:
ALLOW_PO_SUBMISSION=true HEADLESS=false npm test -- --tags '@regression' --format html:reports/positive-run.html
# Edit secondOrderQuantity to 50, save, and run:
ALLOW_PO_SUBMISSION=true HEADLESS=false npm test -- --tags '@regression' --format html:reports/over-order-run.html
# Investigate the actual failed transaction and persisted documents before restoring 40.
# Set secondOrderQuantity back to 40, save, and run:
ALLOW_PO_SUBMISSION=true HEADLESS=false npm test -- --tags '@regression' --format html:reports/recovery-run.html
```

Expected: PASS / expected business-rule rejection (failed positive scenario) / PASS, subject to environment configuration. If the excessive order is accepted, inspect the persisted state and stop further transactions until understood. For the negative run, verify that the Material Request still has 60 ordered and 40 outstanding and that the attempted PO is not submitted (a draft may remain). Restoring the JSON and running again uses new documents; it does not repair the previous rejected draft. The generated reports are ignored by Git. Keep credentials and personal data out of shared artifacts.

This update has not been verified by live ERPNext execution. Preserve the authorized starting input separately and disclose AI-assisted development as required.

## macOS presentation and privacy setup

The AI-assisted development update includes visual masking of the login email input, normal-window Chromium sizing to the available macOS desktop area (using the Chrome DevTools Protocol), and a recording convenience script. These are presentation utilities, not new procurement assertions. The script hides PyCharm before launching the tests, creates the report directory, and restores PyCharm while retaining the test exit status. It requires the standard PyCharm process name and macOS Automation/Accessibility permission for System Events. Keep the Dock and menu bar auto-hide settings disabled if both must remain visible; the framework does not change system preferences. Normal-window bounds are best-effort with respect to macOS display and Dock configuration and need local verification. Email masking is visual only; inspect application pages and reports for other personal information before sharing.

```bash
# Full smoke and regression suite; default report path:
ALLOW_PO_SUBMISSION=true npm run test:recording
# Regression only, with a distinct report path:
ALLOW_PO_SUBMISSION=true TEST_TAGS='@regression' REPORT_PATH=reports/positive-run.html npm run test:recording
# Troubleshooting: restore the default Playwright viewport if needed:
ALLOW_PO_SUBMISSION=true FILL_BROWSER_WINDOW=false npm run test:recording
```

Set the quantity in test-data/partial-fulfilment.json before each run. The wrapper accepts REPORT_PATH and TEST_TAGS so evidence from separate executions can be preserved without copying or overwriting the same report. Non-macOS runs and headless runs retain the default viewport. These additions do not alter the feature specifications, fixtures or procurement assertions. macOS behaviour has not been live-tested in this development environment.

### Workflow separation update

The AI-assisted development copy now restores the reusable partial-fulfilment workflow module and the short step registrations. The existing feature expressions, business assertions, test data, browser presentation settings and report wrapper remain unchanged. This refactor was statically checked for step matching; dependency-aware typecheck and live ERPNext execution still require local verification. Preserve the authorized starting input and follow the recording project's assistance and disclosure rules.
