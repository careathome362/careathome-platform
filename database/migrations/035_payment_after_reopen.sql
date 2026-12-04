-- A visit can be paid again after a professional's cancellation re-opened it (migration 033) and someone
-- else took it: the refunded payment stays as history and a new payment is made for the new confirmation.
-- "The current payment" of a visit is its unrefunded payment, or a refund made after the visit was last
-- confirmed (that visit is still "already paid", as before). Safepay card checkout keeps one checkout per
-- visit (migration 017) until the merchant account goes live.

alter table public.payments drop constraint payments_booking_id_key;
create unique index payments_one_current on public.payments(booking_id) where status<>'Refunded';
create index payments_booking on public.payments(booking_id,created_at);

create function private.current_payment(p_booking uuid) returns uuid language sql stable security definer set search_path='' as $$
 select p.id from public.payments p join public.bookings b on b.id=p.booking_id
 where p.booking_id=p_booking
  and (p.status<>'Refunded' or b.accepted_at is null or p.refunded_at is null or p.refunded_at>=b.accepted_at)
 order by p.status<>'Refunded' desc,p.created_at desc limit 1;
$$;
revoke all on function private.current_payment(uuid) from public;

-- Same as 028, but uses the current payment, and a reused unfinished payment takes the visit's current price.
create or replace function public.start_payment(p_booking uuid,p_method text) returns uuid language plpgsql security definer set search_path='' as $$
declare b public.bookings; pay public.payments;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.patient_id<>auth.uid() or p_method is null or p_method not in ('Card','JazzCash','Easypaisa','Raast') then raise exception 'Not permitted'; end if;
 if b.status not in ('Confirmed','In Progress','Completed') then raise exception 'Payment opens once the visit is confirmed'; end if;
 select * into pay from public.payments where id=private.current_payment(b.id) for update;
 if private.paid_elsewhere(b.id) or pay.status in ('Paid','Refunded') then raise exception 'This visit is already paid'; end if;
 if pay.id is null then
  insert into public.payments(booking_id,patient_id,amount_minor,currency,method,reference,status,environment)
  values(b.id,b.patient_id,b.price_minor,b.currency,p_method,'PAY-'||gen_random_uuid(),'Pending','demo') returning * into pay;
 else
  update public.payments set amount_minor=b.price_minor,currency=b.currency,method=p_method,environment='demo',
   reference='PAY-'||gen_random_uuid(),status='Pending',updated_at=now()
  where id=pay.id returning * into pay;
 end if;
 insert into public.payment_history(payment_id,status,actor) values(pay.id,'Pending',auth.uid());
 return pay.id;
end; $$;

-- Same as 028, with the current payment and the visit's current price.
create or replace function public.record_cash(p_booking uuid) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings; pay public.payments; ref text:='CASH-'||gen_random_uuid();
begin
 select * into b from public.bookings where id=p_booking for update;
 if not found or not (private.has_role('provider') and b.provider_id=auth.uid() and b.accepted_at is not null) then raise exception 'Not permitted'; end if;
 if b.status not in ('In Progress','Completed') then raise exception 'Record cash after the visit starts'; end if;
 select * into pay from public.payments where id=private.current_payment(b.id) for update;
 if private.paid_elsewhere(b.id) or pay.status in ('Paid','Refunded') then raise exception 'This visit is already paid'; end if;
 if pay.id is null then
  insert into public.payments(booking_id,patient_id,amount_minor,currency,method,reference,status,environment)
  values(b.id,b.patient_id,b.price_minor,b.currency,'Cash',ref,'Pending','offline') returning * into pay;
 else
  update public.payments set amount_minor=b.price_minor,currency=b.currency,method='Cash',environment='offline',reference=ref,
   status='Pending',updated_at=now()
  where id=pay.id returning * into pay;
 end if;
 perform private.record_payment(pay.id,'Cash','offline',ref,auth.uid());
end; $$;

-- Same as 030, with the current payment.
create or replace function public.simulate_payment(p_booking uuid,p_outcome text) returns uuid language plpgsql security definer set search_path='' as $$
declare existing public.payments; pid uuid;
begin
 if p_outcome is null or p_outcome not in ('Paid','Failed') then raise exception 'Not permitted'; end if;
 if not private.has_role('patient')
  or not exists(select 1 from public.bookings where id=p_booking and patient_id=auth.uid()) then
  raise exception 'Not permitted';
 end if;
 select * into existing from public.payments where id=private.current_payment(p_booking);
 if existing.status in ('Paid','Refunded') then return existing.id; end if;
 pid:=public.start_payment(p_booking,'Card');
 perform public.finish_demo_payment(pid,p_outcome='Paid');
 return pid;
end; $$;

-- Same as 033, with the current payment, and an unfinished checkout is closed by any cancellation.
create or replace function public.cancel_visit(p_booking uuid,p_reason_code text,p_note text default null) returns jsonb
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
 select * into pay from public.payments where id=private.current_payment(b.id);
 -- An unfinished checkout cannot complete after a cancellation: it would pay for a visit nobody holds,
 -- and a re-opened visit may get a new price. The patient starts a new checkout once it is confirmed.
 for o in update public.payments set status='Failed',updated_at=now() where booking_id=b.id and status='Pending' returning id loop
  insert into public.payment_history(payment_id,status,actor) values(o.id,'Failed',auth.uid());
 end loop;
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
