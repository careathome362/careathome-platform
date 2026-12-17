-- Right of access and data portability (GDPR art. 15 and 20, HIPAA individual access, Pakistan PDPB
-- draft): any active account can download the personal data the service holds about them, as one JSON
-- file. Each download is audited and limited to one every five minutes. Professionals get their own
-- account, work and earnings data, but not the health records or home addresses of the patients they
-- served (those belong to the patients). Stored files and secrets (password hashes, codes, tokens)
-- are never included.
create function public.my_data_export() returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); my_role public.account_role; result jsonb;
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 if exists(select 1 from public.audit_log where actor=me and action='data_export' and created_at>now()-interval '5 minutes') then
  raise exception 'Please wait a few minutes before downloading your data again';
 end if;
 select role into my_role from public.profiles where id=me;
 perform private.audit('data_export',me);

 result := jsonb_build_object(
  'format','CareAtHome personal data export, version 1',
  'generated_at',now(),
  'account',(select jsonb_build_object('id',p.id,'name',p.name,'role',p.role,'active',p.active,'created_at',p.created_at,
     'email',u.email,'email_verified',u."emailVerified",'two_factor_enabled',u."twoFactorEnabled",'has_photo',exists(select 1 from private.profile_photos ph where ph.user_id=me))
   from public.profiles p join public.identity_users u on u.id=p.id where p.id=me),
  'notifications',coalesce((select jsonb_agg(jsonb_build_object('title',n.title,'body',n.body,'read_at',n.read_at,'created_at',n.created_at) order by n.created_at desc)
   from public.notifications n where n.user_id=me),'[]'),
  'support_conversations',coalesce((select jsonb_agg(jsonb_build_object('subject',r.subject,'message',r.message,'status',r.status,'created_at',r.created_at,
     'replies',coalesce((select jsonb_agg(jsonb_build_object('from',case when x.author=me then 'you' else x.author_name end,'body',x.body,'created_at',x.created_at) order by x.created_at)
      from public.support_replies x where x.request_id=r.id),'[]')) order by r.created_at desc)
   from public.support_requests r where r.user_id=me),'[]'),
  'concerns_reported',coalesce((select jsonb_agg(jsonb_build_object('category',c.category,'description',c.description,'status',c.status,'outcome',c.outcome,'urgent',c.urgent,'sos',c.sos,'created_at',c.created_at) order by c.created_at desc)
   from public.concern_reports c where c.reporter=me),'[]'),
  'chat_messages',coalesce((select jsonb_agg(jsonb_build_object('thread',m.thread_id,'from',case when m.sender=me then 'you' else 'the other person' end,'body',m.body,'created_at',m.created_at) order by m.created_at)
   from public.chat_messages m where m.patient_id=me or m.provider_id=me),'[]'),
  'security_history',coalesce((select jsonb_agg(jsonb_build_object('action',a.action,'at',a.created_at) order by a.created_at desc)
   from (select action,created_at from public.audit_log where actor=me order by created_at desc limit 500) a),'[]')
 );

 if my_role='patient' then
  result := result || jsonb_build_object(
   'home',(select jsonb_build_object('address',pp.address,'area',pp.area,'home_lat',pp.home_lat,'home_lng',pp.home_lng,'share_wellbeing',pp.share_wellbeing,'updated_at',pp.updated_at)
    from public.patient_profiles pp where pp.id=me),
   'emergency_contacts',coalesce((select jsonb_agg(jsonb_build_object('name',e.name,'relationship',e.relationship,'phone',e.phone) order by e.slot)
    from public.emergency_contacts e where e.patient_id=me),'[]'),
   'visits',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'service',s.name,'professional',pv.public_name,'starts_at',b.starts_at,'ends_at',b.ends_at,
      'status',b.status,'address',b.address,'area',b.area,'price_minor',b.price_minor,'currency',b.currency,'created_at',b.created_at,
      'history',coalesce((select jsonb_agg(jsonb_build_object('from',h.old_status,'to',h.new_status,'reason',h.reason,'at',h.created_at) order by h.created_at)
        from public.booking_history h where h.booking_id=b.id),'[]')) order by b.starts_at desc)
    from public.bookings b join public.services s on s.id=b.service_id left join public.provider_profiles pv on pv.id=b.provider_id where b.patient_id=me),'[]'),
   'care_courses',coalesce((select jsonb_agg(jsonb_build_object('service',s.name,'planned_visits',c.planned_visits,'weekdays',c.weekdays,'first_start',c.first_start,'created_at',c.created_at) order by c.created_at desc)
    from public.care_courses c join public.services s on s.id=c.service_id where c.patient_id=me),'[]'),
   'care_records',coalesce((select jsonb_agg(jsonb_build_object('visit_at',r.visit_at,'professional',r.author_name,'observations',r.observations,'your_report',r.patient_report,
      'notes',r.notes,'mobility_minutes',r.mobility_minutes,'created_at',r.created_at,
      'amendments',coalesce((select jsonb_agg(jsonb_build_object('by',a.author_name,'content',a.content,'reason',a.reason,'at',a.created_at) order by a.created_at)
        from public.record_amendments a where a.record_id=r.id),'[]')) order by r.visit_at desc)
    from public.session_records r where r.patient_id=me),'[]'),
   'reports',coalesce((select jsonb_agg(jsonb_build_object('title',r.title,'period_start',r.period_start,'period_end',r.period_end,'summary',r.summary,'reviewed_at',r.reviewed_at,'created_at',r.created_at) order by r.created_at desc)
    from public.reports r where r.patient_id=me),'[]'),
   'wellbeing_checkins',coalesce((select jsonb_agg(jsonb_build_object('day',w.day,'score',w.score,'note',w.note) order by w.day desc)
    from private.wellbeing_checkins w where w.patient_id=me),'[]'),
   'reviews_written',coalesce((select jsonb_agg(jsonb_build_object('professional',pv.public_name,'rating',r.rating,'comment',r.comment,'visible',r.visible,'created_at',r.created_at) order by r.created_at desc)
    from public.reviews r left join public.provider_profiles pv on pv.id=r.provider_id where r.patient_id=me),'[]'),
   'payments',coalesce((select jsonb_agg(jsonb_build_object('visit',p.booking_id,'amount_minor',p.amount_minor,'currency',p.currency,'method',p.method,'status',p.status,
      'receipt_number',p.receipt_number,'paid_at',p.paid_at,'refunded_minor',p.refunded_minor,'created_at',p.created_at) order by p.created_at desc)
    from public.payments p where p.patient_id=me),'[]')
  );
 elsif my_role='provider' then
  result := result || jsonb_build_object(
   'professional_profile',(select to_jsonb(pp)-'demo' from public.provider_profiles pp where pp.id=me),
   'phone',(select c.phone from public.provider_contacts c where c.provider_id=me),
   'registration',(select jsonb_build_object('cnic',r.cnic,'council',r.council,'registration_number',r.registration_number,'number_checked_at',r.number_checked_at,'cnic_checked_at',r.cnic_checked_at)
    from public.provider_registration r where r.provider_id=me),
   'services',coalesce((select jsonb_agg(s.name order by s.name) from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=me),'[]'),
   'documents',coalesce((select jsonb_agg(jsonb_build_object('kind',c.kind,'label',c.label,'issued_on',c.issued_on,'expires_on',c.expires_on,'review_status',c.review_status,'review_note',c.review_note,'uploaded_at',c.created_at) order by c.created_at desc)
    from public.credentials c where c.provider_id=me),'[]'),
   'verification_history',coalesce((select jsonb_agg(jsonb_build_object('status',v.status,'reason',v.reason,'at',v.created_at) order by v.created_at)
    from public.verification_history v where v.provider_id=me),'[]'),
   'availability',coalesce((select jsonb_agg(jsonb_build_object('starts_at',a.starts_at,'ends_at',a.ends_at) order by a.starts_at) from public.availability a where a.provider_id=me),'[]'),
   'time_off',coalesce((select jsonb_agg(jsonb_build_object('starts_at',t.starts_at,'ends_at',t.ends_at,'reason',t.reason) order by t.starts_at) from public.time_off t where t.provider_id=me),'[]'),
   'visits',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'service',s.name,'starts_at',b.starts_at,'ends_at',b.ends_at,'status',b.status,'area',b.area,'price_minor',b.price_minor,'currency',b.currency) order by b.starts_at desc)
    from public.bookings b join public.services s on s.id=b.service_id where b.provider_id=me),'[]'),
   'visit_checks',coalesce((select jsonb_agg(jsonb_build_object('visit',v.booking_id,'kind',v.kind,'checked_at',v.checked_at,'lat',v.lat,'lng',v.lng,'distance_m',v.distance_m) order by v.checked_at desc)
    from public.visit_checks v join public.bookings b on b.id=v.booking_id where b.provider_id=me),'[]'),
   'offers',coalesce((select jsonb_agg(jsonb_build_object('visit',o.booking_id,'price_minor',o.price_minor,'note',o.note,'status',o.status,'created_at',o.created_at) order by o.created_at desc)
    from public.booking_offers o where o.provider_id=me),'[]'),
   'reviews_received',coalesce((select jsonb_agg(jsonb_build_object('rating',r.rating,'comment',r.comment,'visible',r.visible,'created_at',r.created_at) order by r.created_at desc)
    from public.reviews r where r.provider_id=me),'[]'),
   'earnings',coalesce((select jsonb_agg(jsonb_build_object('visit',e.booking_id,'kind',e.kind,'gross_minor',e.gross_minor,'commission_minor',e.commission_minor,'net_minor',e.net_minor,'created_at',e.created_at) order by e.created_at desc)
    from public.earnings e where e.provider_id=me),'[]'),
   'payout_account',(select jsonb_build_object('method',a.method,'account_title',a.account_title,'account_number',a.account_number,'updated_at',a.updated_at)
    from public.payout_accounts a where a.provider_id=me),
   'payouts',coalesce((select jsonb_agg(jsonb_build_object('amount_minor',p.amount_minor,'method',p.method,'reference',p.reference,'account_last4',p.account_last4,'paid_at',p.paid_at) order by p.paid_at desc)
    from public.payouts p where p.provider_id=me),'[]')
  );
 end if;
 return result;
end; $$;
revoke all on function public.my_data_export() from public;
grant execute on function public.my_data_export() to authenticated;
