#!/bin/sh
# macOS presentation convenience; does not change regression assertions.
set -eu

if [ "$(uname -s)" != "Darwin" ]; then
    printf '%s\n' "test:recording requires macOS. Use npm run test:headed on other platforms." >&2
    exit 1
fi

if [ "${ALLOW_PO_SUBMISSION:-}" != "true" ]; then
    printf '%s\n' "Set ALLOW_PO_SUBMISSION=true to authorize ERPNext QA transactions." >&2
    exit 1
fi

report="${REPORT_PATH:-reports/purchase-order.html}"
mkdir -p "$(dirname "$report")"

restore_pycharm() {
    status=$?
    trap - 0
    osascript -e 'tell application "PyCharm" to activate' || true
    exit "$status"
}
trap restore_pycharm 0

osascript -e 'tell application "System Events" to set visible of process "PyCharm" to false'

HEADLESS=false npm test -- --tags "${TEST_TAGS:-@purchase-order}" --format "html:$report" "$@"
