"use client";

import { RateForm as ExchangeRateForm } from "@/modules/currencies/components/rate-form";

/** A manual quotation is the next step when a foreign movement has no known rate. */
export const RateForm = ({
  currencies,
  date,
}: {
  currencies: string[];
  date: string;
}) => <ExchangeRateForm today={date} offered={currencies} />;
