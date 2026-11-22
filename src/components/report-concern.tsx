import { ActionForm } from "@/components/care-ui";
import { concernCategories } from "@/modules/concerns/categories";

/** "Report a concern" about a visit, a care course or a chat (SRS FR-041, NFR-010). */
export function ReportConcern({
  booking,
  course,
  thread,
  back,
  label = "Report a concern",
}: {
  booking?: string;
  course?: string;
  thread?: string;
  back: string;
  label?: string;
}) {
  return (
    <details className="security-item">
      <summary>{label}</summary>
      <ActionForm
        op="report_concern"
        fields={{
          p_booking: booking ?? "",
          p_course: course ?? "",
          p_thread: thread ?? "",
        }}
        back={back}
        label="Send report"
        variant="outline"
      >
        <label>
          What is it about?
          <select name="p_category" required defaultValue="">
            <option value="" disabled>
              Choose a category
            </option>
            {concernCategories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
        <label>
          What happened?
          <textarea
            name="p_description"
            minLength={10}
            maxLength={2000}
            rows={4}
            dir="auto"
            required
          />
        </label>
        <p className="hint">
          In an emergency, call Rescue 1122 first. Only the care team sees this
          report; the other person is not told who reported it.
        </p>
      </ActionForm>
    </details>
  );
}
