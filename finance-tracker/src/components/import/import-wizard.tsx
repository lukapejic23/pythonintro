"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardBody, CardHeader, Button, Input, Label, Select, Badge } from "@/components/ui/primitives";
import { UploadCloud, AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
import { analyzeImportFile, checkDuplicates, commitImport, saveImportProfile, type AnalyzeResultDto, type DuplicateCheckRow } from "@/actions/import";
import { createAccount } from "@/actions/accounts";
import type { ColumnRole } from "@/lib/import/types";
import { COLUMN_ROLE_LABELS } from "@/lib/import/types";
import { CURRENCIES } from "@/lib/money";

interface AccountOption {
  id: string;
  name: string;
  institution: string;
  currency: string;
}

const ROLES: ColumnRole[] = ["date", "valueDate", "description", "merchant", "debit", "credit", "amount", "currency", "balance", "referenceId", "category", "ignore"];

type Step = "upload" | "mapping" | "review" | "result";

export function ImportWizard({ accounts }: { accounts: AccountOption[] }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("upload");
  const [uploading, setUploading] = useState(false);
  const [filename, setFilename] = useState("");
  const [analysis, setAnalysis] = useState<AnalyzeResultDto | null>(null);
  const [columns, setColumns] = useState<Record<number, ColumnRole>>({});
  const [decimalFormat, setDecimalFormat] = useState<"EU" | "US">("EU");
  const [dateFormat, setDateFormat] = useState("");
  const [invertSign, setInvertSign] = useState(false);

  const [accountId, setAccountId] = useState("");
  const [newAccountMode, setNewAccountMode] = useState(false);
  const [newAccountName, setNewAccountName] = useState("");
  const [newAccountInstitution, setNewAccountInstitution] = useState("");
  const [newAccountCurrency, setNewAccountCurrency] = useState("EUR");
  const [localAccounts, setLocalAccounts] = useState(accounts);

  const [checking, setChecking] = useState(false);
  const [dupRows, setDupRows] = useState<DuplicateCheckRow[]>([]);
  const [rowErrors, setRowErrors] = useState<{ row: number; reason: string }[]>([]);
  const [skipRows, setSkipRows] = useState<Set<number>>(new Set());

  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof commitImport>> | null>(null);
  const [saveProfileName, setSaveProfileName] = useState("");
  const [saveProfileInstitution, setSaveProfileInstitution] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);

  const selectedAccount = localAccounts.find((a) => a.id === accountId);

  async function handleFile(file: File) {
    setUploading(true);
    setFilename(file.name);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await analyzeImportFile(formData);
      setAnalysis(res);
      setColumns(res.mapping.columns);
      setDecimalFormat(res.mapping.decimalFormat);
      if (res.matchedProfile) {
        setColumns(res.matchedProfile.columnMapping.columns);
        setDecimalFormat(res.matchedProfile.columnMapping.decimalFormat as "EU" | "US");
        setDateFormat(res.matchedProfile.dateFormat ?? "");
        if (res.matchedProfile.accountId) setAccountId(res.matchedProfile.accountId);
      }
      setStep("mapping");
    } finally {
      setUploading(false);
    }
  }

  async function ensureAccount(): Promise<string> {
    if (!newAccountMode) return accountId;
    const acc = await createAccount({
      name: newAccountName, institution: newAccountInstitution,
      type: "CURRENT" as never, currency: newAccountCurrency, openingBalance: 0,
    });
    setLocalAccounts((prev) => [...prev, { id: acc.id, name: acc.name, institution: acc.institution, currency: acc.currency }]);
    setAccountId(acc.id);
    setNewAccountMode(false);
    return acc.id;
  }

  async function goToReview() {
    if (!analysis) return;
    const accId = await ensureAccount();
    if (!accId) {
      alert("Choose or create an account first.");
      return;
    }
    const account = localAccounts.find((a) => a.id === accId) ?? { currency: newAccountCurrency };
    setChecking(true);
    try {
      const mapping = { columns, decimalFormat, dateFormat: dateFormat || undefined, invertSign };
      const res = await checkDuplicates(accId, analysis.parsed, mapping, account.currency);
      setDupRows(res.duplicates);
      setRowErrors(res.errors);
      setSkipRows(new Set(res.duplicates.filter((d) => d.isDuplicate).map((d) => d.row)));
      setStep("review");
    } finally {
      setChecking(false);
    }
  }

  async function doImport() {
    if (!analysis) return;
    setImporting(true);
    try {
      const mapping = { columns, decimalFormat, dateFormat: dateFormat || undefined, invertSign };
      const res = await commitImport({
        filename, accountId, parsed: analysis.parsed, mapping,
        skipRows: Array.from(skipRows),
      });
      setResult(res);
      setStep("result");
      router.refresh();
    } finally {
      setImporting(false);
    }
  }

  async function persistProfile() {
    if (!analysis) return;
    await saveImportProfile({
      name: saveProfileName || selectedAccount?.institution || "Import profile",
      institution: saveProfileInstitution || selectedAccount?.institution || "Unknown",
      headerSignature: analysis.headerSignature,
      columnMapping: { columns, decimalFormat, dateFormat: dateFormat || undefined, invertSign },
      dateFormat: dateFormat || undefined,
      decimalFormat,
      accountId,
    });
    setProfileSaved(true);
  }

  function resetWizard() {
    setStep("upload");
    setAnalysis(null);
    setResult(null);
    setDupRows([]);
    setRowErrors([]);
    setSkipRows(new Set());
    setProfileSaved(false);
  }

  const duplicateCount = useMemo(() => dupRows.filter((d) => d.isDuplicate).length, [dupRows]);
  const newCount = dupRows.length - duplicateCount;

  return (
    <div className="flex flex-col gap-5">
      <ol className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        {(["upload", "mapping", "review", "result"] as Step[]).map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold ${step === s ? "bg-[var(--accent)] text-white" : "bg-[var(--surface-2)] text-[var(--text-muted)]"}`}>
              {i + 1}
            </span>
            <span className={step === s ? "text-[var(--text-primary)]" : ""}>
              {{ upload: "Upload file", mapping: "Map columns", review: "Review & duplicates", result: "Done" }[s]}
            </span>
            {i < 3 && <ArrowRight size={11} />}
          </li>
        ))}
      </ol>

      {step === "upload" && (
        <Card>
          <CardBody>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-[var(--border-strong)] px-6 py-16 text-center hover:border-[var(--accent)]">
              <UploadCloud size={30} className="text-[var(--text-muted)]" />
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {uploading ? "Analyzing file..." : "Click to upload a bank statement"}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">CSV, XLSX, or XLS — parsed locally by this app, never sent anywhere else</p>
              </div>
              <input
                type="file"
                accept=".csv,.xlsx,.xls,text/csv"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                }}
              />
            </label>
          </CardBody>
        </Card>
      )}

      {step === "mapping" && analysis && (
        <>
          {analysis.matchedProfile && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-sm text-[var(--accent)]">
              <CheckCircle2 size={15} /> Recognized as <strong>{analysis.matchedProfile.name}</strong> — mapping pre-filled from your saved profile.
            </div>
          )}

          <Card>
            <CardHeader title="Account & currency" />
            <CardBody className="flex flex-wrap items-end gap-3">
              {!newAccountMode ? (
                <>
                  <div className="w-64">
                    <Label>Which account does this statement belong to?</Label>
                    <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                      <option value="">Select an account...</option>
                      {localAccounts.map((a) => (
                        <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                      ))}
                    </Select>
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={() => setNewAccountMode(true)}>+ New account</Button>
                </>
              ) : (
                <>
                  <div className="w-48">
                    <Label>New account name</Label>
                    <Input value={newAccountName} onChange={(e) => setNewAccountName(e.target.value)} />
                  </div>
                  <div className="w-48">
                    <Label>Institution</Label>
                    <Input value={newAccountInstitution} onChange={(e) => setNewAccountInstitution(e.target.value)} />
                  </div>
                  <div className="w-32">
                    <Label>Currency</Label>
                    <Select value={newAccountCurrency} onChange={(e) => setNewAccountCurrency(e.target.value)}>
                      {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </Select>
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={() => setNewAccountMode(false)}>Cancel</Button>
                </>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Preview" subtitle={`First ${analysis.preview.length} rows`} />
            <CardBody className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    {analysis.parsed.headers.map((h, i) => (
                      <th key={i} className="min-w-32 px-2 py-1 text-left align-top">
                        <p className="mb-1 font-medium text-[var(--text-primary)]">{h}</p>
                        <Select value={columns[i] ?? "ignore"} onChange={(e) => setColumns((c) => ({ ...c, [i]: e.target.value as ColumnRole }))} className="text-xs">
                          {ROLES.map((r) => <option key={r} value={r}>{COLUMN_ROLE_LABELS[r]}</option>)}
                        </Select>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {analysis.preview.slice(0, 8).map((row, ri) => (
                    <tr key={ri} className="border-t border-[var(--border-strong)]">
                      {row.map((cell, ci) => (
                        <td key={ci} className="px-2 py-1.5 text-[var(--text-secondary)]">{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Number & date format" />
            <CardBody className="flex flex-wrap items-end gap-3">
              <div className="w-48">
                <Label>Decimal format</Label>
                <Select value={decimalFormat} onChange={(e) => setDecimalFormat(e.target.value as "EU" | "US")}>
                  <option value="EU">European — 1.234,56</option>
                  <option value="US">US — 1,234.56</option>
                </Select>
              </div>
              <div className="w-48">
                <Label>Date format (optional hint)</Label>
                <Input value={dateFormat} onChange={(e) => setDateFormat(e.target.value)} placeholder="e.g. dd/MM/yyyy" />
              </div>
              <label className="mb-2 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <input type="checkbox" checked={invertSign} onChange={(e) => setInvertSign(e.target.checked)} />
                Invert amount sign (use if expenses appear positive)
              </label>
            </CardBody>
          </Card>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={resetWizard}>Start over</Button>
            <Button onClick={goToReview} disabled={checking || (!accountId && !newAccountMode)}>
              {checking ? "Checking for duplicates..." : "Continue"}
            </Button>
          </div>
        </>
      )}

      {step === "review" && analysis && (
        <>
          <Card>
            <CardHeader title="Import summary" />
            <CardBody>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <SummaryStat label="Rows detected" value={analysis.parsed.rows.length} />
                <SummaryStat label="New transactions" value={newCount} tone="good" />
                <SummaryStat label="Potential duplicates" value={duplicateCount} tone="warning" />
                <SummaryStat label="Invalid rows" value={rowErrors.length} tone="critical" />
              </div>
            </CardBody>
          </Card>

          {duplicateCount > 0 && (
            <Card>
              <CardHeader
                title="Possible duplicates"
                subtitle="These look like they may already exist. Choose which to skip."
                action={
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setSkipRows(new Set(dupRows.filter((d) => d.isDuplicate).map((d) => d.row)))}>Skip all</Button>
                    <Button size="sm" variant="secondary" onClick={() => setSkipRows(new Set())}>Import all anyway</Button>
                  </div>
                }
              />
              <CardBody className="max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[var(--text-muted)]">
                      <th className="py-1.5 pr-3">Row</th>
                      <th className="py-1.5 pr-3">Reason</th>
                      <th className="py-1.5">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dupRows.filter((d) => d.isDuplicate).map((d) => (
                      <tr key={d.row} className="border-t border-[var(--border-strong)]">
                        <td className="py-1.5 pr-3">{d.row}</td>
                        <td className="py-1.5 pr-3 text-[var(--text-secondary)]">{d.reason}</td>
                        <td className="py-1.5">
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={skipRows.has(d.row)}
                              onChange={(e) => {
                                setSkipRows((prev) => {
                                  const next = new Set(prev);
                                  if (e.target.checked) next.add(d.row); else next.delete(d.row);
                                  return next;
                                });
                              }}
                            />
                            Skip
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          )}

          {rowErrors.length > 0 && (
            <Card>
              <CardHeader title="Rows that could not be imported" />
              <CardBody className="max-h-64 overflow-y-auto">
                <ul className="flex flex-col gap-1.5 text-xs">
                  {rowErrors.map((e, i) => (
                    <li key={i} className="flex items-start gap-2 text-[var(--text-secondary)]">
                      <AlertTriangle size={13} className="mt-0.5 shrink-0 text-[var(--status-critical)]" />
                      Row {e.row} could not be imported. Reason: {e.reason}
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setStep("mapping")}>Back</Button>
            <Button onClick={doImport} disabled={importing}>{importing ? "Importing..." : `Import ${newCount + duplicateCount - skipRows.size} transactions`}</Button>
          </div>
        </>
      )}

      {step === "result" && result && (
        <>
          <Card>
            <CardBody className="flex flex-col items-center gap-3 py-10 text-center">
              <CheckCircle2 size={36} className="text-[var(--status-good)]" />
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">Import complete</h2>
              <div className="grid grid-cols-3 gap-6">
                <SummaryStat label="Imported" value={result.imported} tone="good" />
                <SummaryStat label="Duplicates skipped" value={result.duplicatesSkipped} tone="warning" />
                <SummaryStat label="Errors" value={result.errorCount} tone="critical" />
              </div>
            </CardBody>
          </Card>

          {!profileSaved && (
            <Card>
              <CardHeader title="Save this mapping as an import profile" subtitle="So future files from this bank are recognized automatically" />
              <CardBody className="flex flex-wrap items-end gap-3">
                <div className="w-48">
                  <Label>Profile name</Label>
                  <Input value={saveProfileName} onChange={(e) => setSaveProfileName(e.target.value)} placeholder={selectedAccount?.institution ?? "e.g. Intesa Sanpaolo"} />
                </div>
                <div className="w-48">
                  <Label>Institution</Label>
                  <Input value={saveProfileInstitution} onChange={(e) => setSaveProfileInstitution(e.target.value)} placeholder={selectedAccount?.institution ?? ""} />
                </div>
                <Button variant="secondary" onClick={persistProfile}>Save profile</Button>
              </CardBody>
            </Card>
          )}
          {profileSaved && <Badge tone="good">Profile saved — future uploads from this bank will auto-map.</Badge>}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={resetWizard}>Import another file</Button>
            <Button onClick={() => router.push("/transactions")}>View transactions</Button>
          </div>
        </>
      )}
    </div>
  );
}

function SummaryStat({ label, value, tone }: { label: string; value: number; tone?: "good" | "warning" | "critical" }) {
  const color = tone === "good" ? "var(--status-good-text)" : tone === "warning" ? "var(--status-warning)" : tone === "critical" ? "var(--status-critical)" : "var(--text-primary)";
  return (
    <div>
      <p className="text-xs text-[var(--text-muted)]">{label}</p>
      <p className="text-xl font-semibold tabular-nums" style={{ color }}>{value}</p>
    </div>
  );
}
