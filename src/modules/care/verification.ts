/** What a professional should do next for their current verification status (SRS FR-013). */
export function verificationNextStep(status: string): string {
  switch (status) {
    case "Pending":
      return "Your application is with the care team for review. You'll be notified when a decision is recorded.";
    case "Resubmission Required":
      return "The care team needs more from you. Read the note below, then upload a new document or update and save your profile to send it back for review.";
    case "Verified":
      return "You're verified. Patients can find and request you once you add availability.";
    case "Rejected":
      return "Your application was not approved. Read the note below; you can update and save your profile to apply again.";
    case "Suspended":
      return "Your profile is suspended and hidden from patients. Contact the care team through Help & support.";
    default:
      return "Contact the care team through Help & support.";
  }
}
