# Direct payments and commission dues (Dec 18)

Owner's decision: no merchant account. Patients pay professionals directly; professionals pay
CareAtHome its commission. Migration `055_direct_payments.sql`.

## Flow
1. **Patient pays the professional.** Once the visit starts, the visit page shows "Pay Sara Rs 3,000" with
   the professional's own Easypaisa/JazzCash/bank account (from Earnings → "Where patients pay you") and a copy
   button. The patient pays, picks the method, optionally adds the transaction ID, and taps **I've paid**.
2. **Professional confirms.** The professional sees "The patient says they paid…" and taps **Received**
   (or records it themselves, for example cash). The patient gets a numbered receipt.
3. **Commission due.** The visit's commission (rate in force when booked, on the final agreed price) becomes a
   due. Notifications: first due; a warning at one before the limit; the pause itself.
4. **Paying commission.** Commission page: amount owed, unpaid-visit meter, CareAtHome's accounts with copy
   buttons, choose visits, transaction ID, screenshot (re-encoded server-side, visible to the professional
   and admins only). Status "Waiting for check".
5. **Admin check.** Collections → To check: screenshot beside the transaction ID; Approve, or Reject with a
   reason (the dues open again). Waive a due with a reason. "Who owes" board. "Our accounts" (changes need
   password + email code, every professional is notified, security email to the admin).
6. **Pause.** At 3 unpaid visits (admin can change, 1–20) the professional is paused: hidden from search, no
   new requests, offers or acceptances. Visits already confirmed go ahead. A payment waiting for the check does
   not count as unpaid, so the pause lifts as soon as they submit; a rejection brings it back.

## Safeguards
- Both sides' confirmations are recorded; the agreed amount comes from the booking, not from either side.
- Transaction IDs cannot be reused (unless the earlier one was rejected).
- Screenshots are re-encoded (no EXIF), max 1600 px, stored privately.
- "Paid by the patient, not yet confirmed" list for admins to follow up.
- Online (Safepay) code stays; it is used only when `PAYMENT_MODE` is set to a Safepay mode.
