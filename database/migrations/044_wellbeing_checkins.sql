-- Patient progress view (premium plan B5, Dec 2026): a daily, patient-reported "how do you feel" check-in.
-- It is the patient's own words about their day, not a clinical measure: no diagnosis, no advice.
-- Privacy by default: only the patient sees their check-ins. They may choose to share the last two weeks
-- with professionals who have an accepted visit with them (nearby in time); every such view is audited.

create table private.wellbeing_checkins (
 patient_id uuid not null references public.patient_profiles(id) on delete cascade,
 day date not null,
 score smallint not null check(score between 1 and 5),
 note text not null default '' check(length(note)<=280),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(patient_id,day)
);

alter table public.patient_profiles add column share_wellbeing boolean not null default false;

-- Saves today's check-in (one per day; saving again replaces it).
create function public.save_wellbeing(p_score integer,p_note text default '') returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() or not private.has_role('patient') then raise exception 'Not permitted'; end if;
 if p_score is null or p_score not between 1 and 5 then raise exception 'Choose how you feel today'; end if;
 if length(coalesce(p_note,''))>280 then raise exception 'Keep the note under 280 characters'; end if;
 insert into private.wellbeing_checkins(patient_id,day,score,note)
 values(auth.uid(),private.today(),p_score,trim(coalesce(p_note,'')))
 on conflict(patient_id,day) do update set score=excluded.score,note=excluded.note,updated_at=now();
end; $$;

-- The caller's own check-ins, newest first.
create function public.my_wellbeing(p_days integer default 60)
returns table(day date,score smallint,note text)
language sql stable security definer set search_path='' as $$
 select w.day,w.score,w.note from private.wellbeing_checkins w
 where w.patient_id=auth.uid() and private.active_user()
  and w.day>private.today()-least(greatest(coalesce(p_days,60),1),366)
 order by w.day desc;
$$;

create function public.my_wellbeing_sharing() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select share_wellbeing from public.patient_profiles where id=auth.uid() and private.active_user()),false);
$$;

create function public.set_wellbeing_sharing(p_share boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() or not private.has_role('patient') then raise exception 'Not permitted'; end if;
 update public.patient_profiles set share_wellbeing=coalesce(p_share,false),updated_at=now() where id=auth.uid();
 insert into public.audit_log(actor,action,target)
 values(auth.uid(),case when coalesce(p_share,false) then 'wellbeing_shared' else 'wellbeing_unshared' end,auth.uid());
end; $$;

-- Right to erasure for this data: removes every check-in of the caller.
create function public.clear_wellbeing() returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() or not private.has_role('patient') then raise exception 'Not permitted'; end if;
 delete from private.wellbeing_checkins where patient_id=auth.uid();
 insert into public.audit_log(actor,action,target) values(auth.uid(),'wellbeing_cleared',auth.uid());
end; $$;

-- For the professional of an accepted visit (from 30 days before to 14 days after it), when the patient
-- chose to share: the patient's last 14 days. Each call is written to the audit log.
create function public.patient_wellbeing_for(p_booking uuid)
returns table(day date,score smallint,note text)
language plpgsql security definer set search_path='' as $$
declare b record;
begin
 select bk.patient_id into b from public.bookings bk join public.patient_profiles pp on pp.id=bk.patient_id
 where bk.id=p_booking and bk.provider_id=auth.uid() and bk.accepted_at is not null
  and bk.status in ('Confirmed','In Progress','Completed')
  and bk.starts_at between now()-interval '30 days' and now()+interval '14 days'
  and pp.share_wellbeing and private.active_user() and private.has_role('provider');
 if not found then return; end if;
 insert into public.audit_log(actor,action,target) values(auth.uid(),'wellbeing_viewed',p_booking);
 return query select w.day,w.score,w.note from private.wellbeing_checkins w
  where w.patient_id=b.patient_id and w.day>private.today()-14 order by w.day desc;
end; $$;

revoke all on function public.save_wellbeing(integer,text),public.my_wellbeing(integer),public.my_wellbeing_sharing(),
 public.set_wellbeing_sharing(boolean),public.clear_wellbeing(),public.patient_wellbeing_for(uuid) from public;
grant execute on function public.save_wellbeing(integer,text),public.my_wellbeing(integer),public.my_wellbeing_sharing(),
 public.set_wellbeing_sharing(boolean),public.clear_wellbeing(),public.patient_wellbeing_for(uuid) to authenticated;
