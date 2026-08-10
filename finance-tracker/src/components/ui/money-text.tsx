import clsx from "clsx";
import { formatMoney } from "@/lib/money";

/**
 * Income/expense are distinguished by sign AND color, never color alone —
 * the +/- prefix (via showSign) carries the meaning for anyone who can't
 * rely on hue.
 */
export function MoneyText({
  minor,
  currency,
  className,
  showSign = true,
  muted = false,
}: {
  minor: number;
  currency: string;
  className?: string;
  showSign?: boolean;
  muted?: boolean;
}) {
  const isNegative = minor < 0;
  const isPositive = minor > 0;
  return (
    <span
      className={clsx(
        "tabular-nums",
        !muted && isNegative && "text-[var(--expense)]",
        !muted && isPositive && showSign && "text-[var(--income)]",
        muted && "text-[var(--text-primary)]",
        className,
      )}
    >
      {formatMoney(minor, currency, { showSign })}
    </span>
  );
}
