import {
  ProductImage,
  type ProductImageLayout,
  type ProductScreen,
} from "./product-image";
import { ScrollReveal } from "./scroll-reveal";
import styles from "./landing.module.css";

/** A framed capture that always carries its caption; only the frame animates. */
export function ProductShot({
  screen,
  locale,
  alt,
  caption,
  sizes,
  layout = "window",
  framing,
}: {
  screen: ProductScreen;
  locale: string;
  alt: string;
  caption: string;
  sizes: string;
  layout?: ProductImageLayout;
  framing?: string;
}) {
  return (
    <figure className={styles.shot}>
      <ScrollReveal className={styles.reveal}>
        <div className={`${styles.frame} ${framing ?? ""}`}>
          <ProductImage
            screen={screen}
            locale={locale}
            alt={alt}
            sizes={sizes}
            layout={layout}
          />
        </div>
      </ScrollReveal>
      <figcaption className={styles.caption}>{caption}</figcaption>
    </figure>
  );
}
