import { catalogShapes, type CatalogIconName } from "./catalog-shapes";
import { createIcon, type IconComponent } from "./create-icon";

/** The wider choice for categories and tags. Areas and concepts of the product use our own family. */
export const catalogIcons = Object.fromEntries(
  Object.entries(catalogShapes).map(([name, path]) => [
    name,
    createIcon(name, [{ path }]),
  ]),
) as Record<CatalogIconName, IconComponent>;
