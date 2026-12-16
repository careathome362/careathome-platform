import type { Report } from "@/modules/care/types";
import { RecordView } from "./record-view";
export function ReportView({ report }: { report: Report }) {
  const ai = report.adapter.startsWith("ai:");
  return (
    <article className="report-paper">
      <header className="report-heading">
        <p className="eyebrow">CAREATHOME · PERSONAL CARE REPORT</p>
        <h2>{report.title}</h2>
        <p>
          {report.period_start} — {report.period_end}
        </p>
        <p>
          {report.reviewed_at
            ? "Reviewed for export"
            : "Draft · Review source records before exporting"}
        </p>
      </header>
      {ai && (
        <p className="notice" data-testid="ai-label">
          AI-written summary ({report.adapter.slice(3)}). It can contain
          mistakes. Check it against the visit records below; it is not a
          diagnosis, prescription or prediction.
        </p>
      )}
      <div className="report-summary">{report.summary}</div>
      <p className="security-note">
        {ai
          ? "Machine-generated from the visit records listed below, which are unchanged. "
          : "This is a deterministic summary of recorded visits. "}
        It is not a diagnosis or medical recommendation. Patient-reported
        experience is labelled separately from provider observations.
      </p>
      {report.source_records.map((r, i) => (
        <RecordView key={r.id ?? i} record={r} />
      ))}
      <small>
        {ai ? "Summary written by an AI service" : "Generated locally"} ·{" "}
        {report.adapter} · Confidential care information
      </small>
    </article>
  );
}
