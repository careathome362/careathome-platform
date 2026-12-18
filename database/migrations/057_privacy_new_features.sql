-- Download my data and account erasure now cover the features added since 046/047: family access (051),
-- live tracking (050), direct payments and commission (055) and supplies used in visits (056).
-- The earlier functions are kept as private building blocks; the public ones add the new parts.

-- 1. Download my data.
alter function public.my_data_export() set schema private;
alter function private.my_data_export() rename to my_data_export_base;
revoke all on function private.my_data_export_base() from public, authenticated;

create function public.my_data_export() returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); my_role public.account_role; result jsonb;
begin
 result:=private.my_data_export_base();  -- checks the account, the five-minute limit, and audits
 select role into my_role from public.profiles where id=me;
 result:=jsonb_set(result,'{format}','"CareAtHome personal data export, version 2"');
 result:=result||jsonb_build_object(
  'family_i_invited',coalesce((select jsonb_agg(jsonb_build_object('name',f.name,'email',f.email,'relationship',f.relationship,'level',f.level,
     'invited_at',f.created_at,'accepted_at',f.accepted_at) order by f.created_at) from private.family_links f where f.patient_id=me),'[]'),
  'family_i_follow',coalesce((select jsonb_agg(jsonb_build_object('patient',p.name,'level',f.level,'accepted_at',f.accepted_at) order by f.accepted_at)
    from private.family_links f join public.profiles p on p.id=f.patient_id where f.member_id=me),'[]'));
 if my_role='patient' then
  result:=result||jsonb_build_object(
   'payments',coalesce((select jsonb_agg(jsonb_build_object('visit',p.booking_id,'visit_amount_minor',p.amount_minor,'supplies_minor',p.supplies_minor,
      'currency',p.currency,'method',p.method,'status',p.status,'you_said_paid_at',p.patient_paid_at,'your_transaction_id',p.patient_reference,
      'receipt_number',p.receipt_number,'paid_at',p.paid_at,'refunded_minor',p.refunded_minor,'created_at',p.created_at) order by p.created_at desc)
    from public.payments p where p.patient_id=me),'[]'),
   'supplies_preferences',coalesce((select jsonb_agg(jsonb_build_object('visit',b.id,'own_supplies',b.own_supplies,'note',b.supplies_note,
      'professional_estimate_minor',b.supplies_estimate_minor) order by b.starts_at desc)
    from public.bookings b where b.patient_id=me and (b.own_supplies or b.supplies_note is not null or b.supplies_estimate_minor is not null)),'[]'),
   'supplies_used',coalesce((select jsonb_agg(jsonb_build_object('visit',s.booking_id,'item',s.name,'quantity',s.quantity,'unit_price_minor',s.unit_price_minor,
      'status',s.status,'agreed_in_person',s.agreed_in_person,'your_question',s.question,'added_at',s.created_at) order by s.created_at desc)
    from private.visit_supplies s join public.bookings b on b.id=s.booking_id where b.patient_id=me),'[]'));
 elsif my_role='provider' then
  result:=result||jsonb_build_object(
   'offers',coalesce((select jsonb_agg(jsonb_build_object('visit',o.booking_id,'price_minor',o.price_minor,'supplies_estimate_minor',o.supplies_minor,
      'note',o.note,'status',o.status,'created_at',o.created_at) order by o.created_at desc) from public.booking_offers o where o.provider_id=me),'[]'),
   'commission_payments',coalesce((select jsonb_agg(jsonb_build_object('amount_minor',c.amount_minor,'method',c.method,'transaction_id',c.reference,
      'status',c.status,'note',c.note,'sent_at',c.created_at,'decided_at',c.decided_at,
      'visits',(select count(*) from public.earnings e where e.commission_payment_id=c.id)) order by c.created_at desc)
    from private.commission_payments c where c.provider_id=me),'[]'),
   'supplies_listed',coalesce((select jsonb_agg(jsonb_build_object('visit',s.booking_id,'item',s.name,'quantity',s.quantity,'unit_price_minor',s.unit_price_minor,
      'status',s.status,'agreed_in_person',s.agreed_in_person,'added_at',s.created_at) order by s.created_at desc)
    from private.visit_supplies s where s.provider_id=me),'[]'));
 end if;
 return result;
end; $$;
revoke all on function public.my_data_export() from public;
grant execute on function public.my_data_export() to authenticated;

-- 2. Erasure: family links, live positions and supply notes go too. Money records (payments, commission
-- payments, supplies billed) are kept as accounting records, without the person's name (as before).
alter function public.admin_complete_erasure(uuid) set schema private;
alter function private.admin_complete_erasure(uuid) rename to complete_erasure_base;
revoke all on function private.complete_erasure_base(uuid) from public, authenticated;

create function public.admin_complete_erasure(p_id uuid) returns text[]
language plpgsql security definer set search_path='' as $$
declare who uuid;
begin
 if not private.active_user() or not private.has_role('admin') then raise exception 'Not permitted'; end if;
 select user_id into who from private.erasure_requests where id=p_id and status='Pending';
 if who is not null and not exists(select 1 from public.profiles where id=who and active) then
  delete from private.family_links where patient_id=who or member_id=who;
  delete from private.visit_trips t using public.bookings b where b.id=t.booking_id and (b.patient_id=who or b.provider_id=who);
  delete from private.commission_proofs f using private.commission_payments c where c.id=f.payment_id and c.provider_id=who and c.status<>'Pending';
  update public.bookings set supplies_note=null where patient_id=who and supplies_note is not null;
  update private.visit_supplies set question=null where question is not null
   and booking_id in (select id from public.bookings where patient_id=who);
 end if;
 return private.complete_erasure_base(p_id);  -- checks the request and the closed account; rolls everything back if not
end; $$;
revoke all on function public.admin_complete_erasure(uuid) from public;
grant execute on function public.admin_complete_erasure(uuid) to authenticated;

-- 3. Abuse limits before the public launch (open items from the Dec 16 security review): caps on support
-- messages, chat messages, document uploads and visit requests per account. Administrators, the system
-- and seed scripts (no signed-in user) are not limited.
create function private.enforce_rate_limit() returns trigger
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); n integer;
begin
 if me is null or private.has_role('admin') then return new; end if;
 -- Each table is checked in its own branch: a row only has the columns of its own table.
 if tg_table_name='support_requests' then
  if new.user_id=me then
   select count(*) into n from public.support_requests where user_id=me and created_at>now()-interval '24 hours';
   if n>=10 then raise exception 'You have sent many support requests today. Please wait for a reply or try tomorrow'; end if;
  end if;
 elsif tg_table_name='support_replies' then
  if new.author=me then
   select count(*) into n from public.support_replies where author=me and created_at>now()-interval '1 hour';
   if n>=40 then raise exception 'You are sending messages too quickly. Please wait a little'; end if;
  end if;
 elsif tg_table_name='chat_messages' then
  if new.sender=me then
   select count(*) into n from public.chat_messages where sender=me and created_at>now()-interval '10 minutes';
   if n>=60 then raise exception 'You are sending messages too quickly. Please wait a little'; end if;
  end if;
 elsif tg_table_name='credentials' then
  if new.provider_id=me then
   select count(*) into n from public.credentials where provider_id=me and created_at>now()-interval '24 hours';
   if n>=20 then raise exception 'You have uploaded many documents today. Try again tomorrow'; end if;
  end if;
 elsif tg_table_name='bookings' then
  if new.patient_id=me and new.course_id is null then
   select count(*) into n from public.bookings where patient_id=me and course_id is null and created_at>now()-interval '24 hours';
   if n>=60 then raise exception 'You have made many visit requests today. Try again tomorrow or contact support'; end if;
  end if;
 end if;
 return new;
end; $$;
revoke all on function private.enforce_rate_limit() from public;
create trigger support_requests_limit before insert on public.support_requests for each row execute function private.enforce_rate_limit();
create trigger support_replies_limit before insert on public.support_replies for each row execute function private.enforce_rate_limit();
create trigger chat_messages_limit before insert on public.chat_messages for each row execute function private.enforce_rate_limit();
create trigger credentials_limit before insert on public.credentials for each row execute function private.enforce_rate_limit();
create trigger bookings_limit before insert on public.bookings for each row execute function private.enforce_rate_limit();
