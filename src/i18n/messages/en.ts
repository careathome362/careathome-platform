/**
 * English source lines. Every key must also exist in `ur.ts` with the same {placeholders}.
 * Prefixes: `db.` = English written by the database or actions, matched by wording when shown;
 * `status:` = stored status names; `kind:` = document names inside database text; `who:` = default
 * names the database uses.
 */
export const en = {
  // Language switch
  "language.switch": "Read CareAtHome in Urdu",

  // Site chrome
  "chrome.skip": "Skip to content",
  "chrome.mainNav": "Main navigation",
  "chrome.services": "Our services",
  "chrome.find": "Find a professional",
  "chrome.how": "How it works",
  "chrome.join": "Join as a nurse",
  "join.eyebrow": "For nurses and physiotherapists",
  "join.line1": "Give care at home.",
  "join.line2": "Register with CareAtHome.",
  "join.nurse": "Register as a nurse",
  "join.physio": "Register as a physiotherapist",
  "join.step1Title": "Create your account",
  "join.step1Text":
    "Choose nurse or physiotherapist and confirm your email with a code.",
  "join.step2Title": "Complete your professional profile",
  "join.step2Text":
    "Add your qualifications, experience, areas you cover, services and phone number.",
  "join.step3Title": "Upload your documents",
  "join.step3Text":
    "Your CNIC, PNMC or council registration and certificates. An administrator checks each one.",
  "join.step4Title": "Get verified and receive visits",
  "join.step4Text":
    "Once approved, set your working hours and accept visit requests from patients near you.",
  "join.titleNurse": "Register as a nurse",
  "join.titlePhysio": "Register as a physiotherapist",
  "join.registerText":
    "Create your professional account. Next you complete your profile and upload your documents for verification.",
  "join.loginLink": "Nurse or physiotherapist? Register here",
  "chrome.space": "My care space",
  "chrome.tagline": "Thoughtful care. Familiar surroundings.",
  "chrome.footer": "Footer",
  "chrome.help": "Help and questions",
  "chrome.privacy": "Privacy notice",
  "chrome.demo": "Demonstration · Synthetic data only",
  "chrome.notEmergency": "Not an emergency service",

  // Stored statuses as people see them
  "status:Requested": "Requested",
  "status:Pending": "Pending",
  "status:Pending review": "Pending review",
  "status:Pending Assignment": "Finding a professional",
  "status:Finding a professional": "Finding a professional",
  "status:Finding a new professional": "Finding a new professional",
  "status:Reassignment Required": "Finding a new professional",
  "status:Confirmed": "Confirmed",
  "status:In Progress": "In Progress",
  "status:Completed": "Completed",
  "status:Cancelled": "Cancelled",
  "status:Not Started": "Not Started",
  "status:Verified": "Verified",
  "status:Rejected": "Rejected",
  "status:Suspended": "Suspended",
  "status:Resubmission Required": "Resubmission Required",
  "status:Missing": "Missing",
  "status:Waiting for review": "Waiting for review",
  "status:Accepted": "Accepted",
  "status:Needs a new copy": "Needs a new copy",
  "status:Expiring soon": "Expiring soon",
  "status:Expired": "Expired",
  "status:Open": "Open",
  "status:In review": "In review",
  "status:Resolved": "Resolved",
  "status:Dismissed": "Dismissed",
  "status:Paid": "Paid",
  "status:Failed": "Failed",
  "status:Refunded": "Refunded",
  "status:Not simulated": "Not paid yet",
  "status:This session": "This session",

  // Document names and default names inside database text
  "kind:CNIC (front)": "CNIC (front)",
  "kind:CNIC (back)": "CNIC (back)",
  "kind:police certificate": "police certificate",
  "kind:PNMC licence": "PNMC licence",
  "kind:degree": "degree",
  "kind:AHPC registration certificate": "AHPC registration certificate",
  "kind:document": "document",
  "who:your professional": "your professional",
  "who:Your professional": "Your professional",
  "who:A professional": "A professional",

  // Notifications written by the database (patients and professionals)
  "db.reminder": "Upcoming home visit",
  "db.visitUpdate": "Visit update: {status}",
  "db.assignmentChanged": "Your visit assignment changed",
  "db.newRequest": "New visit request: respond by {date}",
  "db.requestSent": "Request sent to {name}",
  "db.visitConfirmed": "Your visit is confirmed",
  "db.visitConfirmedPro": "Visit confirmed",
  "db.declinedVisit": "{name} couldn't take this visit",
  "db.noReply": "No reply yet: your care team is finding a professional",
  "db.requestExpired": "A visit request expired without a reply",
  "db.newCourseRequest":
    "New care course request: {visits} visits, respond by {date}",
  "db.courseReceived":
    "Care course request received: your care team will find a professional",
  "db.courseSent": "Care course request sent to {name}",
  "db.courseConfirmed": "Your care course is confirmed",
  "db.courseConfirmedPro": "Care course confirmed",
  "db.courseDeclined": "{name} couldn't take this care course",
  "db.courseNoReply":
    "No reply yet: your care team is finding a professional for your care course",
  "db.courseExpired": "A care course request expired without a reply",
  "db.courseCancelled": "Care course cancelled",
  "db.courseReleased": "Your care course needs a new professional",
  "db.newMessage": "New message from {name}",
  "db.reportReceived": "We received your report",
  "db.reportUpdate": "Update on your report: {status}",
  "db.applicationUpdate": "Application update: {status}",
  "db.sosSent": "SOS alert sent to the care team",
  "db.newCopy": "Please upload a new copy of your {item}: {note}",
  "db.expiresSoon":
    "Your {item} expires on {date}. Upload a new one to keep receiving new visits.",
  "db.expired":
    "Your {item} has expired. Upload a new one to receive new visits again.",
  "db.newChecklist":
    "New verification checklist: upload your CNIC, police certificate and licence documents to keep receiving new visits",
  "db.bodyVisit": "Open your workspace for the latest visit information.",
  "db.bodyCourse":
    "Open your workspace for the latest care course information.",
  "db.bodyChat": "Open the chat to reply.",

  // Errors the app shows from the database
  "db.err.notPermitted": "Not permitted",
  "db.err.providerIneligible":
    "Provider is ineligible or unavailable for this visit",
  "db.err.startWindow":
    "Visit can start within 30 minutes of its scheduled time",
  "db.err.newTimeUnavailable": "Provider unavailable at the new time",
  "db.err.cutoff": "Cancellation cutoff reached. Contact support.",
  "db.err.reassignBeforeTimeOff":
    "Reassign confirmed visits before adding time off",
  "db.err.reassignFirst": "Reassign or cancel associated visits first",
  "db.err.professionalUnavailable": "Professional unavailable",
  "db.err.tooSoon": "Visit too soon for a decision",
  "db.err.requestClosed": "Request is no longer open",
  "db.err.noLongerAvailable": "You are no longer available for this visit",
  "db.err.alreadyDeclined": "This professional already declined this visit",
  "db.err.reasonRequired": "Reason is required",
  "db.err.weekdays": "Choose 1 to 3 weekdays",
  "db.err.visits": "Choose 2 to 12 visits",
  "db.err.startDay": "Start on one of the chosen weekdays",
  "db.err.courseWindow": "Choose a course within 180 days",
  "db.err.useCourseActions": "Use the course actions for this visit",
  "db.err.rescheduleCourse":
    "Reschedule course visits after the professional accepts",
  "db.err.concernText":
    "Choose a category and describe the concern in 10 to 2,000 characters",
  "db.err.concernLimit": "You can report at most 5 concerns a day",
  "db.err.concernScope":
    "You can only report visits, courses or chats you are part of",
  "db.err.gender": "This professional does not match the requested gender",
  "db.err.genderChoice":
    "Choose a female or male professional, or no preference",
  "db.err.location": "Location must be a valid position",
  "db.err.sosWindow":
    "SOS is available from 1 hour before to 2 hours after the visit",
  "db.err.contactLimit": "Add up to 2 emergency contacts",
  "db.err.contactDetails": "Check the emergency contact details",
  "db.err.documentType": "Choose the document type",
  "db.err.expiryDate": "Enter the expiry date printed on the document",
  "db.err.policeDate":
    "A police certificate must be issued within the last 12 months",
  "db.err.cnic": "Enter a 13-digit CNIC number",
  "db.err.registration": "Enter your council registration number",
  "db.err.cnicTaken": "This CNIC is already registered to another professional",
  "db.err.generic":
    "Unable to save. Check the fields, your access, and the current visit status. An overlapping time or duplicate entry may already exist.",

  // Home page
  "home.eyebrow": "PERSONAL CARE. IN YOUR OWN SPACE.",
  "home.heroLine1": "A little closer to",
  "home.heroLine2": "feeling",
  "home.heroEm": "better.",
  "home.heroText":
    "Qualified nurses and physiotherapists come to your home in Peshawar. Book online in about two minutes, then follow every visit, note and payment in one place.",
  "home.findCare": "Find your care",
  "home.meetTeam": "Meet your care team",
  "home.trustTitle": "Care begins with trust",
  "home.trustText": "Reviewed credentials. Clear prices. Your choice.",
  "home.footNursing": "01 / NURSING",
  "home.footPhysio": "02 / PHYSIOTHERAPY",
  "home.heroAlt":
    "Illustration of a care professional talking with an older woman in a peaceful home",
  "home.photoTag": "A familiar place. A fresh start.",
  "home.noteTitle": "Good care feels like being heard.",
  "home.noteText": "Support shaped around your everyday life.",
  "home.disclosure": "AI-generated illustration · Fictional people",
  "home.stripVerified": "Verified care professionals",
  "home.stripRoutine": "Visits that fit your routine",
  "home.stripOnePlace": "Your care, in one place",
  "home.servicesEyebrow": "THE RIGHT SUPPORT, AT HOME",
  "home.servicesLine1": "Small steps.",
  "home.servicesLine2": "Meaningful progress.",
  "home.servicesText":
    "From everyday nursing support to getting moving again, find care that meets you where you are.",
  "home.exploreAll": "Explore all services",
  "home.nursingLine1": "Nursing, with",
  "home.nursingLine2": "a human touch.",
  "home.nursingText":
    "Professional support for your nursing needs, with comfort and dignity at the centre.",
  "home.exploreNursing": "Explore home nursing",
  "home.physioLine1": "Move towards",
  "home.physioLine2": "your everyday.",
  "home.physioText":
    "Personal physiotherapy and documented progress, one considered visit at a time.",
  "home.explorePhysio": "Explore physiotherapy",
  "home.howEyebrow": "LESS TO ARRANGE. MORE PEACE OF MIND.",
  "home.howLine1": "We make room",
  "home.howLine2": "for your recovery.",
  "home.start": "Start your care journey",
  "home.step1Title": "Tell us what you need",
  "home.step1Text": "Choose your service, preferred time, and home address.",
  "home.step2Title": "We coordinate your visit",
  "home.step2Text":
    "Your care team checks availability and assigns a verified professional. Track confirmation in your workspace.",
  "home.step3Title": "Keep your care connected",
  "home.step3Text":
    "Follow visit notes, review your reports, and share only when you choose.",
  "home.ctaEyebrow": "YOUR NEXT CHAPTER STARTS HERE",
  "home.ctaLine1": "Care that comes to you.",
  "home.ctaLine2": "Confidence that stays.",
  "home.ctaLink": "Let’s find your care",

  // Shared
  "common.minutes": "{minutes} minutes",
  "common.nursing": "Home nursing",
  "common.physio": "Physiotherapy",
  "common.helpSupport": "Help & support",

  // Services page
  "services.title": "Our services",
  "services.eyebrow": "CARE THAT FITS YOUR EVERYDAY",
  "services.heading": "A little support, at home.",
  "services.intro":
    "Review the visit details before making a request. All prices are synthetic demonstration values.",
  "services.categories": "Service categories",
  "services.all": "All care",
  "services.unavailableTitle": "Local catalogue is unavailable",
  "services.unavailableText":
    "Start the local Supabase services and apply the migrations and synthetic seed data to explore care.",
  "services.emptyTitle": "No services in this category yet",
  "services.emptyText":
    "Try another category or return once an administrator adds a service.",
  "services.request": "Request this visit",
  "services.notice":
    "A request is not a confirmed appointment. Provider assignment and eligibility must be checked before confirmation.",

  // Safety notice
  "safety.label": "Safety notice",
  "safety.platform":
    "CareAtHome is a booking and connection platform, not a medical or emergency service.",
  "safety.limits":
    "It does not diagnose, prescribe or guarantee results, and ratings describe patients' experiences rather than medical quality.",
  "safety.emergency":
    "In an emergency, call Rescue 1122 or go to the nearest hospital.",

  // Help page
  "help.eyebrow": "HELP AND QUESTIONS",
  "help.heading": "Answers, in plain words.",
  "help.intro":
    "Common questions about booking, verification and your privacy.",
  "help.faq": "Frequently asked questions",
  "help.q1": "How do I book a home visit?",
  "help.a1":
    "Create a patient account, then choose {book}. Pick the care service, the date, time and area, and either choose a professional who is free at that time or let the care team choose.",
  "help.bookLabel": "Book a home visit",
  "help.q2": "When is my visit confirmed?",
  "help.a2":
    "Only when the professional accepts it. Until then the visit shows as Pending with a respond-by time, and you are notified as soon as they answer. Book at least 13 hours ahead so they have time to respond.",
  "help.q3": "What happens if the professional declines or doesn't reply?",
  "help.a3":
    "Your request goes back to the care team, who can offer it to another professional. You can also choose someone else yourself from the visit page. Nothing is confirmed until a professional accepts.",
  "help.q4": "How are professionals checked?",
  "help.a4":
    "Nurses and physiotherapists submit their CNIC, a recent police character certificate, their PNMC or AHPC registration and their documents. The care team reviews each one and checks the registration number on the council's register before they appear in search, and expiring documents must be renewed. Only professionals marked Verified can be found or booked.",
  "help.q5": "Can I cancel or change a visit?",
  "help.a5":
    "Yes, from the visit page, up to the cancellation cutoff shown when you book (24 hours before the visit by default). After that, contact the care team through Help & support.",
  "help.q6": "Who can see my address and care details?",
  "help.a6":
    "You, the professional who accepted your visit, and administrators who need them for support. Read the {privacy} for details.",
  "help.privacyLink": "privacy notice",
  "help.q7": "Do I pay through the app?",
  "help.a7":
    "Not in this demonstration. Payments are simulated and no real money is collected.",
  "help.contactTitle": "Contact the care team",
  "help.contactText":
    "Signed in? Open {support} in your workspace to send a message about a visit or your account. The inbox is not monitored for emergencies.",
  "help.newText": "New to CareAtHome? {create} to get started.",
  "help.createLink": "Create an account",

  // Privacy page
  "privacy.eyebrow": "PRIVACY NOTICE",
  "privacy.heading": "Your information, handled with care.",
  "privacy.intro": "What CareAtHome collects, why, and who can see it.",
  "privacy.demoTitle": "This is a demonstration",
  "privacy.demoText":
    "CareAtHome is a final-year project demonstration that uses synthetic (made-up) data. Do not enter real patient names, addresses, health information or identity documents.",
  "privacy.collectTitle": "What we collect",
  "privacy.collectEveryone":
    "Everyone: name, email address, role and sign-in security records.",
  "privacy.collectPatients":
    "Patients: visit address and area, bookings, visit records and reviews.",
  "privacy.collectPros":
    "Professionals: profession, qualifications, experience, service areas, contact number, availability, CNIC number and photos, police character certificate, council registration number and licence or degree documents.",
  "privacy.whyTitle": "Why we use it",
  "privacy.whyText":
    "To arrange home visits, let professionals decide on requests, review professional credentials, keep visit records and provide support. We do not sell data or use it for advertising.",
  "privacy.whoTitle": "Who can see it",
  "privacy.whoText":
    "You see your own information. A professional sees a patient's address, full name and visit history only after accepting that visit. Credential documents, CNIC and registration numbers are visible only to the professional who provided them and to administrators, and every administrator view of registration details is recorded. Patients see only that a professional's ID, police certificate and licence were checked. Administrators see what they need for verification, support and disputes, and their actions are recorded.",
  "privacy.locationTitle": "Location",
  "privacy.locationText":
    "CareAtHome reads a phone's location only at these moments: when a professional starts or finishes a visit, when someone sends an SOS, and when a patient taps “Use my current location”. There is no tracking in between. Administrators and the professional see the start and finish positions; patients see only the times. A patient's saved home location can be removed at any time from their profile, and changing the usual address removes it automatically.",
  "privacy.protectTitle": "How it is protected",
  "privacy.protectText":
    "Connections use HTTPS. Passwords are stored as one-way hashes, new email sign-ins are confirmed with an email code, Google and fingerprint sign-ins are checked by Google or your device, and access rules are enforced inside the database. Credential files are stored privately and opened through short-lived links.",
  "privacy.keepTitle": "Keeping and removing data",
  "privacy.keepText":
    "You can close your account from Settings & security, which disables sign-in and signs out your devices. Visit, care and audit records are kept for the project's record-keeping rules; exact retention periods must be agreed before any real patient data is used.",
  "privacy.questionsTitle": "Questions",
  "privacy.questionsText":
    "Contact the care team through {support} after signing in, or read the {help}.",
  "privacy.helpLink": "help page",

  // Professional labels
  "pro.femaleNurse": "Female nurse",
  "pro.maleNurse": "Male nurse",
  "pro.nurse": "Nurse",
  "pro.femalePhysio": "Female physiotherapist",
  "pro.malePhysio": "Male physiotherapist",
  "pro.physio": "Physiotherapist",
  "pro.checkedNurse": "ID, police certificate and PNMC licence checked",
  "pro.checkedPhysio":
    "ID, police certificate, degree and AHPC registration checked",
  "pro.experience": "{years} years’ experience",
  "pro.ratingOne": "{rating} ({count} review)",
  "pro.ratingMany": "{rating} ({count} reviews)",
  "pro.noReviews": "No reviews yet",
  "pro.newHere": "New on CareAtHome",
  "gender.none": "No preference",
  "gender.female": "Female professional",
  "gender.male": "Male professional",
  "gender.label": "Professional’s gender",

  // Find a professional
  "find.eyebrow": "EXPERTISE, WITH A HUMAN TOUCH",
  "find.heading": "Find your kind of care.",
  "find.intro":
    "Explore reviewed professionals, their approach, and the places they serve. Your care team confirms availability before a visit is booked.",
  "find.serviceType": "Service type",
  "find.allServices": "All care services",
  "find.profession": "Care profession",
  "find.allPros": "All professionals",
  "find.nursing": "Nursing",
  "find.area": "Service area",
  "find.areaExample": "e.g. Peshawar",
  "find.specialisation": "Specialisation",
  "find.specialisationExample": "e.g. Mobility",
  "find.availableAt": "Available at · {timezone}",
  "find.maxPrice": "Maximum price, {currency}",
  "find.anyPrice": "Any price",
  "find.minRating": "Minimum rating",
  "find.anyRating": "Any rating",
  "find.stars": "{stars} stars and above",
  "find.experience": "Experience",
  "find.anyExperience": "Any experience",
  "find.years": "{years}+ years",
  "find.submit": "Find professionals",
  "find.clear": "Clear filters",
  "find.invalid":
    "Check your filters: use a valid date, a price between 0 and 1,000,000, and the available service, profession and rating options.",
  "find.countOne": "{count} verified professional matches your search.",
  "find.countMany": "{count} verified professionals match your search.",
  "find.unavailable":
    "The directory is temporarily unavailable. Please try again shortly. Your filters are preserved.",
  "find.verified": "Verified profile",
  "find.qualifications": "Qualifications & services",
  "find.min": "{minutes} min",
  "find.demo": "Synthetic demonstration profile",
  "find.request": "Request this professional",
  "find.emptyTitle": "Let’s widen the search",
  "find.emptyText":
    "No verified professionals match these filters yet. Try another area or check back after your care team reviews new applications.",
  "find.reset": "Reset filters",

  // Sign in and registration
  "auth.eyebrow": "YOUR CARE, CONNECTED",
  "auth.line1": "A little support.",
  "auth.line2": "A familiar place.",
  "auth.intro":
    "Plan home visits and keep your care journey together, one step at a time.",
  "auth.demo": "CareAtHome demonstration",
  "auth.synthetic": "Synthetic accounts only",
  "auth.welcome": "WELCOME TO CAREATHOME",
  "auth.recoverTitle": "Reset your password",
  "auth.loginTitle": "Good to see you again",
  "auth.registerText": "Create a patient account or apply as a care provider.",
  "auth.recoverText":
    "This demonstration saves recovery links in a private test inbox; it does not send email.",
  "auth.loginText": "Sign in to your personal care workspace.",
  "auth.notConfigured":
    "Authentication is not configured. Follow the setup guide before signing in.",
  "auth.fullName": "Full name",
  "auth.accountType": "Account type",
  "auth.patientOption": "Patient — arrange home care",
  "auth.providerOption": "Provider — apply to offer care",
  "auth.profession": "Provider profession",
  "auth.professionHint": "Only used for provider applications.",
  "auth.email": "Email address",
  "auth.password": "Password",
  "auth.passwordHint": "At least 12 characters.",
  "auth.privacyConsent":
    "I have read the {privacy} and will use made-up details only.",
  "auth.create": "Create account",
  "auth.sendRecovery": "Send recovery link",
  "auth.signIn": "Sign in",
  "auth.backToSignIn": "Back to sign in",
  "auth.forgot": "Forgot password?",
  "auth.codeEyebrow": "ONE MORE STEP TO YOUR CARE",
  "auth.codeTitle": "Verify it’s you.",
  "auth.codeText":
    "We’ll send a code to {email}. Your care workspace stays locked until you verify.",
  "auth.otherAccount": "Use a different account",
  "auth.recoveryEyebrow": "ACCOUNT RECOVERY",
  "auth.recoveryTitle": "A secure way back.",
  "auth.recoveryIntro": "Verify your email to choose a new password.",
  "auth.securityEyebrow": "ACCOUNT SECURITY",
  "auth.changePasswordTitle": "Change your password.",
  "auth.newEmailTitle": "Verify your new email.",
  "auth.newEmailText":
    "Your current login stays active until you confirm. Confirmation signs out every session.",
  "auth.verifyTitle": "Verify it’s you",
  "auth.verifyText": "Enter the current code from your authenticator app.",
  "auth.authenticatorCode": "Authenticator code",
  "auth.verifyContinue": "Verify and continue",
  "auth.useRecovery": "Use a recovery code",
  "auth.recoveryOnce": "Each saved recovery code can be used once.",
  "auth.recoveryCode": "Recovery code",
  "auth.continueRecovery": "Continue with recovery code",

  // Email codes and passwords
  "otp.verifyFailed": "Unable to verify. Please try again.",
  "otp.verifyOffline": "Unable to verify. Check your connection and try again.",
  "otp.remember": "Remember this private device for 30 days",
  "otp.rememberHint":
    "Leave this unchecked on a shared device. Security changes still require a fresh code.",
  "otp.verifying": "Verifying your code and opening your care workspace…",
  "otp.opening": "Opening your care workspace…",
  "otp.resetSecurely": "Reset password securely",
  "otp.resetHint":
    "Resetting your password signs out existing sessions and remembered devices. Your authenticator remains required if enabled.",
  "otp.detailsChanged": "Details changed. Request a new code for this action.",
  "otp.sendFailed": "Unable to send a code. Check your connection and retry.",
  "otp.heading": "Email verification",
  "otp.autoHint":
    "We send your sign-in code automatically. Enter it within five minutes. You can request another when it expires.",
  "otp.manualHint":
    "Request a code after entering the details above. It expires in five minutes and approves this action once.",
  "otp.sending": "Sending…",
  "otp.expiresIn": "Code expires in {time}",
  "otp.resendIn": "Resend in {seconds}s",
  "otp.sendNew": "Send a new code",
  "otp.send": "Send verification code",
  "otp.expired": "Your code has expired. Request a new code to continue.",
  "otp.codeLabel": "Six-digit email code",
  "otp.codeHelp": "Check your inbox and spam folder. Never share this code.",
  "sec.currentPassword": "Current password",
  "sec.newPassword": "New password",
  "sec.confirmPassword": "Confirm new password",
  "sec.show": "Show {label}",
  "sec.hide": "Hide {label}",
  "sec.verifying": "Verifying…",
  "sec.changePassword": "Change password and sign out",
  "sec.passwordHint":
    "Use 12–128 characters. A long, unique passphrase is easier to remember. Changing your password signs out all sessions.",
  "sec.deliveryNotice":
    "Account email delivery is in demonstration mode. Real email changes and invitations need a configured sender; synthetic .test messages go only to the private test inbox.",
  "common.saving": "Saving…",

  // Sign-in code email
  "email.codeSubject": "Your CareAtHome security code",
  "email.codeText":
    "Your verification code is: {code}\n\nAction: {action}\nThis code expires in five minutes and works once. A newer code replaces the previous code for this action.",
  "email.footer":
    "CareAtHome account security. Never share verification codes.",
  "email.continue": "Continue securely",
  "email.warning":
    "Never share your code or password. If you did not request this action, do not approve it.",
  "email.devFooter":
    "CareAtHome · Synthetic demonstration. Never share your password or verification links.",
  "email.action.login": "sign in",
  "email.action.recover": "password reset",
  "email.action.password": "password change",
  "email.action.email": "email change",
  "email.action.other": "account security",

  // Account action messages
  "db.msg.notConfigured": "Application services are not configured yet.",
  "db.msg.registrationFailed":
    "Registration could not be completed. If this email already has a CareAtHome account, sign in instead or use a different email.",
  "db.msg.validCredentials": "Enter a valid email address and password.",
  "db.msg.signInFailed":
    "Unable to sign in with those details. Please try again.",
  "db.msg.sixDigit": "Enter a six-digit code.",
  "db.msg.recoveryCode": "Enter a recovery code.",
  "db.msg.recoveryRejected": "Recovery code was not accepted.",
  "db.msg.codeRejected": "The code was not accepted. Try again.",
  "db.msg.passwordLength": "Use at least 12 characters.",
  "db.msg.selectProfession": "Select your profession.",
  "db.msg.signInAgain": "Sign in again to continue.",
  "db.msg.verificationFailed":
    "Unable to complete verification. Please try again.",
  "db.msg.codeSent":
    "Your sign-in code has been sent. Check your inbox and enter the code below. If needed, check Spam.",
  "db.msg.emailVerified": "Your email was verified for a new sign-in.",
  "db.msg.matchingPasswords": "Enter matching new passwords.",
  "db.msg.badCode": "Code is incorrect, expired or already used.",
  "db.msg.passwordReset":
    "Your password was reset. Existing sessions and remembered devices were signed out. Authenticator protection remains enabled if previously configured.",
  "db.msg.emailNotConfigured":
    "Email sending is not configured. Contact your administrator.",
  "db.msg.cooldown": "Wait 60 seconds before requesting another code.",
  "db.msg.tooMany": "Too many requests. Please try again later.",
  "db.msg.newPasswordLength": "Use 12 to 128 characters for your new password",
  "db.msg.passwordsDiffer": "The new passwords do not match",
  "db.msg.samePassword":
    "Choose a password different from your current password",
  "db.msg.passwordChanged":
    "Your password changed. All previous sessions and remembered devices were signed out.",
  "db.msg.passwordChangedSignIn":
    "Password changed. Sign in with your new password. All previous sessions were signed out.",
  "db.msg.confirmClose": "Confirm that you want to close your account.",
  "db.msg.accountClosed":
    "Your account was closed and sessions were signed out. Existing records remain subject to retention requirements.",
  "db.msg.activeBookings":
    "Resolve active bookings before closing your account",
  "db.msg.validNewEmail": "Enter a valid new email address",
  "db.msg.sessionsSignedOut": "Other selected sessions have been signed out.",
  "db.msg.invalidSession": "Invalid session",
  "db.msg.badLink": "Link is invalid, expired or already used",
  "db.msg.emailChanged":
    "Email verified and changed. Sign in with your new email address.",

  // Install banner
  "install.later": "You can install later using your browser menu.",
  "install.retry": "Use your browser menu to install, or try again later.",
  "install.label": "App installation",
  "install.open": "Install CareAtHome",
  "install.dismiss": "Dismiss installation reminder",
  "install.title": "Your care, one tap away",
  "install.text":
    "Add {app} to your home screen for easy access to visits and your care team.",
  "install.opening": "Opening installer…",
  "install.install": "Install app",
  "install.ios1": "Open this website in {safari}.",
  "install.ios2": "Tap {share}, then {add}.",
  "install.ios3": "Keep {webapp} on if shown, then tap {addButton}.",
  "install.android":
    "Open your browser menu and choose {install} or {home}. If unavailable, try Chrome on Android or Safari on iPhone.",
  "install.internet":
    "Internet is needed for care features. Updates arrive through this same app—no reinstall needed.",
  "install.notNow": "Not now",
  "install.updateLabel": "Application update",
  "install.updateTitle": "A CareAtHome update is ready.",
  "install.updateText":
    "Save your work before refreshing. Unsaved entries will be lost.",
  "install.refresh": "Refresh to update",

  // Appearance settings
  "look.saved": "Preferences saved on this device.",
  "look.notSaved":
    "Applied for this visit. Your browser has blocked saving preferences.",
  "look.intro":
    "Make your care space comfortable. Changes apply immediately on this browser, including the installed app.",
  "look.theme": "Colour theme",
  "look.light": "Light",
  "look.dark": "Dark",
  "look.system": "System",
  "look.systemHint": "System follows your device’s light or dark setting.",
  "look.larger": "Larger text",
  "look.largerHint": "More readable descriptions, navigation and form labels.",
  "look.private":
    "Your preference is private to this browser, not your account.",
  "look.open": "Appearance settings",
  "look.button": "Appearance",
  "look.eyebrow": "MADE FOR YOUR COMFORT",
  "look.title": "Your view. Your choice.",
  "look.close": "Close appearance settings",
  "look.done": "Done",

  // Site title
  "meta.title": "CareAtHome | A little closer to feeling better",
  "meta.description":
    "Thoughtful home nursing and physiotherapy, with your care journey in one place. Demonstration.",

  // Workspace
  "nav.overview": "Overview",
  "nav.bookings": "Visits & bookings",
  "nav.courses": "Care courses",
  "nav.messages": "Messages",
  "nav.concerns": "Concerns",
  "nav.schedule": "My availability",
  "nav.records": "Care timeline",
  "nav.reports": "Reports & sharing",
  "nav.providers": "Care professionals",
  "nav.users": "People & access",
  "nav.services": "Service catalogue",
  "nav.payments": "Payments",
  "nav.reviews": "Reviews",
  "nav.support": "Help & support",
  "nav.notifications": "Notifications",
  "nav.profile": "My profile",
  "nav.settings": "Settings & security",
  "nav.audit": "Audit activity",
  "shell.closeNav": "Close navigation",
  "shell.closeMenu": "Close menu",
  "shell.operations": "OPERATIONS",
  "shell.proSpace": "PROFESSIONAL SPACE",
  "shell.careSpace": "YOUR CARE SPACE",
  "shell.nav": "Workspace navigation",
  "shell.support": "A little support goes a long way.",
  "shell.talk": "Talk to your care team",
  "shell.signOut": "Sign out",
  "shell.openNav": "Open navigation",
  "shell.workspace": "My workspace",
  "shell.unread": "Notifications, {count} unread",
  "shell.footer": "CareAtHome · Care, thoughtfully connected.",
  "shell.private": "Private workspace · Synthetic data",

  // Visit cards
  "card.visit": "Home care visit",
  "card.noReply": "No reply yet. Your care team is finding a professional.",
  "card.waiting": "Waiting for {name} to respond",
  "card.waitingDefault": "Waiting for the professional to respond",
  "card.assigned": "Professional assigned",
  "card.cancelled": "This visit has been cancelled",
  "card.finding": "Your care team is finding a professional",
  "card.view": "View visit",
  "common.getStarted": "Get started",

  // Dashboard home
  "dash.totalBookings": "Total bookings",
  "dash.upcoming": "Upcoming visits",
  "dash.across": "Across the care workspace",
  "dash.confirmedTeam": "Confirmed with your care team",
  "dash.completed": "Completed visits",
  "dash.stepForward": "Every visit, a step forward",
  "dash.needsCoordination": "Needs coordination",
  "dash.awaiting": "Awaiting confirmation",
  "dash.coordinating": "Your team is coordinating care",
  "dash.activeServices": "Active services",
  "dash.careRecords": "Care records",
  "dash.inCatalogue": "Available in the catalogue",
  "dash.documented": "Documented and kept together",
  "dash.eyebrowAdmin": "CARE OPERATIONS",
  "dash.eyebrowPatient": "A LITTLE SUPPORT, EVERY STEP",
  "dash.eyebrowPro": "YOUR PROFESSIONAL WORKSPACE",
  "dash.hello": "Hello, {name}.",
  "dash.introAdmin":
    "A clear view of your care service, and what needs attention.",
  "dash.introPatient": "Here’s where your care journey stands today.",
  "dash.introPro":
    "Make space for thoughtful care. Your visits and records start here.",
  "dash.reviewWaiting": "Review professionals ({count} waiting)",
  "dash.review": "Review professionals",
  "dash.availability": "Manage availability",
  "dash.loadError": "We couldn’t load your visits. Refresh to try again.",
  "dash.registered": "Registered people",
  "dash.verified": "Verified professionals",
  "dash.cancelled": "Cancelled visits",
  "dash.openSupport": "Open support conversations",
  "dash.liveCount": "Live database count",
  "dash.pace": "CARE, AT YOUR PACE",
  "dash.bannerAdmin": "Good care starts with good coordination.",
  "dash.bannerPatient": "Your wellbeing deserves a little room.",
  "dash.bannerPro": "Your expertise. Their familiar surroundings.",
  "dash.bannerAdminText":
    "Review new requests, verify credentials, and keep every visit moving.",
  "dash.bannerText":
    "Visits, notes, and the people supporting you — all thoughtfully connected in one place.",
  "dash.requests": "Requests for you",
  "dash.requestsText": "Accept or decline before the respond-by time.",
  "dash.seeAll": "See all {count} requests",
  "dash.needingAttention": "Requests needing attention",
  "dash.nextVisits": "Your next visits",
  "dash.emptyPatient": "Your next chapter starts here",
  "dash.emptyPro": "Your schedule has room",
  "dash.emptyPatientText":
    "Choose a service and request a visit. We’ll help coordinate the details.",
  "dash.emptyProText":
    "Confirmed visits will appear here as they are assigned.",
  "dash.exploreServices": "Explore care services",
  "dash.allBookings": "View all bookings",
  "dash.allVisits": "View all visits",
  "dash.closer": "A little closer to what you need",
  "dash.qReviewApps": "Review provider applications",
  "dash.qCoordinate": "Coordinate bookings",
  "dash.qResolve": "Resolve support requests",
  "dash.qTimeline": "Explore your care timeline",
  "dash.qReport": "Create a care report",
  "dash.qAsk": "Ask your care team",
  "dash.qProfile": "Update your professional profile",
  "dash.qRecords": "Review session records",
  "dash.qAvailability": "Set your availability",
  "dash.latest": "Latest updates",
  "dash.caughtUp":
    "You’re all caught up. Updates about your care will appear here.",
  "dash.allNotifications": "All notifications",

  // Visits, courses, messages and notifications
  "visits.titlePatient": "Visits",
  "visits.titlePro": "Visits",
  "visits.intro":
    "Follow requests, confirmed appointments, and completed care in one place.",
  "visits.book": "Book a visit",
  "visits.all": "All visits",
  "visits.loadError": "Visits could not be loaded. Please refresh.",
  "visits.emptyTitle": "A little space in your schedule",
  "visits.emptyText": "Visits matching this view will appear here.",
  "visits.request": "Request a visit",
  "courses.title": "Care courses",
  "courses.intro":
    "Planned home visits on a weekly schedule, with progress everyone can follow.",
  "courses.book": "Book a care course",
  "courses.requests": "Course requests for you",
  "courses.requestsText": "One decision covers every visit in the course.",
  "courses.loadError": "Care courses could not be loaded. Please refresh.",
  "courses.emptyTitle": "No care courses yet",
  "courses.emptyPatient":
    "Book a care course to plan several visits with one professional.",
  "courses.emptyPro": "Care courses you are part of will appear here.",
  "chat.title": "Messages",
  "chat.intro":
    "Chats with your professional or patient for each visit and care course.",
  "chat.loadError": "Messages could not be loaded. Please refresh.",
  "chat.careTeam": "Your care team",
  "chat.course": "Care course",
  "chat.visit": "Visit",
  "chat.new": "{count} new",
  "chat.noMessages": "No messages yet",
  "chat.closed": "Closed",
  "chat.emptyTitle": "No chats yet",
  "chat.emptyText":
    "A chat opens for each visit or care course once the professional accepts it.",
  "notes.title": "Notifications",
  "notes.intro":
    "Visit updates and reminders, without clinical details in notifications.",
  "notes.read": "Read",
  "notes.unread": "Unread",
  "notes.viewCourse": "View care course",
  "notes.markRead": "Mark read",
  "notes.emptyTitle": "You’re all caught up",
  "notes.emptyText": "Updates and visit reminders will appear here.",

  // Weekdays and preference
  "day.1": "Mon",
  "day.2": "Tue",
  "day.3": "Wed",
  "day.4": "Thu",
  "day.5": "Fri",
  "day.6": "Sat",
  "day.7": "Sun",
  "day.and": "{first} & {last}",
  "pro.prefFemale": "Female professional requested",
  "pro.prefMale": "Male professional requested",

  // Booking form
  "wiz.step1": "Choose care",
  "wiz.step2": "Plan your visit",
  "wiz.step3": "Choose a professional",
  "wiz.step4": "Review request",
  "wiz.h1": "Choose your care service",
  "wiz.h2": "Plan your visit.",
  "wiz.h3": "Who would you like to visit?",
  "wiz.h4": "Review your request",
  "wiz.notConfirmed": "Your request has not been confirmed.",
  "wiz.checkDetails": "Check visit details",
  "wiz.noServices":
    "There are no services available to book right now. Please contact your care team through Support.",
  "wiz.howMany": "How many visits?",
  "wiz.single": "Single visit",
  "wiz.singleText": "One home visit at a time that suits you.",
  "wiz.course": "Care course",
  "wiz.courseText":
    "2 to 12 visits on a weekly schedule with the same professional, accepted together.",
  "wiz.dateTime": "Date and time · {timezone}",
  "wiz.schedule": "Course schedule",
  "wiz.visitCount": "Number of visits",
  "wiz.visits": "{count} visits",
  "wiz.repeatLabel": "Repeat on, up to 3 days",
  "wiz.repeat": "Repeat on (up to 3 days)",
  "wiz.repeatHint":
    "Visits repeat each chosen day at the same time, starting from the date above.",
  "wiz.areaExample": "e.g. University Town, Peshawar",
  "wiz.address": "Visit address",
  "wiz.locationFailed":
    "We couldn't read your location. You can still send the request.",
  "wiz.reading": "Reading your location…",
  "wiz.pinHere": "I'm at the visit address now — use my location",
  "wiz.pinned": "Location pinned for this request.",
  "wiz.pinnedAccuracy":
    "Location pinned for this request (accurate to about {distance}).",
  "wiz.pinHome":
    "Optional. Your saved home location is used when this is your usual address.",
  "wiz.pinWhy":
    "Optional. It helps your care team confirm your professional arrived.",
  "wiz.timeHint":
    "Choose a time at least {hours} hours from now and within the next 180 days, so a professional has time to respond.",
  "wiz.genderHint":
    "Only matching professionals are shown, and your care team keeps to your choice if they choose for you.",
  "wiz.finding": "Finding professionals who are free at that time…",
  "wiz.teamChoose": "Let the care team choose",
  "wiz.teamChooseText":
    "Your care team offers the visit to someone free at that time. They still have to accept it.",
  "wiz.noneCourse":
    "No one is free on every date. You can still send the request and the care team will help.",
  "wiz.noneCourseGender":
    "No one is free on every date who matches your choice. You can still send the request and the care team will help.",
  "wiz.noneVisit":
    "No one is free at that time. You can still send the request and the care team will help.",
  "wiz.noneVisitGender":
    "No one is free at that time who matches your choice. You can still send the request and the care team will help.",
  "wiz.checkFirst":
    "Check these details before sending. You can go back to make changes.",
  "wiz.service": "Care service",
  "wiz.scheduleSummary": "{count} visits · {days}",
  "wiz.requestedTime": "Requested time",
  "wiz.location": "Visit location",
  "wiz.professional": "Professional",
  "wiz.teamWillChoose": "Your care team will choose",
  "wiz.coursePrice": "Course price",
  "wiz.visitPrice": "Visit price",
  "wiz.perVisit": "{total} · {each} per visit",
  "wiz.contactNudge":
    "Add an emergency contact in your {profile} so the care team can reach your family in an emergency.",
  "wiz.profileLink": "profile",
  "wiz.cancelRule":
    "You can cancel or reschedule up to {hours} hours before the visit. After that, contact your care team for help.",
  "wiz.courseByPro":
    "{name} will accept or decline the whole course, and you'll be notified either way.",
  "wiz.courseByTeam":
    "Your care team will offer the whole course to a professional, who must accept it before any visit is confirmed.",
  "wiz.visitByPro":
    "{name} will accept or decline your request, and you'll be notified either way.",
  "wiz.visitByTeam":
    "Your care team will offer this visit to a professional, who must accept it before it is confirmed.",
  "wiz.noPayment": "No real payment is collected.",
  "common.back": "Back",
  "common.continue": "Continue",
  "wiz.sendCourse": "Send course request",
  "wiz.sendVisit": "Send visit request",
  "new.intro":
    "Choose your care, tell us when and where, then review your request.",
  "new.next": "WHAT HAPPENS NEXT",
  "new.nextTitle": "You choose. They confirm.",
  "new.nextText":
    "Your chosen professional accepts or declines. If they can’t, your care team helps you find someone else.",
  "new.notice":
    "Book at least {hours} hours ahead. A visit is confirmed only once a professional accepts it.",

  // Booking messages
  "db.msg.timeInvalid": "Enter a valid date and time.",
  "db.msg.timePast": "Choose a future date and time.",
  "db.msg.timeFar": "Choose a visit within the next 180 days.",
  "db.msg.notice":
    "Choose a time at least {hours} hours from now so a professional has time to respond.",
  "db.msg.checkSchedule": "Check the course schedule.",
  "db.msg.checkBooking":
    "Check the service, date, area and address before sending your request.",
  "db.msg.settingsFailed":
    "We could not check the visit settings. Your details are still here; please try again.",
  "db.msg.genderMismatch":
    "This professional doesn't match the gender you asked for. Choose another professional or let the care team choose.",
  "db.msg.unavailable":
    "This professional isn't available at that time. Choose another time or professional, or let the care team choose.",
  "db.msg.tooSoon":
    "This visit is too soon for a professional to respond. Choose a time at least {hours} hours from now.",
  "db.msg.saveFailed":
    "We could not save your request. Your details are still here. Check that the service is available and try again, or contact your care team.",
  "db.msg.checkCourse":
    "Check the service, number of visits, weekdays, area and address before sending your course request.",
  "db.msg.courseUnavailable":
    "This professional isn't free on every date of the course. Change the schedule, choose another professional, or let the care team choose.",
  "db.msg.courseTooSoon":
    "The first visit is too soon for a professional to respond. Choose a time at least {hours} hours from now.",
  "db.msg.courseSaveFailed":
    "We could not save your course request. Your details are still here. Try again, or contact your care team.",
  "db.msg.requestSent":
    "Request sent. We'll let you know as soon as the professional responds.",
  "db.msg.requestSaved":
    "Request saved. Your care team will find a professional for you.",
  "db.msg.courseSent":
    "Course request sent. We'll let you know as soon as the professional responds.",
  "db.msg.courseSaved":
    "Course request saved. Your care team will find a professional for you.",
  "db.msg.patientsOnly": "Only patients can request visits.",
  "db.msg.patientsOnlyCourse": "Only patients can request care courses.",

  // Visit page
  "visit.allVisits": "← All visits",
  "visit.requestForYou": "A visit request for you",
  "visit.requestCode": "REQUEST {code}",
  "visit.visitCode": "VISIT {code}",
  "visit.closedTitle": "This request is no longer open.",
  "visit.closedText":
    "It may have been cancelled, answered already or passed its respond-by time.",
  "visit.backToVisits": "Back to your visits",
  "visit.homeVisit": "Your home visit",
  "visit.overdue":
    "No reply yet. Your care team is finding a professional, and you can choose someone else below.",
  "visit.ofCourse": "Visit {position} of {count} · Part of a care course.",
  "visit.openCourse": "Open the course",
  "visit.details": "The details, all together",
  "visit.scheduled": "Scheduled time",
  "visit.ends": "Visit ends",
  "visit.arrival": "Arrival check",
  "visit.pinned":
    "Your address is pinned, so your care team can confirm your professional arrived.",
  "visit.notPinned": "Not pinned. {link} to help confirm arrival.",
  "visit.saveHome": "Save your home location",
  "visit.price": "Agreed visit price",
  "visit.priceKept": "Preserved from your original request",
  "visit.payment": "Payment status",
  "visit.yourPro": "Your care professional",
  "visit.chosenPro": "Your chosen professional",
  "visit.chatWith": "Chat with {name}",
  "visit.chatPatient": "Chat with your patient",
  "visit.record": "Visit record",
  "visit.openTimeline": "Open care timeline →",
  "visit.journey": "Your visit journey",
  "visit.rescheduled": "Rescheduled from {from} to {to}",
  "visit.you": "You",
  "visit.careTeam": "Care team",
  "visit.waitingFor": "Waiting for {name}",
  "visit.decideUntil":
    "They can accept or decline until {time}. If they can't take it, your care team will help you find someone else.",
  "visit.shortly": "shortly",
  "visit.chooseOther": "Choose another professional",
  "visit.sendRequest": "Send request",
  "visit.available": "Available professional",
  "visit.mustAccept": "They must accept before your visit is confirmed.",
  "visit.noneFree":
    "No one else is free at this time. Your care team is looking, or you can reschedule below.",
  "visit.ready": "Ready to begin?",
  "visit.startWindow":
    "You can start within 30 minutes of the scheduled visit.",
  "visit.start": "Start this visit",
  "visit.startNote":
    "We check your location once when you start, to confirm you have arrived. The visit starts even if location is off.",
  "visit.completeTitle": "Complete your session record",
  "visit.complete": "Save record and complete visit",
  "visit.finishNote": "We check your location once when you finish.",
  "visit.observations": "Your observations",
  "visit.patientReport": "Patient-reported experience",
  "visit.notes": "Session notes",
  "visit.mobility": "Mobility activity, minutes (optional)",
  "visit.recordNote":
    "Your name and timestamp are recorded. Later changes are made as amendments.",
  "visit.reviewTitle": "How did your visit feel?",
  "visit.reviewSend": "Share your review",
  "visit.rating": "Rating",
  "visit.experience": "Your experience",
  "visit.reviewNote":
    "One review per completed visit. Please leave private health information out of public feedback.",
  "visit.plans": "Plans can change",
  "visit.reschedule": "Reschedule this visit",
  "visit.saveTime": "Save new time",
  "visit.newTime": "New time · {timezone}",
  "common.reason": "Reason",
  "visit.rescheduleNote":
    "Confirmed visits can only move to another eligible slot. Patient changes require {hours} hours’ notice.",
  "visit.cancel": "Cancel this visit",
  "visit.confirmCancel": "Confirm cancellation",
  "visit.cancelReason": "Cancellation reason",
  "visit.cancelNote":
    "This closes the booking. Cancellation requires {hours} hours’ notice for patients. Contact support if needed.",
  "visit.availabilityChange": "A change in professional availability",
  "visit.requestReassign": "Request reassignment",
  "visit.moveReassign": "Move to reassignment",
  "visit.reassignNote":
    "The visit will need a new administrator assignment before it is confirmed again.",
  "visit.notRight": "Something not right?",
  "visit.reportChat": "Report this chat",
  "visit.help": "We’re here to help",
  "visit.helpText":
    "A question about your visit? Keep the conversation connected to this booking.",
  "visit.contact": "Contact your care team →",
  "visit.another": "Request another visit →",

  // Status guidance and visit history
  "db.guide.requested":
    "Your request is waiting for the professional to accept. You'll be notified as soon as they respond.",
  "db.guide.pending":
    "Your care team is finding a professional for this visit. It is not confirmed yet.",
  "db.guide.confirmed":
    "Your visit is confirmed. Check the time, address and assigned professional below before the visit.",
  "db.guide.inProgress":
    "Your professional has started the visit. The session record will be available after completion.",
  "db.guide.completed":
    "This visit is complete. You can view your care record and leave a review in your workspace.",
  "db.guide.cancelled":
    "This visit has been cancelled and will not take place. You can request a new visit if you still need care.",
  "db.guide.reassignment":
    "Your previous professional can no longer attend. Your care team is finding a replacement; the new professional must accept before the visit is confirmed.",
  "db.guide.other": "Contact your care team for an update on this visit.",
  "db.hist.chose": "Patient chose a professional",
  "db.hist.teamChoose": "Patient asked the care team to choose",
  "db.hist.started": "Provider started visit",
  "db.hist.completed": "Provider completed visit and entered session record",
  "db.hist.noReply": "No reply by deadline",
  "db.hist.courseChose": "Course: patient chose a professional",
  "db.hist.courseTeam": "Course: patient asked the care team to choose",
  "db.hist.courseNoReply": "Course: no reply by deadline",

  // Visit components
  "chatp.empty":
    "No messages yet. Say hello and share anything that helps the visit go smoothly.",
  "chatp.retry": "Try again",
  "chatp.reconnecting":
    "Reconnecting… new messages will appear when the connection returns.",
  "chatp.closed": "This chat is closed.",
  "chatp.phoneHint":
    "Keep chats in CareAtHome so the care team can help if something goes wrong.",
  "chatp.label": "Chat",
  "chatp.placeholder": "Write a message",
  "chatp.send": "Send",
  "db.chat.unavailable": "Chat is not available here",
  "db.chat.notYet": "Chat opens once the professional accepts",
  "db.chat.closed": "This chat is closed",
  "db.chat.length": "Write a message of up to 2,000 characters",
  "concern.report": "Report a concern",
  "concern.send": "Send report",
  "concern.about": "What is it about?",
  "concern.choose": "Choose a category",
  "concern.happened": "What happened?",
  "concern.note":
    "In an emergency, call Rescue 1122 first. Only the care team sees this report; the other person is not told who reported it.",
  "cat:Safety concern": "Safety concern",
  "cat:Professional conduct": "Professional conduct",
  "cat:Service quality": "Service quality",
  "cat:Payment": "Payment",
  "cat:Privacy": "Privacy",
  "cat:Inappropriate message": "Inappropriate message",
  "cat:Other": "Other",
  "sos.heading": "Emergency help",
  "sos.button": "SOS — I need help",
  "sos.hint":
    "Alerts the CareAtHome care team at once. For a medical emergency, also call Rescue 1122.",
  "sos.confirm": "Send an emergency alert to the CareAtHome care team?",
  "sos.send": "Send alert",
  "common.cancel": "Cancel",
  "sos.sending": "Sending your alert…",
  "sos.sent": "Alert sent to the care team at {time}.",
  "sos.follow":
    "They will contact you as soon as possible. You can follow it in {link}.",
  "sos.callFor": "Call for help",
  "sos.call": "Call {name}",
  "sos.rescue": "Rescue 1122",
  "sos.police": "Police 15",
  "db.sos.failed":
    "We could not send the alert. Call Rescue 1122 or Police 15 now.",
  "db.sos.window":
    "SOS is available from 1 hour before to 2 hours after the visit. In an emergency, call Rescue 1122 or Police 15.",
  "home.saved": "Home location saved.",
  "home.removed": "Home location removed.",
  "home.notSaved": "Not saved yet.",
  "home.hint":
    "Tap this while you are at home. Your professional's check-in is compared with it for visits at your usual address. We read your location only when you tap.",
  "home.update": "Update with my current location",
  "home.use": "Use my current location",
  "common.remove": "Remove",
  "common.removing": "Removing…",
  "db.home.readFailed":
    "We couldn't read your location. Allow location for CareAtHome in your browser, then try again from home.",
  "db.home.saveFailed":
    "We could not save your home location. Please try again.",
  "db.home.removeFailed":
    "We could not remove your home location. Please try again.",
  "loc.checking": "Checking your location (up to 10 seconds)…",
  "checks.patientTitle": "Arrival and departure",
  "checks.checkedIn": "{name} checked in at {time}",
  "checks.finishedAt": "{name} finished at {time}",
  "checks.title": "Check-in and check-out",
  "checks.late": "Not started — {minutes} min past the start time.",
  "checks.started": "Started {time}",
  "checks.finished": "Finished {time}",
  "checks.far": "Far from the address",
  "checks.noLocation": "Location not shared",
  "checks.noPosition": "No position was shared.",
  "checks.noPin": "Position recorded · this visit has no pinned address.",
  "checks.distance": "{distance} from the pinned address",
  "checks.accuracy": " · phone accuracy about {distance}",
  "checks.map": "Open in map",
  "record.with": "Visit with {name}",
  "record.observations": "PROVIDER OBSERVATIONS",
  "record.patient": "PATIENT-REPORTED EXPERIENCE",
  "record.notes": "SESSION NOTES",
  "record.activity": "RECORDED ACTIVITY",
  "record.mobility": "{minutes} minutes of mobility activity",
  "record.amendment": "Amendment · {name} · {time}",
  "record.reason": "Reason: {reason}",
  "record.recorded": "Recorded {time} · Original entry retained",
  "progress.tbc": "Professional to be confirmed",
  "progress.from": "from {time}",
  "progress.completedLabel": "Visits completed",
  "progress.done": "{completed} of {planned} done",
  "progress.left": "· {remaining} left",
  "progress.cancelled": " · {cancelled} cancelled",
  "progress.oneWaiting": "1 visit needs a new professional.",
  "progress.manyWaiting": "{count} visits need a new professional.",
  "progress.arranging": "The care team is arranging this.",
  "progress.next": "Next visit {time}",
  "progress.total": "{amount} in total",

  // Care course page
  "course.allCourses": "← All care courses",
  "course.requestEyebrow": "CARE COURSE REQUEST",
  "course.requestTitle": "A care course request for you",
  "course.requestText":
    "Accept or decline the whole course before the respond-by time.",
  "course.eyebrow": "CARE COURSE",
  "course.back": "Back to care courses",
  "course.progress": "Progress",
  "course.visits": "Visits",
  "course.visitOf": "Visit {n} of {count}",
  "course.freeEveryDate": "Professional free on every remaining date",
  "course.mustAccept":
    "They must accept before the remaining visits are confirmed.",
  "course.noneFree":
    "No one else is free on every remaining date. Your care team is looking, or you can cancel and book a new course.",
  "course.sendRequest": "Send course request",
  "course.cancelTitle": "Cancel the course",
  "course.cancelSummary": "Cancel the course…",
  "course.cancelAll": "Every future visit in this course will be cancelled.",
  "course.cancelWindow":
    "Every future visit more than {hours} hours away will be cancelled. Visits inside that window stay booked; contact the care team about them.",
  "course.cancelYes": "Yes, cancel the course",

  // Records, payments and reviews
  "records.title": "Care records",
  "records.intro":
    "Original visit observations, patient-reported experience, and traceable updates.",
  "records.createReport": "Create a report",
  "records.mobility": "Recorded mobility activity",
  "records.mobilityText":
    "Minutes recorded per session · Not a clinical outcome score",
  "records.chartItem": "{date}: {minutes} minutes",
  "records.timeline": "Your care timeline",
  "records.amend": "Add a traceable amendment",
  "records.saveAmend": "Save amendment",
  "records.amendText": "Additional or corrected information",
  "records.amendReason": "Reason for this amendment",
  "records.amendNote":
    "The original entry stays visible. Your name and amendment date are recorded.",
  "records.emptyTitle": "Your care story starts with a visit",
  "records.emptyText":
    "Completed visits create dated records here, with the professional’s observations and any later amendments.",
  "common.viewVisits": "View visits",
  "pay.title": "Payments",
  "pay.intro":
    "Every visit payment with its numbered receipt, whether you paid online or in cash.",
  "pay.online": "Card payments through Safepay",
  "pay.loadError":
    "Online payment history could not be loaded. Please try again.",
  "pay.reference": "Reference",
  "pay.amount": "Amount",
  "pay.status": "Status",
  "pay.visit": "Visit",
  "pay.sandbox": "Sandbox test",
  "pay.refunded": "Refunded {amount}",
  "pay.noOnline":
    "No online payments yet. When online checkout is activated, verified confirmations will appear here.",
  "pay.refundRule":
    "Refunds require support review and provider confirmation. A payment notification never changes visit status.",
  "pay.receipt": "Download receipt",
  "pay.emptyTitle": "Your payment record is clear",
  "pay.emptyText":
    "Open a confirmed visit to pay online, or pay your professional in cash at the visit. Receipts are kept here.",
  "pay.panelTitle": "Online payment",
  "pay.panelUnavailable":
    "Payment status is temporarily unavailable. Please try again before making a payment.",
  "pay.sandboxNote":
    "Payment-provider sandbox. Use test payment details only; this is not a real charge.",
  "pay.safepayNote":
    "Payment details are entered securely on Safepay. A return to this page does not by itself confirm a payment.",
  "pay.continue": "Continue secure checkout",
  "pay.pay": "Pay securely",
  "pay.confirmNote":
    "Confirmation comes from the payment provider. Refresh this page to check the latest status. Payments do not change your visit status.",
  "pay.help": "Get help with a payment or refund",
  "reviews.title": "Reviews",
  "reviews.introPatient":
    "Reviews are connected to completed visits, so feedback comes from a real care journey.",
  "reviews.stars": "{rating} out of 5 stars",
  "reviews.noComment": "Rating without a written comment.",
  "reviews.related": "Related visit",
  "reviews.emptyTitle": "Your experience matters",
  "reviews.emptyText":
    "After a visit is completed, open its details to leave your rating and review.",
  "status:Visible": "Visible",
  "status:Hidden": "Hidden",
  "status:Initializing": "Starting",

  // Support and settings
  "support.title": "Help and support",
  "support.intro":
    "Keep questions and responses together, with the visit they relate to.",
  "support.reply": "Reply to this conversation",
  "support.sendReply": "Send reply",
  "support.response": "Your response",
  "support.emptyTitle": "We’re here when you need a hand",
  "support.emptyText":
    "Start a conversation and your care team can respond here.",
  "support.reports": "Your reports",
  "support.reportsText": "Only the care team sees these.",
  "support.start": "Start a conversation",
  "support.quick": "Quick answers to common questions are on the {link}.",
  "support.send": "Send to care team",
  "support.general": "General question",
  "support.subject": "Subject",
  "support.how": "How can we help?",
  "support.notEmergency": "This inbox is not monitored for emergencies.",
  "settings.title": "Settings",
  "push.title": "Phone notifications",
  "push.intro":
    "Get a notification on this phone or computer when a visit is requested, confirmed, changed or cancelled. Only the title shows on the lock screen, never care details.",
  "push.on": "Turn on for this device",
  "push.off": "Turn off for this device",
  "push.enabled": "Notifications are on for this device.",
  "push.disabled": "Notifications are off for this device.",
  "push.blocked":
    "Notifications are blocked in this browser. Allow them in the browser settings, then try again.",
  "push.unsupported":
    "This browser cannot show notifications. On iPhone, add CareAtHome to the Home Screen first.",
  "push.failed": "Notifications could not be turned on. Try again.",
  "push.unavailable":
    "Phone notifications are not switched on for CareAtHome yet.",
  "settings.intro":
    "Manage account security and the rules that guide your care workspace.",
  "settings.appearance": "Appearance & reading comfort",
  "settings.twoStep": "Two-step account security",
  "settings.twoStepText":
    "Use an authenticator app to protect your account with a one-time verification code.",
  "settings.changePassword": "Change your password →",
  "settings.current": "Your current care settings",
  "settings.cancelNotice": "Cancellation notice",
  "settings.hours": "{hours} hours",
  "settings.buffer": "Travel buffer",
  "settings.contactWithin":
    "For changes within the cancellation cutoff, contact your care team through support.",

  // Reports and sharing
  "reports.title": "Reports",
  "reports.intro":
    "Choose a period, review the original records, and decide what to share.",
  "reports.reviewed": "I have reviewed these records",
  "reports.share": "Share on your terms",
  "reports.expires": "Expires {time} · {count} access events",
  "reports.revoke": "Revoke access…",
  "reports.revokeWarning":
    "Anyone using this link loses access straight away. This cannot be undone.",
  "reports.revokeYes": "Yes, revoke access",
  "reports.download": "Download PDF",
  "reports.emptyTitle": "Bring your care story together",
  "reports.emptyText":
    "Create a report from completed visits, then review the source records before downloading or sharing.",
  "reports.create": "Create a care report",
  "reports.generate": "Generate report",
  "reports.patient": "Patient",
  "reports.patientId": "Patient {id}",
  "reports.ownOnly": "Only records from your own visits are included.",
  "reports.from": "From",
  "reports.through": "Through",
  "reports.limit":
    "Up to one year. The summary is generated locally from source records; no external AI is used.",
  "reports.saved": "Saved reports",
  "reports.none": "Your generated reports will appear here.",
  "status:Reviewed": "Reviewed",
  "status:Draft": "Draft",
  "status:Revoked": "Revoked",
  "status:Active": "Active",
  "share.expiresAfter": "Link expires after",
  "share.day": "24 hours",
  "share.week": "7 days",
  "share.month": "30 days",
  "share.hint":
    "Anyone holding this link can read this report until it expires or you revoke it. No other records are shared.",
  "share.create": "Create private sharing link",
  "share.yourLink": "Your private link",
  "share.copied": "Copied",
  "share.copy": "Copy link",

  // Account security panels
  "acct.emailTitle": "Your login email",
  "acct.currentEmail": "Current email: {email}",
  "acct.sendVerification": "Send verification email",
  "acct.newEmail": "New email address",
  "acct.emailHint":
    "Your current email remains active until you confirm the new address. The link expires in 30 minutes; a newer request replaces it.",
  "acct.awaiting": "Awaiting confirmation: {email}",
  "acct.expires": "Expires {time}",
  "acct.cancelChange": "Cancel this email change",
  "acct.cancelChangeButton": "Cancel email change",
  "acct.closeTitle": "Close your account",
  "acct.closeHint":
    "Resolve any active bookings first. Closing your account disables access and signs out your devices; retained care and audit records are not erased.",
  "acct.reviewClose": "Review account closure",
  "acct.closeButton": "Close my account",
  "acct.understand": "I understand that my access will be disabled.",
  "acct.sessionsTitle": "Where you’re signed in",
  "acct.sessionsHint":
    "Recognise your active sessions. Browser descriptions are approximate; sign out any session you do not recognise.",
  "acct.renewed": "Last renewed {time}",
  "acct.signOutThis": "Sign out this session",
  "acct.signOutSelected": "Sign out selected session",
  "acct.signOutAll": "Sign out all other sessions",
  "acct.signOutOthers": "Sign out other sessions",
  "mfa.scan": "Scan with your authenticator to enrol",
  "mfa.saveCodes":
    "Save these single-use recovery codes somewhere private before continuing.",
  "mfa.code": "Six-digit authenticator code",
  "mfa.verify": "Verify code",
  "mfa.setup": "Set up or verify authenticator",
  "mfa.changes": "Recovery codes and authenticator changes",
  "mfa.verifyFirst":
    "Verify your current authenticator above first. Email codes cannot replace authenticator verification.",
  "mfa.action": "Security action",
  "mfa.replace": "Replace recovery codes",
  "mfa.disable": "Disable authenticator (non-admin accounts)",
  "mfa.savePrivately":
    "Save privately. These codes will not be shown again here after leaving.",
  "mfa.confirm": "Confirm security change",

  // Profile
  "profile.patientTitle": "Your profile",
  "profile.patientIntro": "Keep your name and usual visit location up to date.",
  "profile.personal": "Your personal details",
  "profile.usualArea": "Usual service area",
  "profile.usualAddress": "Usual address",
  "profile.save": "Save profile",
  "profile.homeTitle": "Home location",
  "profile.homeSaved": "Saved {time}",
  "profile.homeAccuracy": " · accurate to about {distance}",
  "profile.contactsTitle": "Emergency contacts",
  "profile.contactsText":
    "Up to two people we can reach in an emergency. Your professional sees them only if they send an SOS during your visit.",
  "profile.contactN": "Contact {n}",
  "profile.saveContact": "Save contact",
  "profile.addContact": "Add contact",
  "profile.name": "Name",
  "profile.relationship": "Relationship",
  "profile.relationshipExample": "e.g. Son",
  "profile.phone": "Phone",
  "profile.removeContact": "Remove this contact",
  "profile.removeWarning":
    "They will no longer be shown to the care team in an emergency.",
  "profile.removeButton": "Remove contact",
  "profile.private": "Your space stays yours",
  "profile.privateText":
    "Your address and care information are private. Your assigned professional sees the information needed for your visit.",
  "profile.security": "Manage account security →",
  "profile.proTitle": "Your professional profile",
  "profile.proIntro":
    "Your profile, credentials, and service areas help us coordinate suitable visits.",
  "profile.proProfile": "Professional profile",
  "profile.careNote": "Note from the care team:",
  "profile.verifiedChange":
    "Changes to a verified profile require a new review and move future confirmed visits to reassignment.",
  "profile.submit": "Save and submit for review",
  "profile.publicName": "Public name",
  "profile.experience": "Years of experience",
  "profile.contactNumber": "Private contact number",
  "profile.gender": "Gender",
  "profile.choose": "Choose…",
  "profile.female": "Female",
  "profile.male": "Male",
  "profile.genderHint":
    "Many families ask for a female or male professional, so we only match you to visits that fit.",
  "profile.qualifications": "Qualifications",
  "profile.specialisation": "Specialisation",
  "profile.approach": "About your approach",
  "profile.areas": "Service areas, separated by commas",
  "profile.services": "Services you offer · {profession}",
  "profile.registration": "Registration details",
  "profile.registrationText":
    "Visible only to you and the care team. We check your {council} number on the council's register.",
  "profile.cnic": "CNIC",
  "profile.cnicChecked": "Checked by the care team",
  "profile.waitingCheck": "Waiting for the care team to check",
  "profile.councilNumber": "{council} number",
  "profile.numberChecked": "Checked on the register",
  "profile.updateRegistration": "Update registration details",
  "profile.saveRegistration": "Save registration details",
  "profile.cnicNumber": "CNIC number",
  "profile.registrationNumber": "{council} registration number",
  "profile.recheck":
    "Changing a checked number asks the care team to check it again.",
  "profile.checklist": "Verification checklist",
  "profile.checklistText":
    "Each item is reviewed on its own. Upload a new copy before an item expires; your current copy keeps counting until then.",
  "profile.otherDocs": "Other documents",
  "profile.otherDocsText":
    "Optional supporting documents. Private documents are visible only to you and authorised administrators.",
  "profile.expires": "Expires {date}",
  "profile.noExpiry": "No expiry",
  "profile.reviewed": "Reviewed",
  "profile.awaitingReview": "Awaiting review",
  "profile.openDocument": "Open private document →",
  "profile.history": "Verification history",
  "db.next.pending":
    "Your application is with the care team for review. You'll be notified when a decision is recorded.",
  "db.next.resubmit":
    "The care team needs more from you. Read the note below, then upload a new document or update and save your profile to send it back for review.",
  "db.next.verified":
    "You're verified. Patients can find and request you once you add availability.",
  "db.next.rejected":
    "Your application was not approved. Read the note below; you can update and save your profile to apply again.",
  "db.next.suspended":
    "Your profile is suspended and hidden from patients. Contact the care team through Help & support.",
  "db.next.other": "Contact the care team through Help & support.",

  // Professional workspace
  "sched.title": "Availability",
  "sched.intro":
    "Set the hours you can visit, and protect your time off. All times: {timezone}",
  "sched.add": "Add available hours",
  "sched.addButton": "Add availability",
  "sched.notVerified":
    "Your profile must be verified before availability can be added.",
  "sched.from": "From",
  "sched.until": "Until",
  "sched.untilTime": "Until {time}",
  "sched.overlap":
    "Overlapping windows are rejected. Assigned visits also reserve the configured travel buffer.",
  "sched.windows": "Your available windows",
  "sched.edit": "Edit this window",
  "sched.update": "Update availability",
  "sched.remove": "Remove…",
  "sched.removeWarning": "Patients will no longer be able to book this time.",
  "sched.removeYes": "Yes, remove this window",
  "sched.emptyTitle": "A fresh calendar",
  "sched.emptyText": "Add your first available window above.",
  "sched.timeOff": "Block time off",
  "sched.saveTimeOff": "Save time off",
  "sched.reassignFirst":
    "Reassign confirmed visits before blocking their time.",
  "sched.protected": "Protected time",
  "sched.timeOffEntry": "Until {time} · {reason}",
  "sched.noTimeOff": "No time off added.",
  "sched.timeOffWarning":
    "This time becomes bookable again where it falls inside your availability.",
  "sched.timeOffYes": "Yes, remove time off",
  "req.chooseReason": "Choose a reason",
  "req.note": "Note for the care team (required for Other)",
  "decline:Not available at this time": "Not available at this time",
  "decline:Outside my area": "Outside my area",
  "decline:Service not suitable": "Service not suitable",
  "decline:Other": "Other",
  "req.patient": "Patient: {label}",
  "req.respondBy":
    "Respond by {time}. The visit address appears once you accept.",
  "req.accept": "Accept visit",
  "req.decline": "Decline…",
  "req.declineButton": "Decline request",
  "req.courseTitle": "{service} · Care course",
  "req.courseMeta":
    "{count} visits · {minutes} minutes each · {total} in total",
  "req.courseRespond":
    "Respond by {time}. Accepting confirms every visit; the address appears once you accept.",
  "req.acceptCourse": "Accept course",
  "req.declineCourse": "Decline course",
  "check.careTeam": "Care team: “{note}”",
  "check.expires": "Expires {date}",
  "check.renewal": "New copy waiting for review",
  "check.upload": "Upload",
  "check.uploadNew": "Upload a new copy",
  "doc:cnic_front": "CNIC (front)",
  "doc:cnic_back": "CNIC (back)",
  "doc:police_certificate": "Police character certificate",
  "doc:pnmc_licence": "PNMC licence",
  "doc:degree": "Degree",
  "doc:ahpc_certificate": "AHPC registration certificate",
  "doc:other": "Other supporting document",
  "upload.document": "Document",
  "check.openLatest": "Open the latest copy ↗",
  "check.accept": "Accept",
  "check.askNew": "Ask for a new copy",
  "check.sendPro": "Send to the professional",
  "check.reasonPro": "Reason the professional will see",
  "upload.label": "Document label",
  "upload.labelExample": "e.g. Training certificate",
  "upload.issueDate": "Issue date",
  "upload.issueHint": "Must be issued within the last 12 months.",
  "upload.expiry": "Expiry date",
  "upload.expiryIfPrinted": "Expiry date (if printed)",
  "upload.lifetime": "Lifetime CNIC (no expiry date)",
  "upload.file": "PDF, JPEG or PNG · up to 5 MB",
  "upload.preparing": "Preparing your private upload…",
  "upload.uploading": "Uploading your document securely…",
  "upload.failed": "Upload failed. Check your connection and try again.",
  "upload.checking": "Checking your document…",
  "upload.submitted": "{kind} submitted for review.",
  "upload.timeout": "Upload timed out. Check your connection and try again.",
  "upload.failedRetry": "Upload failed. Please try again.",
  "upload.uploadingButton": "Uploading…",
  "upload.submit": "Upload document",
  "db.upload.type": "Choose a PDF, JPEG or PNG up to 5 MB.",
  "db.upload.start": "Unable to start the upload. Please try again.",
  "db.upload.details": "Invalid credential details.",
  "db.upload.future": "Choose a future expiry date.",
  "db.upload.incomplete": "Document upload was incomplete. Please retry.",
  "db.upload.mismatch":
    "File content does not match a supported document type.",
  "db.upload.register":
    "Document could not be registered. Please refresh and check your documents before retrying.",

  // Generic action messages
  "db.msg.saved": "Changes saved successfully.",
  "db.msg.reportCreated":
    "Report created. Review the source records before exporting.",
  "db.msg.checkForm": "Check the form.",
  "db.msg.reasonRequired": "A cancellation reason is required.",
  "db.msg.declineReason":
    "Choose a reason for declining, and add a note when you pick Other.",

  // Cancellation messages
  "db.msg.cancelUnavailable":
    "Cancellation unavailable. The visit may be terminal or within the 24-hour cutoff.",
  "db.msg.cancelled": "Booking cancelled.",

  // Payments, earnings and payouts
  "nav.earnings": "Earnings",
  "nav.payouts": "Payouts",
  "method:Cash": "Cash",
  "method:Card": "Card",
  "method:JazzCash": "JazzCash",
  "method:Easypaisa": "Easypaisa",
  "method:Raast": "Raast",
  "method:Local simulation": "Simulation",
  "method:Bank transfer": "Bank transfer",
  "demoPay.eyebrow": "DEMO CHECKOUT",
  "demoPay.title": "Pay with {method}",
  "demoPay.intro":
    "Check the amount, then approve or decline as you would in your banking app.",
  "demoPay.notice":
    "Demonstration — no money moves. This page stands in for the payment provider until CareAtHome's merchant account is connected.",
  "demoPay.amount": "Amount to pay",
  "demoPay.approve": "Approve payment",
  "demoPay.decline": "Decline",
  "demoPay.done":
    "This payment is finished. Go back to your visit to see the result.",
  "demoPay.back": "Back to the visit",
  "visitPay.title": "Payment",
  "visitPay.paid": "Paid {amount} · {method}",
  "visitPay.refunded": "Refunded {amount} · {method}",
  "visitPay.demoTag": "demonstration, no money moved",
  "visitPay.receipt": "Download receipt {number}",
  "visitPay.recordCash": "Record cash received · {amount}",
  "visitPay.cashNote":
    "Press this only after the patient has paid you the full amount in cash. The patient gets a numbered receipt.",
  "visitPay.proWaiting":
    "The patient can pay {amount} online, or in cash at the visit. Once the visit starts you can record cash received here.",
  "visitPay.payTitle": "Pay for this visit",
  "visitPay.amount": "Amount: {amount}. No extra fees.",
  "visitPay.failed": "Your last payment was declined. You can try again.",
  "visitPay.continue": "Continue your {method} payment",
  "visitPay.choose": "Choose how to pay",
  "visitPay.payNow": "Pay {amount}",
  "visitPay.demoNote":
    "Demonstration checkout until CareAtHome's merchant accounts are connected — no money moves.",
  "visitPay.cashTitle": "Paying cash?",
  "visitPay.cashText":
    "Pay your professional at the visit. They record it and you get a numbered receipt.",
  "earn.title": "Earnings",
  "earn.noCommission":
    "No commission during the launch period: you receive the full price of every visit.",
  "earn.commission":
    "CareAtHome commission: {percent}% of each visit booked since it started.",
  "earn.week": "This week",
  "earn.month": "This month",
  "earn.all": "All time",
  "earn.open": "Waiting to be paid out",
  "earn.visits": "Paid visits",
  "earn.refunded": "refunded",
  "earn.breakdown": "Visit {gross} · commission {commission}",
  "earn.cash": "cash you received",
  "earn.held": "paid online, held by CareAtHome",
  "earn.paidOut": "paid out",
  "earn.waiting": "not paid out yet",
  "earn.emptyTitle": "No paid visits yet",
  "earn.emptyText":
    "When a patient pays for a visit online or you record cash, it appears here with your share.",
  "earn.payouts": "Payouts received",
  "earn.reference": "reference {reference}",
  "earn.noPayouts":
    "No payouts yet. The CareAtHome team sends online payments to your payout account.",
  "earn.account": "Payout account",
  "earn.updateAccount": "Update payout account",
  "earn.saveAccount": "Save payout account",
  "earn.method": "Receive by",
  "earn.accountTitle": "Account title",
  "earn.number": "IBAN or mobile account number",
  "earn.accountHint":
    "Bank transfer: 24-character IBAN starting with PK. JazzCash, Easypaisa or Raast: 11-digit mobile number starting with 03. Only you and CareAtHome administrators can see it.",
  "pay.records": "Payments and receipts",
  "pay.receiptNo": "Receipt",
  "pay.method": "Method",
  "pay.demoTag": "Demo · no money moved",
  "pay.refund": "Refund",
  "pay.refundReason": "Reason for the refund",
  "pay.refundInSafepay": "Refund in the Safepay dashboard",
  "pay.action": "Action",
  "db.paymentReceived": "Payment received · receipt {receipt}",
  "db.paymentRecorded": "Payment recorded for your visit: {amount}",
  "db.paymentRefunded": "Your payment was refunded · receipt {receipt}",
  "db.paymentReversed": "A payment for your visit was refunded: {amount}",
  "db.payoutSent": "Payout sent: {amount} · reference {reference}",
  "db.err.payConfirmed": "Payment opens once the visit is confirmed",
  "db.err.alreadyPaid": "This visit is already paid",
  "db.err.cashAfterStart": "Record cash after the visit starts",
  "db.err.noPayoutAccount": "The professional has not added a payout account",
  "db.err.nothingOwed": "Nothing is owed to this professional",
  "db.err.payoutDetails": "Check the payout account details",
  "db.err.commission": "Choose a commission from 0 to 50%",
  "db.err.cardRefund": "Refund card payments in the Safepay dashboard",
  "db.err.payoutReference": "Enter the payout reference",
  "db.msg.cashRecorded":
    "Cash payment recorded. The patient's receipt is ready.",
  "db.msg.payoutRecorded":
    "Payout recorded. The professional has been notified.",
  "db.msg.refunded": "Payment refunded. The patient has been notified.",
  "db.msg.paid": "Payment received. Your receipt is ready.",
  "db.msg.declined": "Payment declined. You can try again.",

  // Workspace frame
  "nav.home": "Home",
  "nav.today": "Today",
  "shell.more": "More",
  "shell.tabs": "Main sections",
  "role:patient": "Patient",
  "role:provider": "Care professional",
  "role:admin": "Administrator",
  "role:doctor": "Doctor",
  "role:owner": "Platform owner",
  "nav.shared": "Shared reports",
  "nav.business": "Business overview",
  "shared.title": "Reports shared with you",
  "shared.intro":
    "Patients choose which reviewed care reports you can read, and for how long. Each opening is recorded.",
  "shared.for": "Shared by {name} · your access ends {time}",
  "shared.emptyTitle": "No report open",
  "shared.pick": "Choose a report from the list to read it.",
  "shared.emptyText":
    "When a patient shares a reviewed report with this account, it appears here.",
  "shared.list": "Shared with you",
  "shared.until": "until {time}",
  "shared.new": "Not opened",
  "shared.none": "Nothing is shared with you right now.",
  "shared.rulesTitle": "How access works",
  "shared.rules":
    "You can read a report only while the patient's share is active. The patient sees when you first opened it and can stop sharing at any time. Reports summarise recorded visits; they are not a diagnosis.",
  "business.title": "Business overview",
  "business.intro":
    "Totals for the whole service. No names, addresses or care records are shown here.",
  "business.unavailable": "Figures unavailable",
  "business.unavailableText":
    "The overview could not be loaded. Try again shortly.",
  "business.people": "People",
  "business.patients": "Active patients",
  "business.professionals": "Professionals",
  "business.verified": "Verified",
  "business.pending": "Waiting for review",
  "business.visits": "Visits",
  "business.booked": "Booked",
  "business.completed": "Completed",
  "business.cancelled": "Cancelled",
  "business.upcoming": "Upcoming",
  "business.rating": "Average rating",
  "business.reviews": "{count} reviews",
  "business.money": "Payments",
  "business.moneyText":
    "Payments recorded in the platform, before payouts to professionals.",
  "business.paid": "Paid",
  "business.refunded": "Refunded",
  "business.months": "Last six months",
  "business.month": "Month",
  "business.noMonths": "No visits in the last six months.",
  "reports.doctorTitle": "Share with your doctor",
  "reports.doctorIntro":
    "Your doctor needs a CareAtHome doctor account. Only they can read it, only until the date you choose.",
  "reports.doctorEmail": "Doctor's email address",
  "reports.doctorDays": "Access lasts",
  "reports.doctorDaysValue": "{count} days",
  "reports.doctorShare": "Share with doctor",
  "reports.doctorStatus": "Access ends {time} · opened: {opened}",
  "reports.doctorNotOpened": "not yet",
  "reports.doctorRevokeWarning":
    "The doctor loses access straight away. You can share again later.",

  // Home screens
  "when.now": "Now · from {time}",
  "when.inMinutes": "In {minutes} min · {time}",
  "when.today": "Today, {time}",
  "when.tomorrow": "Tomorrow, {time}",
  "when.onDate": "{date}, {time}",
  "home.patientIntro":
    "Your next visit and everything waiting for you, in one place.",
  "home.verifiedPro": "Verified professional",
  "home.payNow": "Pay {amount}",
  "home.openVisit": "Open visit",
  "home.message": "Message",
  "home.noVisitTitle": "No visits booked yet",
  "home.noVisitText":
    "Book a nurse or physiotherapist to come to your home. It takes about two minutes.",
  "home.waitingTitle": "Waiting for a professional",
  "home.waitingText": "We tell you as soon as a professional accepts.",
  "home.comingUp": "Coming up",
  "home.courseTitle": "Your care course",
  "home.courseProgress": "{done} of {total} visits done",
  "home.openCourse": "Open care course",
  "home.helpTitle": "Need help?",
  "home.helpText":
    "Our care team answers questions about visits, payments and your account.",
  "today.intro": "You have {count} upcoming visits.",
  "today.yourPatient": "Your patient",
  "today.verify":
    "Finish your verification checklist to start receiving visit requests.",
  "today.requests": "Waiting for your reply ({count})",
  "today.open": "Open visit and check in",
  "today.finish": "Open visit and finish",
  "today.directions": "Directions",
  "today.seeEarnings": "See your earnings",

  // Visit progress
  "step.label": "Visit progress",
  "step.requested": "Requested",
  "step.confirmed": "Confirmed",
  "step.started": "Started",
  "step.completed": "Completed",
  "step.cancelled": "Cancelled",
  "visit.reference": "Reference {code}",
  "visit.yourPatient": "Your patient",

  // Workspace tabs
  "nav.visits": "Visits",
  "nav.pros": "Professionals",

  // Visit status for professionals
  "guidePro:Requested":
    "This visit is waiting for your reply. Accept or decline before the respond-by time.",
  "guidePro:Confirmed":
    "Visit confirmed. Check the address and time. You can start the visit from 30 minutes before.",
  "guidePro:In Progress":
    "You've started this visit. Finish it with your notes when you're done.",
  "guidePro:Completed":
    "Visit complete. Your notes are saved in the patient's care record.",
  "guidePro:Cancelled": "This visit was cancelled and no longer needs you.",

  // Home page facts
  "home.factVerified":
    "Council registration, CNIC and police certificate checked by our team",
  "home.factPrices": "Clear prices, shown before you book",
  "home.factPriceFrom": "Home visits from {price}, shown before you book",
  "home.factGender": "Choose a female or male professional",
  "home.factLanguage": "In Urdu and English",
  "home.stripPay": "Pay online or in cash, with a receipt",
  "home.fromPrice": "From {price} a visit",

  // Search
  "find.more": "More filters",

  // Sign-in methods
  "signin.google": "Continue with Google",
  "signin.passkey": "Sign in with fingerprint or face",
  "signin.passkeyBusy": "Waiting for your fingerprint or face…",
  "signin.passkeyFailed":
    "That didn't work. Try again, or sign in with Google or your email.",
  "signin.orEmail": "or sign in with your email",
  "signin.orCreateEmail": "or create it with your email",
  "signin.whoFor": "Who is this account for?",
  "signin.forPatient": "Patient or family member",
  "signin.forPatientText": "Book and follow care at home",
  "signin.forPro": "Care professional",
  "signin.forProText": "Nurses and physiotherapists who give care",
  "signin.profession": "If you're a care professional",
  "signin.errNoAccount":
    "There's no CareAtHome account for that Google email yet. Create one below.",
  "signin.errChooseType":
    "Choose who the account is for, then continue with Google.",
  "signin.errConfirmFirst":
    "This email already has an account. Sign in with your password first, then connect Google in Settings.",
  "signin.errAdmin":
    "Administrators sign in with their password and authenticator.",
  "signin.errCancelled": "Google sign-in was cancelled.",
  "signin.errGeneric":
    "Google sign-in didn't work. Try again or use your email.",

  // Account menu
  "account.menuFor": "Account menu for {name}",
  "account.manage": "Manage your account",
  "account.language": "Language",
  "account.display": "Display",

  // Sign-in and security
  "security.title": "Sign-in and security",
  "security.intro":
    "Choose how you sign in. Google and fingerprint sign-ins don't need an email code.",
  "security.googleConnected": "Connected as {email}",
  "security.googleNot": "Not connected",
  "security.connect": "Connect Google",
  "security.disconnect": "Disconnect",
  "security.passkeys": "Fingerprint or face",
  "security.passkeysCount": "{count} saved on your devices",
  "security.passkeysNone": "Not set up yet",
  "security.passkeyDefault": "Fingerprint or face sign-in",
  "security.added": "Added {date}",
  "security.remove": "Remove",
  "security.passkeyFresh":
    "To add a fingerprint or face sign-in, sign out and sign in again, then come back here within 10 minutes.",
  "security.passwordSet": "Set",
  "security.passwordNone": "No password yet — you sign in with Google",
  "security.setPassword": "Set a password by email",
  "security.photoHidden": "Show my initials instead of my Google photo",
  "security.savePhoto": "Save photo choice",
  "security.refreshPhoto": "Refresh photo from Google",
  "security.adminGoogle":
    "For your photo only. Administrators always sign in with their password and authenticator.",
  "passkey.add": "Add fingerprint or face sign-in",
  "passkey.turnOn": "Turn on",
  "passkey.notNow": "Not now",
  "passkey.offerTitle": "Sign in with your fingerprint next time?",
  "passkey.offerText":
    "It's faster and safer than a password and code. You can remove it any time in Settings.",
  "passkey.failed": "That didn't work. Try again.",
  "passkey.signInAgain":
    "Sign in again, then add your fingerprint or face within 10 minutes.",
  "db.sec.googleConnected":
    "Google is connected. You can now sign in with Google.",
  "db.sec.googleFailed": "Google didn't connect. Try again.",
  "db.sec.setPasswordFirst":
    "Set a password first, so you can still sign in without Google.",
  "db.sec.googleDisconnected": "Google is disconnected.",
  "db.sec.disconnectFailed": "Google couldn't be disconnected. Try again.",
  "db.sec.passkeyMissing": "That sign-in couldn't be found.",
  "db.sec.passkeyRemoveFailed": "That sign-in couldn't be removed. Try again.",
  "db.sec.passkeyRemoved":
    "Fingerprint or face sign-in removed from this account.",
  "db.sec.photoInitials": "Your initials will show instead of your photo.",
  "db.sec.photoBack": "Your Google photo will show when Google is connected.",
  "db.sec.adminGoogleConnected":
    "Google is connected. Your Google photo now shows on your account.",
  "db.sec.photoRefreshed": "Your photo is up to date with your Google account.",
  "db.sec.googleUnavailable": "Google sign-in is not available yet.",
  "db.sec.adminUsePassword":
    "Administrators sign in with their password and authenticator.",
  "db.sec.googleNotStarted":
    "Google sign-in didn't start. Try again or use your email.",
  "db.sec.googleNotAvailable":
    "Google sign-in is not available yet. Use your email instead.",
  "db.sec.agreePrivacy": "Agree to the privacy notice to create an account.",
  "db.sec.chooseProfession": "Choose nurse or physiotherapist.",

  // Privacy: sign-in methods
  "privacy.collectGoogle":
    "If you sign in with Google: your name, email address and profile photo from Google, used to sign you in and to show your photo to you. You can show your initials instead in Settings, or disconnect Google.",
  "privacy.collectPasskeys":
    "If you turn on fingerprint or face sign-in: a public key for your device. Your fingerprint or face never leaves your phone.",

  // Google sign-in refusals
  "signin.errUnverified":
    "Google hasn't verified this email address. Create the account with your email instead.",
  "signin.errAuthenticator":
    "Your account uses an authenticator app. Sign in with your password and code.",
  // Open requests, offers and cancellations (2026-11-28 design)
  "status:Getting offers": "Getting offers",
  "status:No deal yet": "No deal yet",
  "price.standardChip": "Standard",
  "price.lower": "Lower the price by Rs 100",
  "price.higher": "Raise the price by Rs 100",
  "price.quick": "Quick prices",
  "price.range": "Standard price {standard} · allowed {min} to {max}",
  "wiz.offers": "Get offers from professionals near you",
  "wiz.offersText":
    "Every matching professional sees your request and can accept your price or offer theirs. You choose, and the visit is confirmed at once. Open for {minutes} minutes.",
  "wiz.yourPrice": "Your price",
  "wiz.priceHint":
    "Professionals can accept it or offer their own price in the same range.",
  "wiz.offersFrom": "Offers from professionals near you",
  "wiz.yourPriceSummary": "{price} (standard {standard})",
  "wiz.cancelRuleNew":
    "Free to cancel until {hours} hours before the visit. Later, part of an online payment is kept for the professional.",
  "wiz.visitByOffers":
    "Professionals near you can send offers for {minutes} minutes. Nothing is confirmed until you choose one.",
  "wiz.postRequest": "Post request (open for {minutes} minutes)",
  "req.offersTitle": "Offers for your request",
  "req.noDealTitle": "No deal yet",
  "req.yourPrice": "Your price {price}",
  "req.openFor": "Open for {minutes} more minutes",
  "req.closing": "Closing now",
  "req.completed": "{count} visits completed",
  "req.cancelRate": "{percent}% cancellations",
  "req.acceptedYours": "Accepted your price",
  "req.choose": "Choose · {price}",
  "req.waiting":
    "Waiting for offers. You will be notified as each one arrives.",
  "req.counterTitle": "Your professional offered a different price",
  "req.counterText":
    "Choose it to confirm the visit at this price, or wait: they can still accept your price until their reply time ends.",
  "req.noDealText":
    "The time ended without a deal. Post it again (you can change your price) or ask your care team to find someone.",
  "req.repost": "Post again",
  "req.askTeam": "Ask the care team",
  "req.guideOffers":
    "Professionals near you can send offers. Choose one and your visit is confirmed at once.",
  "req.guideNoDeal":
    "No offer was chosen in time. Post again or ask your care team.",
  "cancel.request": "Cancel this request",
  "cancel.freeRequest": "Cancelling a request is free.",
  "cancel.freeVisit":
    "Cancelling now is free (more than {hours} hours before the visit). An online payment is refunded in full.",
  "cancel.lateVisit":
    "This visit starts in less than {hours} hours. If you paid online, {fee}% is kept for the professional and the rest is refunded.",
  "cancel.proReopen":
    "Your patient is told at once, and the visit goes back out to other professionals.",
  "cancel.proStrike":
    "This visit starts in less than {hours} hours, so cancelling now counts as a late cancellation. {limit} late cancellations in {days} days pause new requests for {pause} days.",
  "cancel.proSummary": "I can't make this visit",
  "cancel.confirm": "Cancel visit",
  "cancel.confirmRequest": "Cancel request",
  "cancel.reason": "Reason",
  "cancel.choose": "Choose a reason",
  "cancel.note": "A short note (optional)",
  "cancel.noteHint": "Needed if you choose Other.",
  "cancel.unsafeHint":
    "If you feel unsafe, choose Unsafe location: your care team is alerted and it never counts against you.",
  "reason:plans_changed": "My plans changed",
  "reason:found_other_care": "I found other care",
  "reason:hospitalised": "The patient was admitted to hospital",
  "reason:price_or_payment": "Price or payment",
  "reason:other": "Other",
  "reason:emergency": "Emergency",
  "reason:illness": "I am unwell",
  "reason:transport": "Transport problem",
  "reason:unsafe_location": "Unsafe location",
  "reason:schedule_conflict": "Schedule conflict",
  "openreq.title": "Open requests near you",
  "openreq.intro":
    "Accept the patient's price or offer your own. The patient chooses, and the visit is confirmed at once.",
  "openreq.empty":
    "No open requests match your areas and schedule right now. New ones appear here as soon as they are posted.",
  "openreq.urgent": "Urgent",
  "openreq.private": "Asked for you",
  "openreq.forPatient": "For {name}",
  "openreq.patientPrice": "Patient's price {price}",
  "openreq.standard": "Standard {price}",
  "openreq.closesIn": "Closes in {minutes} min",
  "openreq.accept": "Accept {price}",
  "openreq.offerOwn": "Offer my price",
  "openreq.note": "A short note for the patient (optional)",
  "openreq.notePlaceholder": "For example: 8 years of ICU experience",
  "openreq.send": "Send offer",
  "openreq.yourOffer": "Your offer: {price}",
  "openreq.withdraw": "Withdraw offer",
  "openreq.paused":
    "New requests are paused until {date} after late cancellations. Your confirmed visits are not affected.",
  "earn.cancellationFee": "late cancellation fee",
  "db.newRequestNear": "New request near you: {service}, {date}",
  "db.urgentRequestNear": "Urgent request near you: {service}, {date}",
  "db.requestBody":
    "Open your workspace to accept the price or offer your own.",
  "db.newOffer": "New offer: {amount} from {name}",
  "db.choseAnother": "The patient chose another offer",
  "db.patientCancelledRequest": "The patient cancelled this request",
  "db.proCancelledReopened":
    "Your professional cancelled. Your request is open for offers again",
  "db.proCancelledTeam":
    "Your professional cancelled. Your care team is finding someone",
  "db.lateFee": "Late cancellation fee for your visit: {amount}",
  "db.refundCancelled": "Refund for your cancelled visit: {amount}",
  "db.paused": "New requests are paused until {date} after late cancellations",
  "db.unpaused": "New requests are open to you again",
  "db.noLongerOpen": "This request is no longer open",
  "db.noLongerFree":
    "This professional is no longer free. Choose another offer",
  "db.priceRange": "Price outside the allowed range",
  "db.tooSoonOffers": "Visit too soon for offers",
  "db.tooManyChanges": "Too many offer changes. Try again later",
  "db.offerNote": "Keep the note under 200 characters",
  "db.noLiveOffer": "No live offer to withdraw",
  "db.stillOpen": "This request is still open",
  "db.chooseReason": "Choose a reason",
  "db.addNote": "Add a short note about the reason",
  "db.cancelNote": "Keep the note under 300 characters",
  "db.started": "This visit has already started",
  "db.courseCancel": "Cancel course visits from the care course page",
  "nav.requests": "Live requests",
} as const;

export type MessageKey = keyof typeof en;
