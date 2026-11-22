// Database messages that are safe to show after a care action; anything else gets a general message.
export function safeError(raw: string): string {
  const allowed = [
    "Not permitted",
    "Administrator verification required",
    "Provider is ineligible or unavailable for this visit",
    "Visit can start within 30 minutes of its scheduled time",
    "No authorised session records in this period",
    "Provider unavailable at the new time",
    "Cancellation cutoff reached. Contact support.",
    "Reassign confirmed visits before adding time off",
    "Reassign or cancel associated visits first",
    "Complete profile, eligible service and current credential required",
    "Verify your authenticator before requiring MFA",
    "Professional unavailable",
    "Visit too soon for a decision",
    "Request is no longer open",
    "You are no longer available for this visit",
    "This professional already declined this visit",
    "Reason is required",
    "Booking must be in an assignment queue with a future time and reason",
    "Choose 1 to 3 weekdays",
    "Choose 2 to 12 visits",
    "Start on one of the chosen weekdays",
    "Choose a course within 180 days",
    "Use the course actions for this visit",
    "Reschedule course visits after the professional accepts",
    "Choose a category and describe the concern in 10 to 2,000 characters",
    "You can report at most 5 concerns a day",
    "You can only report visits, courses or chats you are part of",
    "Invalid status change",
    "An outcome note is required",
    "This professional does not match the requested gender",
    "Choose a female or male professional, or no preference",
    "Location must be a valid position",
    "SOS is available from 1 hour before to 2 hours after the visit",
    "Add up to 2 emergency contacts",
    "Check the emergency contact details",
  ];
  return allowed.includes(raw)
    ? raw
    : "Unable to save. Check the fields, your access, and the current visit status. An overlapping time or duplicate entry may already exist.";
}
