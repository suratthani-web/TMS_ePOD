-- ─────────────────────────────────────────────────────────────────
-- Master_Drivers & Master_Subcontractors: second LINE user id so
-- drivers and subcontractors can link BOTH Official Accounts (dual-bot).
--   Line_User_ID   = userId under bot 1
--   Line_User_ID_2 = userId under bot 2
--
-- Run manually in Supabase SQL editor (project: uotofvfmlimkdmkcfsbr).
-- ─────────────────────────────────────────────────────────────────

alter table "Master_Drivers" add column if not exists "Line_User_ID_2" text;
alter table "Master_Subcontractors" add column if not exists "Line_User_ID_2" text;
