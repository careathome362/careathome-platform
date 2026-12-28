import { randomUUID } from "node:crypto";
import {
  owner,
  auth,
  clientFor,
  close,
} from "../tests/integration/neon-fixtures.mjs";
import { readDemoManifest } from "./demo-manifest.mjs";
const manifest = readDemoManifest();
if (!manifest) throw new Error("Run npm.cmd run local:seed-accounts first");
const svc = "10000000-0000-4000-8000-000000000001";
// A synthetic spot in Peshawar for seeded check-ins; the seeded visits have no pin, so nothing is flagged.
const demoSpot = { p_lat: 34.0151, p_lng: 71.5249, p_accuracy: 20 };
async function ok(result) {
  if (result.error) throw result.error;
  return result.data;
}
/** One accepted 4-visit care course with its first visit completed, unless the patient already has a course. */
async function seedCourse(patient, provider) {
  const courses = await ok(await patient.client.rpc("course_overview", {}));
  if (Array.isArray(courses) && courses.length) return;
  // A weekday two weeks ahead at 11:00 Karachi time (UTC+5).
  const day = new Date(Date.now() + 14 * 86400000 + 5 * 3600000);
  const first = new Date(day.toISOString().slice(0, 10) + "T11:00:00+05:00");
  const weekday = ((day.getUTCDay() + 6) % 7) + 1;
  const course = await ok(
    await patient.client.rpc("request_course", {
      p_service: svc,
      p_first_start: first.toISOString(),
      p_weekdays: [weekday],
      p_visits: 4,
      p_address: "12 Garden Lane, synthetic demonstration address",
      p_area: "Peshawar",
      p_request_key: randomUUID(),
      p_provider: provider.id,
    }),
  );
  await ok(await provider.client.rpc("accept_course", { p_course: course }));
  const visits = await ok(
    await patient.client
      .from("bookings")
      .select("id")
      .eq("course_id", course)
      .order("starts_at"),
  );
  // Move the first visit to just now so it can be started and completed.
  const now = Date.now();
  await owner.query(
    "update public.bookings set starts_at=$1,ends_at=$2,busy_until=$3 where id=$4",
    [
      new Date(now + 5 * 60000).toISOString(),
      new Date(now + 65 * 60000).toISOString(),
      new Date(now + 95 * 60000).toISOString(),
      visits[0].id,
    ],
  );
  await ok(
    await provider.client.rpc("start_visit", {
      p_booking: visits[0].id,
      ...demoSpot,
    }),
  );
  await ok(
    await provider.client.rpc("complete_visit", {
      ...demoSpot,
      p_booking: visits[0].id,
      p_observations:
        "First visit of the synthetic care course. Demonstration record.",
      p_patient_report: "Patient is comfortable with the weekly plan.",
      p_notes: "Demonstration notes only. No clinical advice is implied.",
      p_mobility: 10,
    }),
  );
  console.log(
    "Seeded a synthetic 4-visit care course with one visit completed.",
  );
}
async function login(role) {
  const data = await auth.api.signInEmail({
    body: {
      email: role + "@careathome.test",
      password: manifest.passwords[role],
    },
  });
  return { client: clientFor(data.user.id), id: data.user.id };
}
const syntheticPdf = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
);
/**
 * Gives the demo professional a complete synthetic verification checklist (documents accepted,
 * registration checked) so approval and bookings work after migration 026; skipped once complete.
 */
async function seedVerification(provider, admin) {
  const items = await ok(
    await provider.client.rpc("verification_checklist", {
      p_provider: provider.id,
    }),
  );
  const open = items.filter(
    (i) => !["Accepted", "Expiring soon"].includes(i.status),
  );
  const registration = await ok(
    await provider.client.rpc("my_registration", {}),
  );
  const checked =
    registration.length &&
    registration[0].number_checked &&
    registration[0].cnic_checked;
  if (!open.length && checked) return;
  if (!registration.length)
    await ok(
      await provider.client.rpc("save_registration", {
        p_cnic: "00000-0000001-1",
        p_number: "PNMC-SYNTHETIC-001",
      }),
    );
  const day = (days) =>
    new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  for (const item of open) {
    const path = provider.id + "/" + randomUUID() + ".pdf";
    await ok(
      await provider.client.storage
        .from("credentials")
        .upload(path, syntheticPdf, { contentType: "application/pdf" }),
    );
    const id = await ok(
      await provider.client.rpc("register_document", {
        p_path: path,
        p_kind: item.kind,
        p_expiry: ["pnmc_licence", "cnic_front", "cnic_back"].includes(
          item.kind,
        )
          ? day(730)
          : null,
        p_issued: item.kind === "police_certificate" ? day(-30) : null,
        p_label: "Synthetic document · Demo only",
      }),
    );
    await ok(
      await admin.client.rpc("review_document", {
        p_credential: id,
        p_accept: true,
        p_note: null,
      }),
    );
  }
  for (const item of ["number", "cnic"])
    await ok(
      await admin.client.rpc("check_registration", {
        p_provider: provider.id,
        p_item: item,
        p_checked: true,
      }),
    );
  console.log(
    "Gave the demo professional a complete synthetic verification checklist.",
  );
}
/** A confirmed visit starting in about 20 minutes, so check-in and SOS can be shown live; skipped while one exists. */
async function seedVisitSoon(patient, provider) {
  const { rows } = await owner.query(
    "select id from public.bookings where patient_id=$1 and status in ('Confirmed','In Progress') and starts_at between now()-interval '1 hour' and now()+interval '2 hours'",
    [patient.id],
  );
  if (rows.length) return;
  const id = await ok(
    await patient.client.rpc("request_booking", {
      p_service: svc,
      p_start: new Date(Date.now() + 9 * 86400000).toISOString(),
      p_address: "12 Garden Lane, synthetic demonstration address",
      p_area: "Peshawar",
      p_request_key: randomUUID(),
      p_provider: provider.id,
    }),
  );
  await ok(await provider.client.rpc("accept_booking", { p_booking: id }));
  const now = Date.now();
  await owner.query(
    "update public.bookings set starts_at=$1,ends_at=$2,busy_until=$3 where id=$4",
    [
      new Date(now + 20 * 60000).toISOString(),
      new Date(now + 80 * 60000).toISOString(),
      new Date(now + 110 * 60000).toISOString(),
      id,
    ],
  );
  console.log(
    "Seeded a confirmed visit starting in 20 minutes for the check-in and SOS demo.",
  );
}
try {
  const patient = await login("patient"),
    provider = await login("provider"),
    admin = await login("admin");
  // Every patient and professional keeps an active mobile number (migration 061). Test numbers
  // 0300 0000000–0999 never reach a real phone.
  for (const [who, phone] of [
    [patient, "+923000000002"],
    [provider, "+923000000001"],
  ])
    await owner.query(
      'update public.identity_users set "phoneNumber"=$2,"phoneConsentAt"=coalesce("phoneConsentAt",now()) where id=$1 and "phoneNumber" is null and not exists(select 1 from public.identity_users where "phoneNumber"=$2)',
      [who.id, phone],
    );
  const existing = await ok(
    await patient.client.from("bookings").select("id").limit(1),
  );
  if (existing.length) {
    console.log(
      "Demo care data already present; leaving existing visits unchanged.",
    );
    await seedVerification(provider, admin);
    await seedCourse(patient, provider);
    await seedVisitSoon(patient, provider);
    process.exit(0);
  }
  await ok(
    await patient.client.rpc("update_patient_profile", {
      p_name: "Ayesha · Demo Patient",
      p_address: "12 Garden Lane, synthetic demonstration address",
      p_area: "Peshawar",
    }),
  );
  await ok(
    await provider.client.rpc("save_provider", {
      p_name: "Sara Ahmed · Demo Nurse",
      p_qualifications:
        "Synthetic nursing qualification for demonstration only",
      p_experience: 6,
      p_specialisation: "Home nursing and wellbeing support",
      p_areas: ["Peshawar", "University Town, Peshawar"],
      p_bio:
        "Thoughtful nursing support in familiar surroundings. This is a fictional professional profile for local testing.",
      p_phone: "+920000000000",
      p_services: [svc],
      p_gender: "Female",
    }),
  );
  await owner.query(
    "update public.provider_profiles set demo=true where id=$1",
    [provider.id],
  );
  const path = provider.id + "/" + randomUUID() + ".pdf";
  const pdf = Buffer.from(
    "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
  );
  await ok(
    await provider.client.storage
      .from("credentials")
      .upload(path, pdf, { contentType: "application/pdf" }),
  );
  await ok(
    await provider.client.rpc("register_credential", {
      p_path: path,
      p_expiry: new Date(Date.now() + 365 * 86400000)
        .toISOString()
        .slice(0, 10),
      p_label: "Synthetic registration · Demo only",
    }),
  );
  await seedVerification(provider, admin);
  // Approval needs a verified mobile (migration 059): a test number whose SMS go to the demo inbox.
  await owner.query(
    'update public.identity_users set "phoneNumber"=\'+923000000001\',"phoneVerified"=true where id=$1 and not exists(select 1 from public.identity_users where "phoneNumber"=\'+923000000001\' and "phoneVerified" and id<>$1)',
    [provider.id],
  );
  await ok(
    await admin.client.rpc("verify_provider", {
      p_provider: provider.id,
      p_status: "Verified",
      p_reason: "Synthetic credential reviewed for local demonstration only",
    }),
  );
  const now = Date.now();
  await ok(
    await provider.client.rpc("save_availability", {
      p_id: null,
      p_start: new Date(now - 10 * 86400000).toISOString(),
      p_end: new Date(now + 90 * 86400000).toISOString(),
      p_delete: false,
    }),
  );
  for (let i = 0; i < 5; i++) {
    const start = new Date(now + (i + 3) * 86400000);
    start.setUTCHours(5 + i, 0, 0, 0);
    const id = await ok(
      await patient.client.rpc("request_booking", {
        p_service: svc,
        p_start: start.toISOString(),
        p_address: "12 Garden Lane, synthetic demonstration address",
        p_area: "Peshawar",
        p_request_key: randomUUID(),
      }),
    );
    if (i === 4) continue;
    await ok(
      await admin.client.rpc("assign_booking", {
        p_booking: id,
        p_provider: provider.id,
        p_reason: "Synthetic care visit coordination",
      }),
    );
    await ok(await provider.client.rpc("accept_booking", { p_booking: id }));
    if (i < 3) {
      const past = new Date(now - (7 - i * 2) * 86400000);
      const end = new Date(past.getTime() + 3600000);
      await owner.query(
        "update public.bookings set starts_at=$1,ends_at=$2,busy_until=$3 where id=$4",
        [
          past.toISOString(),
          end.toISOString(),
          new Date(end.getTime() + 1800000).toISOString(),
          id,
        ],
      );
      await ok(
        await provider.client.rpc("start_visit", {
          p_booking: id,
          ...demoSpot,
        }),
      );
      await ok(
        await provider.client.rpc("complete_visit", {
          ...demoSpot,
          p_booking: id,
          p_observations: [
            "Discussed everyday comfort and observed participation in the planned session. Synthetic demonstration record.",
            "Completed the planned home support session. Patient participated in a short supervised activity. Synthetic record.",
            "Reviewed the patient’s experience of the previous visit and documented today’s session. Synthetic record.",
          ][i],
          p_patient_report: [
            "Patient reports feeling more comfortable discussing care needs.",
            "Patient reports enjoying time spent moving around the living room.",
            "Patient reports feeling supported and would like to continue visits.",
          ][i],
          p_notes:
            "Demonstration notes only. No clinical advice or diagnosis is implied.",
          p_mobility: [10, 15, 20][i],
        }),
      );
      await ok(
        await patient.client.rpc("simulate_payment", {
          p_booking: id,
          p_outcome: "Paid",
        }),
      );
      if (i === 2)
        await ok(
          await patient.client.rpc("submit_review", {
            p_booking: id,
            p_rating: 5,
            p_comment:
              "Synthetic demonstration feedback: thoughtful and punctual support.",
          }),
        );
    }
  }
  await ok(
    await patient.client.rpc("create_support", {
      p_booking: null,
      p_subject: "Getting ready for my next visit",
      p_message:
        "Synthetic question: where can I find the details for my confirmed visit?",
    }),
  );
  console.log(
    "Seeded 5 synthetic visits, 3 completed records, 3 simulated payments, a verified demo professional and a support request.",
  );
  await seedCourse(patient, provider);
  await seedVisitSoon(patient, provider);
} finally {
  await close();
}
