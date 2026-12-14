/**
 * How the person pays for their AI: with a subscription (waiting costs nothing extra) or
 * per use through an API key (every turn the AI takes costs money). It decides whether the
 * AI is told to keep listening to the Godot chat after every task (subscription) or only
 * when the person asks for it (api).
 *
 * Chosen with `godot-wingman billing api|subscription` (saved in settings.json) or the
 * environment variable GODOT_WINGMAN_BILLING, which wins. Default: subscription.
 */
import { readSettings } from "./settings.ts";

export type Billing = "subscription" | "api";

export const BILLING_ENVIRONMENT_VARIABLE = "GODOT_WINGMAN_BILLING";
export const DEFAULT_BILLING: Billing = "subscription";

/** After this many empty waits in a row (about 15 minutes) an AI paid per use stops listening. */
export const API_MAXIMUM_EMPTY_WAITS = 20;

export function parseBilling(value: string | undefined): Billing | undefined {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "api" || normalized === "subscription") {
    return normalized;
  }
  return undefined;
}

export async function readBilling(
  environment: Record<string, string | undefined> = process.env,
): Promise<Billing> {
  return (
    parseBilling(environment[BILLING_ENVIRONMENT_VARIABLE]) ??
    (await readSettings()).billing ??
    DEFAULT_BILLING
  );
}
