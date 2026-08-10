export const dynamic = "force-dynamic";

import Link from "next/link";
import { listImportProfiles } from "@/actions/import";
import { ProfileList } from "@/components/import/profile-list";
import { ArrowLeft } from "lucide-react";

export default async function ImportProfilesPage() {
  const profiles = await listImportProfiles();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/import" className="mb-3 inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
          <ArrowLeft size={13} /> Back to import
        </Link>
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">Import profiles</h1>
        <p className="text-sm text-[var(--text-muted)]">Saved column mappings, reused automatically when a matching file is uploaded again.</p>
      </div>
      <ProfileList profiles={profiles} />
    </div>
  );
}
