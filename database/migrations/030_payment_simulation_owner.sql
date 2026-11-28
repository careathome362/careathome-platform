-- The old simulation call (kept by 028 for compatibility) returned an already-paid visit's payment id
-- before checking who was asking. Only the visit's patient may use it now; everyone else is refused,
-- paid or not. Same body as 028 otherwise; existing grants are unchanged.
create or replace function public.simulate_payment(p_booking uuid,p_outcome text) returns uuid language plpgsql security definer set search_path='' as $$
declare existing public.payments; pid uuid;
begin
 if p_outcome is null or p_outcome not in ('Paid','Failed') then raise exception 'Not permitted'; end if;
 if not private.has_role('patient')
  or not exists(select 1 from public.bookings where id=p_booking and patient_id=auth.uid()) then
  raise exception 'Not permitted';
 end if;
 select * into existing from public.payments where booking_id=p_booking;
 if existing.status in ('Paid','Refunded') then return existing.id; end if;
 pid:=public.start_payment(p_booking,'Card');
 perform public.finish_demo_payment(pid,p_outcome='Paid');
 return pid;
end; $$;
