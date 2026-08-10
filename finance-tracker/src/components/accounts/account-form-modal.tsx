"use client";

import { ReactNode, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { createAccount, updateAccount } from "@/actions/accounts";
import { CURRENCIES } from "@/lib/money";

const ACCOUNT_TYPES = [
  { value: "CURRENT", label: "Current account" },
  { value: "SAVINGS", label: "Savings" },
  { value: "CREDIT_CARD", label: "Credit card" },
  { value: "INVESTMENT", label: "Investment" },
  { value: "CASH", label: "Cash" },
  { value: "OTHER", label: "Other" },
];

export interface AccountEditTarget {
  id: string;
  name: string;
  institution: string;
  type: string;
  currency: string;
  openingBalance: number; // decimal
}

export function AccountFormModal({
  editTarget,
  buttonLabel,
  buttonVariant = "primary",
  buttonSize = "md",
}: {
  editTarget?: AccountEditTarget;
  buttonLabel?: ReactNode;
  buttonVariant?: "primary" | "secondary" | "ghost" | "danger";
  buttonSize?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const isEdit = !!editTarget;

  const [name, setName] = useState(editTarget?.name ?? "");
  const [institution, setInstitution] = useState(editTarget?.institution ?? "");
  const [type, setType] = useState(editTarget?.type ?? "CURRENT");
  const [currency, setCurrency] = useState(editTarget?.currency ?? "EUR");
  const [openingBalance, setOpeningBalance] = useState(String(editTarget?.openingBalance ?? 0));
  const [accountNumber, setAccountNumber] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      if (isEdit) {
        await updateAccount({
          id: editTarget!.id,
          name,
          institution,
          type: type as never,
          openingBalance: Number(openingBalance) || 0,
          ...(accountNumber ? { accountNumber } : {}),
        });
      } else {
        await createAccount({
          name,
          institution,
          type: type as never,
          currency,
          openingBalance: Number(openingBalance) || 0,
          accountNumber: accountNumber || undefined,
        });
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button variant={buttonVariant} size={buttonSize} onClick={() => setOpen(true)}>
        {isEdit ? <Pencil size={13} /> : <Plus size={15} />}
        {buttonLabel ?? (isEdit ? "Edit" : "Add account")}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={isEdit ? "Edit account" : "Add account"}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div>
            <Label>Account name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Current Account" required />
          </div>
          <div>
            <Label>Bank / institution</Label>
            <Input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="e.g. Intesa Sanpaolo" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Account type</Label>
              <Select value={type} onChange={(e) => setType(e.target.value)}>
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Currency</Label>
              <Select value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={isEdit}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label>Opening balance</Label>
            <Input type="number" step="0.01" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} />
          </div>
          <div>
            <Label>Account number / IBAN (optional, masked automatically)</Label>
            <Input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="Only the last 4 digits are stored" />
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Saving..." : isEdit ? "Save changes" : "Create account"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
