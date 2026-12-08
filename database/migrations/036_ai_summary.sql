-- SRS v1.1 FR-056 – FR-063, NFR-008, NFR-017: an optional AI-written summary for a care report.
-- The report and its source records are still created by create_report (migration 004) with the labelled
-- template summary. When the AI adapter is switched on, the server asks the AI service for a summary of the
-- de-identified source records and stores it here, on the creator's own report, before anyone reviews it.
-- The source records never change; if the AI call fails, the template summary stays.

alter table public.reports add column ai_generated_at timestamptz;

create function public.set_ai_summary(p_report uuid,p_summary text,p_model text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() or not (private.has_role('patient') or private.has_role('provider')) then raise exception 'Not permitted'; end if;
 if p_summary is null or length(btrim(p_summary)) not between 20 and 8000 then raise exception 'The AI summary is empty or too long'; end if;
 if p_model is null or p_model !~ '^ai:[a-z0-9.-]{3,60}$' then raise exception 'Unknown summary adapter'; end if;
 update public.reports set summary=btrim(p_summary),adapter=p_model,ai_generated_at=now()
  where id=p_report and creator=auth.uid() and reviewed_at is null;
 if not found then raise exception 'Report not accessible'; end if;
 perform private.audit('report_ai_summary',p_report);
end; $$;
revoke all on function public.set_ai_summary(uuid,text,text) from public,anon;
grant execute on function public.set_ai_summary(uuid,text,text) to authenticated;
