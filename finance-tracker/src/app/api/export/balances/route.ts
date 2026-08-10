import { NextRequest } from "next/server";
import { getAllAccountBalances } from "@/lib/balances";
import { rowsToCsv, rowsToXlsx } from "@/lib/export";
import { fromMinorUnits } from "@/lib/money";

export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const accounts = await getAllAccountBalances();

  const rows = accounts.map((a) => ({
    Account: a.name,
    Institution: a.institution,
    Type: a.type,
    Currency: a.currency,
    Balance: fromMinorUnits(a.balance, a.currency),
    Status: a.isActive ? "Active" : "Inactive",
  }));

  const filename = `account-balances-${new Date().toISOString().slice(0, 10)}.${format}`;

  if (format === "xlsx") {
    const buffer = rowsToXlsx(rows, "Balances");
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }

  return new Response(rowsToCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"` },
  });
}
