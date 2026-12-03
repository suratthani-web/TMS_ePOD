-- ─────────────────────────────────────────────────────────────────
-- Master_Customers: per-customer Excel invoice template selection.
-- Values: 'auto' (default), 'lump_sum', 'per_unit', 'food_innova', 'kccp'
--
-- Run manually in Supabase SQL editor (project: uotofvfmlimkdmkcfsbr).
-- ─────────────────────────────────────────────────────────────────

alter table "Master_Customers" add column if not exists "Invoice_Template" text default 'auto';

update "Master_Customers"
set "Invoice_Template" = 'food_innova'
where "Customer_ID" = 'CUST-2611-9173-I3Z';

update "Master_Customers"
set "Invoice_Template" = 'kccp'
where "Customer_ID" in ('62', 'CUST-2611-3908');
