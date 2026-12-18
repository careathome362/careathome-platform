# Supplies used in visits (Dec 18, 2026)

Decided by the project owner: supplies a professional uses from their own stock (stitches, dressings,
diapers, gloves...) are a direct deal between the patient and the professional. CareAtHome takes no
commission on them. Migration 056.

## Flow
1. Booking: the patient can tick "I have my own supplies" and add a note. Professionals see it on the request.
2. Offer or accept: the professional may add a rough supplies estimate. The chosen offer's estimate moves to the visit.
3. From the start of the visit until it is paid, the professional lists items used (from the price guide or typed),
   with quantity and price. Items can be marked "agreed in person".
4. The patient approves all items or questions one (with a reason). Tapping "I've paid" approves items still waiting.
5. One bill: visit + items. `payments.amount_minor` stays the visit price (commission base),
   `payments.supplies_minor` holds the items. The receipt lists both.
6. "Received" is refused while items wait for approval or are questioned. The list locks once the patient says they paid.

## Guards
- Admin price guide (Collections → Supplies); items above the usual maximum are flagged to the patient and admin.
- Visits where items cost more than the visit (possible commission dodging) are flagged for the admin.
- Medicines are refused by name; the form says supplies only.
- At most 30 items, Rs 1 to Rs 50,000 each, quantity 1 to 50.
