export interface BrowseCategory {
  id: string;
  slug: string;
  name: string;
}

export interface BrowseProduct {
  id: string;
  category_id: string;
  title: string;
  description: string;
}

export interface CatalogueFilters {
  query?: string;
  categorySlug?: string;
}

/**
 * Applies customer-facing catalogue filters without changing the source data.
 * An unknown category slug deliberately returns no products rather than
 * silently showing the entire catalogue.
 */
export function filterCatalogProducts<T extends BrowseProduct>(
  products: T[],
  categories: BrowseCategory[],
  filters: CatalogueFilters,
): T[] {
  const categorySlug = filters.categorySlug?.trim();
  let categoryId: string | undefined;

  if (categorySlug) {
    categoryId = categories.find((category) => category.slug === categorySlug)?.id;
    if (!categoryId) return [];
  }

  const query = filters.query?.trim().toLocaleLowerCase();

  return products.filter((product) => {
    if (categoryId && product.category_id !== categoryId) return false;
    if (!query) return true;

    const categoryName = categories.find((category) => category.id === product.category_id)?.name ?? "";
    const searchableText = `${product.title} ${product.description} ${categoryName}`.toLocaleLowerCase();
    return searchableText.includes(query);
  });
}
