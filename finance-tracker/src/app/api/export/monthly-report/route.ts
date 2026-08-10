import { NextRequest } from "next/server";
import { getMonthlyReport } from "@/lib/analytics";
import { getSettings } from "@/actions/settings";
import { rowsToCsv, rowsToXlsx } from "@/lib/export";
import { fromMinorUnits } from "@/lib/money";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const now = new Date();
  const year = Number(sp.get("year")) || now.getUTCFullYear();
  const month = Number(sp.get("month")) || now.getUTCMonth() + 1;
  const format = sp.get("format") === "xlsx" ? "xlsx" : "csv";

  const settings = await getSettings();
  const report = await getMonthlyReport(year, month, settings.baseCurrency);

  const rows = [
    { Metric: "Income", Value: fromMinorUnits(report.income, settings.baseCurrency), Currency: settings.baseCurrency },
    { Metric: "Expenses", Value: fromMinorUnits(report.expenses, settings.baseCurrency), Currency: settings.baseCurrency },
    { Metric: "Savings", Value: fromMinorUnits(report.savings, settings.baseCurrency), Currency: settings.baseCurrency },
    { Metric: "Savings rate (%)", Value: Math.round(report.savingsRate * 100), Currency: "" },
    ...report.topCategories.map((c, i) => ({
      Metric: `Top category #${i + 1}: ${c.name}`,
      Value: fromMinorUnits(c.amount, settings.baseCurrency),
      Currency: settings.baseCurrency,
    })),
  ];

  const filename = `monthly-report-${year}-${String(month).padStart(2, "0")}.${format}`;

  if (format === "xlsx") {
    const buffer = rowsToXlsx(rows, "Monthly Report");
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
