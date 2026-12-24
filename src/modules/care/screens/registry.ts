import { BookingsSection } from "./bookings";
import { RecordsSection } from "./records";
import { ReportsSection } from "./reports";
import { PaymentsSection } from "./payments";
import { ReviewsSection } from "./reviews";
import { SupportSection } from "./support";
import { NotificationsSection } from "./notifications";
import { ProfileSection } from "./profile";
import { ScheduleSection } from "./schedule";
import { SettingsSection } from "./settings";
import { ProvidersSection } from "./providers";
import { UsersSection } from "./users";
import { ServicesSection } from "./services";
import { AuditSection } from "./audit";
import { CoursesSection } from "./courses";
import { MessagesSection } from "./messages";
import { ConcernsSection } from "./concerns";
import { EarningsSection } from "./earnings";
import { PayoutsSection } from "./payouts";
import { CommissionSection } from "./commission";
import { CollectionsSection } from "./collections";
import { RequestsSection } from "./requests";
import { SharedSection } from "./shared";
import { BusinessSection } from "./business";
import { ProgressSection } from "./progress";
import { SearchSection } from "./search";
import { PrivacySection } from "./privacy";
import { FamilySection } from "./family";
import { BrandSection } from "./brand";
import { SmsSection } from "./sms";
import type { ReactNode } from "react";
import type { SectionProps } from "./types";
// Navigation visibility is supplementary; database RLS remains authoritative.
export const dashboardSections: Record<
  string,
  {
    roles: readonly import("../types").Profile["role"][];
    render: (props: SectionProps) => Promise<ReactNode>;
  }
> = {
  bookings: {
    roles: ["patient", "provider", "admin"],
    render: BookingsSection,
  },
  courses: {
    roles: ["patient", "provider", "admin"],
    render: CoursesSection,
  },
  messages: { roles: ["patient", "provider"], render: MessagesSection },
  concerns: { roles: ["admin"], render: ConcernsSection },
  requests: { roles: ["admin"], render: RequestsSection },
  progress: { roles: ["patient"], render: ProgressSection },
  family: { roles: ["patient", "provider"], render: FamilySection },
  search: { roles: ["admin"], render: SearchSection },
  privacy: { roles: ["admin"], render: PrivacySection },
  records: { roles: ["patient", "provider"], render: RecordsSection },
  reports: { roles: ["patient", "provider"], render: ReportsSection },
  payments: { roles: ["patient", "admin"], render: PaymentsSection },
  earnings: { roles: ["provider"], render: EarningsSection },
  payouts: { roles: ["admin"], render: PayoutsSection },
  commission: { roles: ["provider"], render: CommissionSection },
  collections: { roles: ["admin"], render: CollectionsSection },
  reviews: { roles: ["patient", "provider", "admin"], render: ReviewsSection },
  support: { roles: ["patient", "provider", "admin"], render: SupportSection },
  notifications: {
    roles: ["patient", "provider", "admin", "doctor", "owner"],
    render: NotificationsSection,
  },
  profile: { roles: ["patient", "provider"], render: ProfileSection },
  schedule: { roles: ["provider"], render: ScheduleSection },
  settings: {
    roles: ["patient", "provider", "admin", "doctor", "owner"],
    render: SettingsSection,
  },
  brand: { roles: ["admin"], render: BrandSection },
  sms: { roles: ["admin"], render: SmsSection },
  providers: { roles: ["admin"], render: ProvidersSection },
  users: { roles: ["admin"], render: UsersSection },
  services: { roles: ["admin"], render: ServicesSection },
  audit: { roles: ["admin"], render: AuditSection },
  // Optional SRS roles: doctors read shared reports; owners see business totals.
  shared: { roles: ["doctor"], render: SharedSection },
  business: { roles: ["owner", "admin"], render: BusinessSection },
};
