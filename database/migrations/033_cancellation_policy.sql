-- Cancellation policy (docs/design/2026-11-28-open-requests.md, section 6): a reason for every
-- cancellation; patients cancel free until 6 hours before, later 20% is kept for the professional;
-- demo payments are refunded automatically (card refunds are flagged for the Safepay dashboard); a
-- professional's cancellation re-opens the request; late professional cancellations are strikes, and
-- three in 30 days pause new requests for 7 days. Administrators can lift a pause and tune the numbers.
-- Care course visits keep cancel_course / cancel_booking; cancel_booking is unchanged for them.

alter table public.payments add column refunded_minor integer not null default 0 check(refunded_minor>=0);
alter table public.earnings drop constraint earnings_kind_check;
alter table public.earnings add constraint earnings_kind_check check(kind in ('earning','reversal','cancellation_fee'));

-- Refund part (or all) of a demo payment; the kept part can go to the professional as a fee.
create function private.refund_payment_part(p_payment uuid,p_refund_minor integer,p_note text,p_keep_for_provider boolean)
returns void language plpgsql security definer set search_path='' as $$
declare pay public.payments; e public.earnings; kept integer; comm integer;
begin
 select * into pay from public.payments where id=p_payment for update;
 if not found or pay.status<>'Paid' or p_refund_minor<0 or p_refund_minor>pay.amount_minor then raise exception 'Not permitted'; end if;
 select * into e from public.earnings where payment_id=pay.id and kind='earning';
 update public.payments set status='Refunded',refunded_minor=p_refund_minor,refunded_at=now(),refund_note=p_note,updated_at=now()
 where id=pay.id;
 insert into public.payment_history(payment_id,status,actor) values(pay.id,'Refunded',coalesce(auth.uid(),pay.patient_id));
 perform private.reverse_earning(pay.id);
 kept:=pay.amount_minor-p_refund_minor;
 if p_keep_for_provider and kept>0 and e.id is not null then
  comm:=round(kept*e.commission_percent/100);
  insert into public.earnings(booking_id,provider_id,payment_id,kind,gross_minor,commission_percent,commission_minor,net_minor,held_by)
  values(e.booking_id,e.provider_id,pay.id,'cancellation_fee',kept,e.commission_percent,comm,kept-comm,'careathome');
  perform private.notify(e.provider_id,e.booking_id,'Late cancellation fee for your visit: '||private.rupees(kept),'payment:'||pay.id||':fee');
 end if;
 perform private.notify(pay.patient_id,pay.booking_id,'Refund for your cancelled visit: '||private.rupees(p_refund_minor),'payment:'||pay.id||':refund');
 perform private.audit('payment_refunded',pay.id);
end; $$;

create function private.notify_admins(p_booking uuid,p_title text,p_key text) returns void
language plpgsql security definer set search_path='' as $$
declare a record;
begin
 for a in select id from public.profiles where role='admin' and active loop
  perform private.notify(a.id,p_booking,p_title,p_key||':'||a.id);
 end loop;
end; $$;

-- Late professional cancellations within the strike window ("unsafe location" never counts).
create function private.strike_count(p_provider uuid) returns integer language sql stable security definer set search_path='' as $$
 select count(*)::integer from public.booking_history h, public.settings s
 where s.id and h.actor=p_provider and h.late
 and h.reason_code in ('emergency','illness','transport','schedule_conflict','other')
 and h.created_at>now()-make_interval(days=>s.strike_window_days);
$$;

create function public.cancel_visit(p_booking uuid,p_reason_code text,p_note text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.bookings; c public.settings; pay public.payments; who text; note text:=nullif(trim(coalesce(p_note,'')),'');
 label text; card boolean; win timestamptz; next_status public.booking_status; o record;
 late boolean:=false; strike boolean:=false; reopened boolean:=false; refund integer:=0; fee integer:=0; card_due integer:=0;
 patient_codes text[]:=array['plans_changed','found_other_care','hospitalised','price_or_payment','other'];
 provider_codes text[]:=array['emergency','illness','transport','unsafe_location','schedule_conflict','other'];
begin
 select * into b from public.bookings where id=p_booking for update;
 if not found then raise exception 'Not permitted'; end if;
 if private.has_role('patient') and b.patient_id=auth.uid() then who:='patient';
 elsif private.has_role('provider') and b.provider_id=auth.uid() and b.accepted_at is not null then who:='provider';
 elsif private.admin_allowed() then who:='admin';
 else raise exception 'Not permitted';
 end if;
 if b.course_id is not null then raise exception 'Cancel course visits from the care course page'; end if;
 if p_reason_code is null or (who='patient' and not p_reason_code=any(patient_codes))
  or (who='provider' and not p_reason_code=any(provider_codes))
  or (who='admin' and not p_reason_code=any(patient_codes||provider_codes)) then
  raise exception 'Choose a reason';
 end if;
 if p_reason_code='other' and (note is null or length(note)<3) then raise exception 'Add a short note about the reason'; end if;
 if note is not null and length(note)>300 then raise exception 'Keep the note under 300 characters'; end if;
 if b.status not in ('Requested','Pending Assignment','Confirmed','Reassignment Required') then raise exception 'Invalid transition'; end if;
 if who<>'admin' and b.starts_at<=now() then raise exception 'This visit has already started'; end if;
 if who='provider' and b.status<>'Confirmed' then raise exception 'Not permitted'; end if;
 select * into c from public.settings where id;
 label:=replace(p_reason_code,'_',' ');
 select * into pay from public.payments where booking_id=b.id;
 card:=pay.id is not null and pay.method='Card' and pay.environment in ('sandbox','live');

 if who='provider' then
  strike:=b.starts_at<now()+make_interval(hours=>c.provider_strike_hours) and p_reason_code<>'unsafe_location';
  if pay.status='Paid' then
   if card then
    card_due:=pay.amount_minor;
    perform private.notify_admins(b.id,'Card refund due: '||private.rupees(card_due)||' (the professional cancelled)','card-refund:'||b.id);
   else
    refund:=pay.amount_minor;
    perform private.refund_payment_part(pay.id,refund,'The professional cancelled: '||label,false);
   end if;
  end if;
  -- The professional who cancelled is not offered this visit again.
  insert into public.booking_declines(booking_id,provider_id,reason) values(b.id,auth.uid(),'Cancelled: '||label);
  win:=least(now()+make_interval(mins=>c.open_request_minutes),b.starts_at-make_interval(mins=>c.open_request_lead_minutes));
  if b.starts_at>=now()+interval '70 minutes' and win>=now()+interval '10 minutes' then
   update public.bookings set status='Requested',provider_id=null,accepted_at=null,respond_by=null,open_until=win,
    patient_price_minor=b.price_minor,
    standard_price_minor=coalesce(b.standard_price_minor,(select price_minor from public.services where id=b.service_id))
   where id=b.id;
   next_status:='Requested';
   reopened:=true;
  else
   update public.bookings set status='Reassignment Required',provider_id=null,accepted_at=null,respond_by=null,open_until=null
   where id=b.id;
   next_status:='Reassignment Required';
   perform private.notify_admins(b.id,'Urgent: a professional cancelled a visit starting soon','urgent-cancel:'||b.id);
  end if;
  if p_reason_code='unsafe_location' then
   perform private.notify_admins(b.id,'Safety: a professional reported an unsafe location','unsafe:'||b.id);
  end if;
  insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason,reason_code,late)
  values(b.id,b.status,next_status,b.provider_id,null,auth.uid(),'Professional cancelled: '||coalesce(note,label),p_reason_code,strike);
  if reopened then perform private.announce_open_request(b.id); end if;
  if strike and private.strike_count(auth.uid())>=c.strike_limit and not private.is_paused(auth.uid()) then
   insert into private.provider_pauses(provider_id,paused_until,reason)
   values(auth.uid(),now()+make_interval(days=>c.pause_days),'Late cancellations');
   perform private.notify(auth.uid(),null,
    'New requests are paused until '||to_char((now()+make_interval(days=>c.pause_days)) at time zone c.timezone,'DD Mon')||' after late cancellations',
    'pause:'||auth.uid()||':'||extract(epoch from now())::bigint);
   perform private.notify_admins(null,'A professional was paused after late cancellations','pause:'||auth.uid()||':'||extract(epoch from now())::bigint);
  end if;
  perform private.audit('visit_cancelled_by_professional',b.id);
 else
  if who='patient' and b.status='Confirmed' then
   late:=b.starts_at<now()+make_interval(hours=>c.patient_free_cancel_hours);
   if pay.status='Paid' then
    if late then fee:=round(pay.amount_minor*c.late_cancel_fee_percent/100.0); end if;
    if card then
     card_due:=pay.amount_minor-fee;
     perform private.notify_admins(b.id,'Card refund due: '||private.rupees(card_due)||case when late then ' (late cancellation)' else '' end,
      'card-refund:'||b.id);
    else
     refund:=pay.amount_minor-fee;
     perform private.refund_payment_part(pay.id,refund,
      case when late then 'Late cancellation by the patient: ' else 'Cancelled by the patient: ' end||label,late);
    end if;
   end if;
  end if;
  update public.bookings set status='Cancelled',open_until=null,late_cancellation=late where id=b.id;
  for o in update public.booking_offers set status='Lost',updated_at=now() where booking_id=b.id and status='Live' returning id,provider_id loop
   perform private.notify(o.provider_id,b.id,'The patient cancelled this request','cancelled:'||o.id);
  end loop;
  insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason,reason_code,late)
  values(b.id,b.status,'Cancelled',b.provider_id,b.provider_id,auth.uid(),coalesce(note,label),p_reason_code,late);
  perform private.audit(case when who='admin' then 'visit_cancelled_by_admin' else 'visit_cancelled_by_patient' end,b.id);
 end if;
 return jsonb_build_object('late',late,'refund_minor',refund,'fee_minor',fee,'strike',strike,'reopened',reopened,'card_refund_due_minor',card_due);
end; $$;

-- The signed-in professional's current pause, if any (pauses are private).
create function public.my_pause() returns timestamptz language sql stable security definer set search_path='' as $$
 select max(p.paused_until) from private.provider_pauses p where p.provider_id=auth.uid() and p.paused_until>now() and p.lifted_at is null;
$$;

create function public.lift_pause(p_provider uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 300 then raise exception 'Reason is required'; end if;
 update private.provider_pauses set lifted_at=now(),lifted_by=auth.uid(),lift_reason=trim(p_reason)
 where provider_id=p_provider and lifted_at is null and paused_until>now();
 if not found then raise exception 'This professional is not paused'; end if;
 perform private.notify(p_provider,null,'New requests are open to you again','unpause:'||p_provider||':'||extract(epoch from now())::bigint);
 perform private.audit('pause_lifted',p_provider);
end; $$;

-- Administrators: professionals with strikes or a pause.
create function public.reliability_board()
returns table(provider_id uuid,public_name text,strikes integer,paused_until timestamptz,cancellations_90d integer)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 return query
 select pp.id,pp.public_name,private.strike_count(pp.id),
  (select max(x.paused_until) from private.provider_pauses x where x.provider_id=pp.id and x.paused_until>now() and x.lifted_at is null),
  (select count(*)::integer from public.booking_history h where h.actor=pp.id and h.reason_code is not null
   and h.created_at>now()-interval '90 days')
 from public.provider_profiles pp
 where private.strike_count(pp.id)>0
  or exists(select 1 from private.provider_pauses x where x.provider_id=pp.id and x.paused_until>now() and x.lifted_at is null)
 order by 4 desc nulls last,3 desc;
end; $$;

create function public.save_request_policy(p_open_request_minutes integer,p_min_notice_minutes integer,p_open_request_lead_minutes integer,
 p_price_band_min_percent integer,p_price_band_max_percent integer,p_patient_free_cancel_hours integer,p_late_cancel_fee_percent integer,
 p_provider_strike_hours integer,p_strike_limit integer,p_strike_window_days integer,p_pause_days integer) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 update public.settings set open_request_minutes=p_open_request_minutes,min_notice_minutes=p_min_notice_minutes,
  open_request_lead_minutes=p_open_request_lead_minutes,price_band_min_percent=p_price_band_min_percent,
  price_band_max_percent=p_price_band_max_percent,patient_free_cancel_hours=p_patient_free_cancel_hours,
  late_cancel_fee_percent=p_late_cancel_fee_percent,provider_strike_hours=p_provider_strike_hours,strike_limit=p_strike_limit,
  strike_window_days=p_strike_window_days,pause_days=p_pause_days
 where id;
 perform private.audit('request_policy_saved',null);
end; $$;

-- Notifications: tell the patient plainly when their professional cancels. Same body as 032 otherwise.
create or replace function private.booking_event() returns trigger language plpgsql security definer set search_path='' as $$
declare b public.bookings; tz text; patient_title text; provider_title text; previous_title text;
 new_name text; old_name text;
begin
 if new.reason like 'Course:%' or new.reason like 'Open request posted%' or new.reason like 'Open request reposted%' then
  return new;
 end if;
 select * into b from public.bookings where id=new.booking_id;
 if new.reason like 'Professional cancelled%' then
  perform private.notify(b.patient_id,new.booking_id,
   case when new.new_status='Requested' then 'Your professional cancelled. Your request is open for offers again'
    else 'Your professional cancelled. Your care team is finding someone' end,
   'history:'||new.id||':patient');
  return new;
 end if;
 select timezone into tz from public.settings where id;
 select public_name into new_name from public.provider_profiles where id=new.new_provider;
 select public_name into old_name from public.provider_profiles where id=new.old_provider;
 if new.new_status='Requested' and new.new_provider is not null
  and (new.old_status is distinct from 'Requested' or new.old_provider is distinct from new.new_provider) then
  provider_title:='New visit request: respond by '||to_char(b.respond_by at time zone tz,'Dy DD Mon, HH12:MI AM');
  patient_title:='Request sent to '||coalesce(new_name,'your professional');
 elsif new.old_status='Requested' and new.new_status='Confirmed' then
  patient_title:='Your visit is confirmed';
  provider_title:='Visit confirmed';
 elsif new.reason like 'Declined:%' then
  patient_title:=coalesce(old_name,'Your professional')||' couldn''t take this visit';
 elsif new.reason='No reply by deadline' then
  patient_title:='No reply yet: your care team is finding a professional';
  previous_title:='A visit request expired without a reply';
 else
  patient_title:='Visit update: '||private.status_label(new.new_status,new.new_provider is not null);
  provider_title:=patient_title;
  previous_title:='Your visit assignment changed';
 end if;
 perform private.notify(b.patient_id,new.booking_id,patient_title,'history:'||new.id||':patient');
 if provider_title is not null then
  perform private.notify(new.new_provider,new.booking_id,provider_title,'history:'||new.id||':provider');
 end if;
 if previous_title is not null and new.old_provider is distinct from new.new_provider then
  perform private.notify(new.old_provider,new.booking_id,previous_title,'history:'||new.id||':previous');
 end if;
 return new;
end; $$;

revoke all on function private.refund_payment_part(uuid,integer,text,boolean),private.notify_admins(uuid,text,text),
 private.strike_count(uuid) from public;
revoke all on function public.cancel_visit(uuid,text,text),public.my_pause(),public.lift_pause(uuid,text),public.reliability_board(),
 public.save_request_policy(integer,integer,integer,integer,integer,integer,integer,integer,integer,integer,integer) from public;
grant execute on function public.cancel_visit(uuid,text,text),public.my_pause(),public.lift_pause(uuid,text),public.reliability_board(),
 public.save_request_policy(integer,integer,integer,integer,integer,integer,integer,integer,integer,integer,integer) to authenticated;
