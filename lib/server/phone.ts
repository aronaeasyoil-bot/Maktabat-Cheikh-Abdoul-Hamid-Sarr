import "server-only";
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";
import { COUNTRIES } from "../countries.ts";
import { ApiError } from "./db.ts";
import { str } from "./http.ts";

/** Numéro vérifié d'après les règles du pays choisi, puis enregistré sous une seule forme : +221771234567. */
export function phoneOf(v: unknown, country: unknown): { tel: string; country: string; show: string } {
  const raw = str(v, 40, "invalid_phone").replace(/^00/, "+"), iso = typeof country === "string" && COUNTRIES.some((c) => c.iso === country) ? country : "SN";
  const p = parsePhoneNumberFromString(raw, { defaultCountry: iso as CountryCode, extract: false });
  if (!p?.isValid()) throw new ApiError(400, "invalid_phone");
  return { tel: p.number, country: p.country ?? iso, show: p.formatInternational() };
}
