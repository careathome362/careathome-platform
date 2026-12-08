-- SRS v1.1 section 2.3 (optional user classes): a doctor / reviewer who reads only the care reports a patient
-- has chosen to share with them (UC-09), and a platform owner who sees aggregate business figures only
-- (UC-17, FR-080). New enum values must be committed before use, so the rules are in migration 039.
alter type public.account_role add value if not exists 'doctor';
alter type public.account_role add value if not exists 'owner';
