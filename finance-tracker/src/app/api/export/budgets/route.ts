import { NextRequest } from "next/server";
import { getBudgetStatuses } from "@/lib/budgets";
import { rowsToCsv, rowsToXlsx } from "@/lib/export";
import { fromMinorUnits } from "@/lib/money";

export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const statuses = await getBudgetStatuses();

  const rows = statuses.map((s) => ({
    Category: s.name,
    Budget: fromMinorUnits(s.budget, s.currency),
    Spent: fromMinorUnits(s.spent, s.currency),
    Remaining: fromMinorUnits(s.remaining, s.currency),
    Currency: s.currency,
    "Percent used": Math.round(s.percentUsed * 100),
    "Projected spend": fromMinorUnits(s.projectedSpend, s.currency),
    "Period start": s.periodStart.toISOString().slice(0, 10),
    "Period end": s.periodEnd.toISOString().slice(0, 10),
  }));

  const filename = `budgets-${new Date().toISOString().slice(0, 10)}.${format}`;

  if (format === "xlsx") {
    const buffer = rowsToXlsx(rows, "Budgets");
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
