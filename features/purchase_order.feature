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
