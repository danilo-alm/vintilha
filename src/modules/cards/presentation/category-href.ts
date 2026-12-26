/** The purchases of a card in one category; `uncategorizedCategory` for those without one. */
export const cardCategoryHref = (cardId: string, categoryId: string) =>
  `/app/cards/${cardId}?${new URLSearchParams({ category: categoryId })}`;
