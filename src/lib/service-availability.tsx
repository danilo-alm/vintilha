"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { ProductConnectorId } from "@/modules/connectors/ports";

/**
 * What the server said about each optional service. null: it could not be read, and the interface
 * keeps offering everything, because each screen still explains its own failure.
 */
export type ServiceAvailability = Record<ProductConnectorId, boolean> | null;

const Context = createContext<ServiceAvailability>(null);

export function ServiceAvailabilityProvider({
  value,
  children,
}: {
  value: ServiceAvailability;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** False only when the server confirmed that the service is off. */
export const useServiceOffered = (service: ProductConnectorId) =>
  useContext(Context)?.[service] !== false;
