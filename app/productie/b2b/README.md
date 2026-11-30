# B2B-productie per afdeling

`/bakkerij/productie/feestdagen/onderdelen` splits approved, undelivered B2B rows into operational components. Filters use delivery windows; readiness defaults to one calendar day before the earliest delivery date. No customer emails are sent.

- Confirmed standard package variants have explicit compositions; unknown/custom or dietary variants remain review points.
- Shared standards and order overrides live in private `app_settings.b2b_production_components_v1`, updated with revision comparison. Standards carry forward across years; fixed dates are order-only.
- Filled speculaas portions/bites share a gram-based demand. Cutting/portions stay per order; almond/dietary variants are kept distinct. Recipes/items can be selected when planning.
- Letters, chocolate staffs and wreaths point to existing letter planning and are not independently planned here.
- Planning allocates only unplanned quantities, creates normal production stages and records `Task.b2bDemand` only on the final stage. Completed output is converted back to demand units. Existing unrelated manual work is never silently credited.
- Planner/recipe document revisions are checked atomically. Operation IDs prevent duplicate submissions. Changed order signatures produce review warnings; extra quantities remain open. Generic edits cannot forge/change allocations.
- Whole-order made/packed flags count as complete. Delivered/cancelled orders leave demand, but existing production tasks are retained for audit. A cancelled order's allocation never credits another customer.

Verification: `node --test tests/b2b-components.test.cjs tests/production-recipe-planning.test.cjs tests/holiday-b2b-access.test.cjs`.
