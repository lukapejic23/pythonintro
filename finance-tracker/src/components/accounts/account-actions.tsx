"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";
import { AccountFormModal, type AccountEditTarget } from "@/components/accounts/account-form-modal";
import { updateAccount, deleteAccount } from "@/actions/accounts";
import { Trash2 } from "lucide-react";

export function AccountActions({ account, transactionCount }: { account: AccountEditTarget & { isActive: boolean }; transactionCount: number }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function toggleActive() {
    startTransition(async () => {
      await updateAccount({ id: account.id, isActive: !account.isActive });
      router.refresh();
    });
  }

  function handleDelete() {
    if (transactionCount > 0) {
      if (!confirm(`This account has ${transactionCount} transaction(s). Deleting it will permanently delete them too. Continue?`)) return;
    } else if (!confirm("Delete this account?")) {
      return;
    }
    startTransition(async () => {
      await deleteAccount(account.id);
      router.push("/accounts");
    });
  }

  return (
    <div className="flex items-center gap-2">
      <AccountFormModal editTarget={account} buttonLabel="Edit" buttonVariant="secondary" buttonSize="sm" />
      <Button variant="secondary" size="sm" onClick={toggleActive} disabled={pending}>
        {account.isActive ? "Deactivate" : "Activate"}
      </Button>
      <Button variant="danger" size="sm" onClick={handleDelete} disabled={pending}>
        <Trash2 size={13} /> Delete
      </Button>
    </div>
  );
}
