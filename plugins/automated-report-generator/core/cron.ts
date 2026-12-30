export interface CronPreset {
  id: string;
  label: string;
  expression: string;
  description: string;
}

export const CRON_PRESETS: CronPreset[] = [
  {
    id: "daily-morning",
    label: "Daily 08:00 UTC",
    expression: "0 8 * * *",
    description: "Runs every day at 08:00 UTC before morning operations.",
  },
  {
    id: "weekly-monday",
    label: "Weekly Monday 09:00",
    expression: "0 9 * * 1",
    description: "Runs every Monday at 09:00 UTC for weekly executive review.",
  },
  {
    id: "month-end",
    label: "Monthly 1st 07:00",
    expression: "0 7 1 * *",
    description: "Runs on the 1st of every month for billing & compliance close.",
  },
  {
    id: "six-hourly",
    label: "Every 6 Hours",
    expression: "0 */6 * * *",
    description: "High-frequency operational pulse at 00:00, 06:00, 12:00, and 18:00 UTC.",
  },
];

export interface CronValidationResult {
  valid: boolean;
  error?: string;
  humanSummary: string;
}

function parseFieldValues(
  field: string,
  min: number,
  max: number
): Set<number> | null {
  const result = new Set<number>();
  const trimmed = field.trim();
  if (!trimmed) return null;

  const segments = trimmed.split(",");
  for (const segment of segments) {
    const stepSplit = segment.split("/");
    if (stepSplit.length > 2) return null;

    const rangePart = stepSplit[0];
    const step = stepSplit.length === 2 ? Number(stepSplit[1]) : 1;
    if (!Number.isInteger(step) || step < 1) return null;

    let start = min;
    let end = max;

    if (rangePart === "*") {
      start = min;
      end = max;
    } else if (rangePart.includes("-")) {
      const [sStr, eStr] = rangePart.split("-");
      start = Number(sStr);
      end = Number(eStr);
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < min ||
        end > max ||
        start > end
      ) {
        return null;
      }
    } else {
      const single = Number(rangePart);
      if (!Number.isInteger(single) || single < min || single > max) {
        return null;
      }
      start = single;
      end = stepSplit.length === 2 ? max : single;
    }

    for (let v = start; v <= end; v += step) {
      result.add(v);
    }
  }

  return result.size > 0 ? result : null;
}

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function validateCronExpression(expression: string): CronValidationResult {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) {
    return {
      valid: false,
      error: "Cron expression must contain exactly 5 space-separated fields (min hour dom month dow).",
      humanSummary: "Invalid schedule expression",
    };
  }

  const [minStr, hourStr, domStr, monthStr, dowStr] = parts;
  const minutes = parseFieldValues(minStr, 0, 59);
  const hours = parseFieldValues(hourStr, 0, 23);
  const doms = parseFieldValues(domStr, 1, 31);
  const months = parseFieldValues(monthStr, 1, 12);
  const dows = parseFieldValues(dowStr, 0, 6);

  if (!minutes) {
    return { valid: false, error: "Invalid minute field (0-59).", humanSummary: "Invalid minute field" };
  }
  if (!hours) {
    return { valid: false, error: "Invalid hour field (0-23).", humanSummary: "Invalid hour field" };
  }
  if (!doms) {
    return { valid: false, error: "Invalid day-of-month field (1-31).", humanSummary: "Invalid day-of-month field" };
  }
  if (!months) {
    return { valid: false, error: "Invalid month field (1-12).", humanSummary: "Invalid month field" };
  }
  if (!dows) {
    return { valid: false, error: "Invalid day-of-week field (0-6, Sun=0).", humanSummary: "Invalid day-of-week field" };
  }

  // Friendly human summary
  const matchedPreset = CRON_PRESETS.find((p) => p.expression === expression.trim());
  if (matchedPreset) {
    return { valid: true, humanSummary: matchedPreset.label };
  }

  const pad2 = (n: number) => String(n).padStart(2, "0");
  const timeText =
    hours.size === 1 && minutes.size === 1
      ? `${pad2(Array.from(hours)[0])}:${pad2(Array.from(minutes)[0])} UTC`
      : hourStr.startsWith("*/")
      ? `Every ${hourStr.slice(2)}h at :${pad2(Array.from(minutes)[0])}`
      : minStr.startsWith("*/")
      ? `Every ${minStr.slice(2)} min`
      : `Custom (${minStr} ${hourStr})`;

  if (domStr === "*" && monthStr === "*" && dowStr === "*") {
    return { valid: true, humanSummary: `Daily at ${timeText}` };
  }
  if (domStr === "*" && monthStr === "*" && dowStr !== "*") {
    const dayNames = Array.from(dows)
      .sort((a, b) => a - b)
      .map((d) => WEEKDAY_NAMES[d])
      .join(", ");
    return { valid: true, humanSummary: `${dayNames} at ${timeText}` };
  }
  if (domStr !== "*" && monthStr === "*" && dowStr === "*") {
    return { valid: true, humanSummary: `Day ${domStr} monthly at ${timeText}` };
  }

  return { valid: true, humanSummary: `Cron (${expression.trim()}) UTC` };
}

/**
 * Deterministically computes the next N UTC timestamps matching a 5-field cron expression.
 */
export function computeNextCronRuns(
  expression: string,
  count = 3,
  fromDate: Date = new Date()
): string[] {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) return [];

  const [minStr, hourStr, domStr, monthStr, dowStr] = parts;
  const minutes = parseFieldValues(minStr, 0, 59);
  const hours = parseFieldValues(hourStr, 0, 23);
  const doms = parseFieldValues(domStr, 1, 31);
  const months = parseFieldValues(monthStr, 1, 12);
  const dows = parseFieldValues(dowStr, 0, 6);

  if (!minutes || !hours || !doms || !months || !dows) return [];

  const runs: string[] = [];
  const cursor = new Date(fromDate.getTime());
  cursor.setUTCSeconds(0, 0);
  cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);

  const maxIterations = 60 * 24 * 366; // up to 1 year lookahead
  let iterations = 0;

  while (runs.length < count && iterations < maxIterations) {
    iterations += 1;

    const month = cursor.getUTCMonth() + 1;
    if (!months.has(month)) {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
      cursor.setUTCHours(0, 0, 0, 0);
      continue;
    }

    const dom = cursor.getUTCDate();
    const dow = cursor.getUTCDay();
    const domMatches = doms.has(dom);
    const dowMatches = dows.has(dow);
    const dayMatches =
      domStr === "*" && dowStr === "*"
        ? true
        : domStr === "*"
        ? dowMatches
        : dowStr === "*"
        ? domMatches
        : domMatches || dowMatches;

    if (!dayMatches) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      cursor.setUTCHours(0, 0, 0, 0);
      continue;
    }

    const hour = cursor.getUTCHours();
    if (!hours.has(hour)) {
      cursor.setUTCHours(cursor.getUTCHours() + 1, 0, 0, 0);
      continue;
    }

    const minute = cursor.getUTCMinutes();
    if (minutes.has(minute)) {
      runs.push(cursor.toISOString());
    }

    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
  }

  return runs;
}
