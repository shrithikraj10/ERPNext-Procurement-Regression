Feature: Purchase Order created from a Material Request

    As a procurement officer
    I want to create and submit a Purchase Order from a submitted Material Request
    So that purchasing demand, pricing and source-document traceability are preserved 

    @purchase-order @writes-erpnext @smoke
    Scenario: Create and submit Purchase Order from a submitted Material Request 

        Given a submitted Purchase Material Request exists for this run 

        When the procurement officer opens a new ERPNext Purchase Order

        And sources items from that Material Request

        And selects the configured active Supplier

        Then the Purchase Order contains the expected sourced procurement details

        And each sourced item retains the originating Material Request reference

        When the procurement officer saves and submits the Purchase Order

        Then the Purchase Order should be submitted successfully

    @purchase-order @writes-erpnext @regression
    Scenario: Validate partial and complete Material Request fulfilment
        Given a submitted Purchase Material Request exists for 100 units
        When the procurement officer opens a new ERPNext Purchase Order
        And sources items from that Material Request
        And selects the configured active Supplier
        Then the Purchase Order contains 100 units with correct financial values
        When the procurement officer changes the order quantity to 60
        Then the Purchase Order contains 60 units with correct financial values
        And each sourced item retains the originating Material Request reference
        When the procurement officer saves and submits the Purchase Order
        Then the Purchase Order should be submitted successfully
        And the Material Request has 60 ordered and 40 outstanding with status "Partially Ordered" and order quantities "60"
        When the procurement officer opens a new ERPNext Purchase Order
        And sources items from that Material Request
        And selects the configured active Supplier
        Then the Purchase Order contains 40 units with correct financial values
        And each sourced item retains the originating Material Request reference
        When the procurement officer saves and submits the Purchase Order
        Then the Purchase Order should be submitted successfully
        And the Material Request has 100 ordered and 0 outstanding with status "Ordered" and order quantities "60,40"
        When the procurement officer opens a new ERPNext Purchase Order
        Then the fully ordered Material Request is unavailable for further sourcing
