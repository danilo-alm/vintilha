export const payeesHref = "/app/transactions/payees";

/** The page of one payee. The name goes in the query because it may hold any character. */
export const payeeHref = (name: string) =>
  `${payeesHref}/view?${new URLSearchParams({ name })}`;
