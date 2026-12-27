/**
 * What the app's engine (Hermes) lacks and the shared code uses: plurals, names of currencies,
 * relative time and lists. Only the two languages of the product, and first of all the imports.
 */
import "@formatjs/intl-getcanonicallocales/polyfill.js";
import "@formatjs/intl-locale/polyfill.js";
import "@formatjs/intl-pluralrules/polyfill-force.js";
import "@formatjs/intl-pluralrules/locale-data/pt.js";
import "@formatjs/intl-pluralrules/locale-data/en.js";
import "@formatjs/intl-displaynames/polyfill-force.js";
import "@formatjs/intl-displaynames/locale-data/pt.js";
import "@formatjs/intl-displaynames/locale-data/en.js";
import "@formatjs/intl-relativetimeformat/polyfill-force.js";
import "@formatjs/intl-relativetimeformat/locale-data/pt.js";
import "@formatjs/intl-relativetimeformat/locale-data/en.js";
import "@formatjs/intl-listformat/polyfill-force.js";
import "@formatjs/intl-listformat/locale-data/pt.js";
import "@formatjs/intl-listformat/locale-data/en.js";
import { getRandomValues, randomUUID } from "expo-crypto";
import { formatRange } from "./date-range";
import { decimalOf, numberParts } from "./number-parts";

Intl.DateTimeFormat.prototype.formatRange ??= function (from, to) {
  return formatRange(this, from as Date, to as Date);
};
Intl.NumberFormat.prototype.formatToParts ??= function (value) {
  return numberParts(
    this.format(value as number),
    decimalOf(this.resolvedOptions().locale),
  );
};
globalThis.crypto ??= { getRandomValues, randomUUID } as unknown as Crypto;
