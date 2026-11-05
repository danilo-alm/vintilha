import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArrowDown,
  ArrowRight,
  ArrowRightLeft,
  Check,
  ChevronDown,
  CircleDashed,
  Coins,
  EyeOff,
  FileDown,
  FileText,
  Handshake,
  Landmark,
  LockKeyhole,
  Plug,
  ReceiptText,
  Route,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { LanguageMenu, ThemeMenu } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/ui/brand-logo";
import {
  ProductImage,
  type ProductScreen,
} from "@/components/landing/product-image";
import { ProductShot } from "@/components/landing/product-shot";
import { ScrollReveal } from "@/components/landing/scroll-reveal";
import { publicHomeDestination } from "@/entrypoints/public-home";
import styles from "@/components/landing/landing.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Landing");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

/** The questions the product contract promises to answer, each with its screen. */
const questions = [
  { key: "where", screen: "accounts" },
  { key: "committed", screen: "card-detail" },
  { key: "spend", screen: "budgets" },
  { key: "changed", screen: "overview" },
  { key: "attention", screen: "review" },
] as const satisfies readonly {
  key: string;
  screen: ProductScreen;
}[];

const facts = [
  { key: "accounts", icon: Landmark },
  { key: "brazil", icon: ReceiptText },
  { key: "encrypted", icon: LockKeyhole },
  { key: "export", icon: FileDown },
] as const;

const extras = [
  { key: "settlements", icon: Handshake },
  { key: "reports", icon: FileText },
  { key: "imports", icon: Upload },
  { key: "currencies", icon: Coins },
  { key: "privacy", icon: EyeOff },
  { key: "api", icon: Plug },
] as const;

const numbers = [
  { key: "double", icon: ArrowRightLeft },
  { key: "absence", icon: CircleDashed },
  { key: "evidence", icon: Route },
] as const;
const protections = [
  "access",
  "space",
  "isolation",
  "cipher",
  "admin",
] as const;
const limits = ["e2ee", "metadata", "connections", "production"] as const;
const faq = [
  "access",
  "banks",
  "protection",
  "visibility",
  "leaving",
  "ai",
  "devices",
  "price",
] as const;

/** Rendered widths of the desktop images; see `ProductImage` for why they matter. */
const heroSizes = "(min-width: 1304px) 1090px, calc(100vw - 214px)";
const questionSizes =
  "(min-width: 1304px) 957px, (min-width: 1200px) calc(120vw - 611px), calc(120vw - 144px)";

export default async function Home() {
  const [t, common, locale, destination] = await Promise.all([
    getTranslations("Landing"),
    getTranslations("Common"),
    getLocale(),
    publicHomeDestination(),
  ]);
  const cta = t(destination === "/login" ? "signIn" : "openWorkspace");
  const entry = (className?: string) => (
    <Button asChild className={className}>
      <Link href={destination} prefetch={false}>
        {cta}
        <ArrowRight aria-hidden="true" />
      </Link>
    </Button>
  );
  return (
    <div className={styles.landing}>
      <a href="#main" className={styles.skip}>
        {common("skip")}
      </a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" aria-label={common("brand")} className={styles.brand}>
            <BrandLogo />
          </Link>
          <nav aria-label={t("navigation")} className={styles.navigation}>
            <a href="#como-funciona">{t("howLink")}</a>
            <a href="#seguranca">{t("securityLink")}</a>
            <a href="#duvidas">{t("faqLink")}</a>
          </nav>
          <div className={styles.headerActions}>
            <LanguageMenu />
            <ThemeMenu />
            {entry(styles.headerCta)}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <p className={styles.status}>
              <span aria-hidden="true" className={styles.statusDot} />
              {t("eyebrow")}
            </p>
            <h1 id="hero-title">
              {t("heroTitle")} <span>{t("heroAccent")}</span>
            </h1>
            <div className={styles.heroDetails}>
              <p className={styles.heroDescription}>{t("heroDescription")}</p>
              <div>
                <div className={styles.heroActions}>
                  {entry(styles.mainCta)}
                  <a href="#como-funciona" className={styles.secondaryCta}>
                    {t("explore")}
                    <ArrowDown aria-hidden="true" className="size-4" />
                  </a>
                </div>
                <p className={styles.accessNote}>{t("accessNote")}</p>
              </div>
            </div>
          </div>
          <figure className={styles.heroStage}>
            <div className={styles.heroDevices}>
              <div className={`${styles.frame} ${styles.heroWindow}`}>
                <ProductImage
                  screen="overview-private"
                  locale={locale}
                  alt={t("heroAlt")}
                  sizes={heroSizes}
                  eager
                />
              </div>
              {/* Same content as the window: decorative, so it is not announced twice. */}
              <div className={styles.heroPhone}>
                <ProductImage
                  screen="overview-private"
                  locale={locale}
                  alt=""
                  sizes="240px"
                  layout="phone"
                />
              </div>
            </div>
            <figcaption className={styles.caption}>
              {t("heroCaption")} {t("fictionalCaption")}
            </figcaption>
          </figure>
        </section>

        <section className={styles.facts} aria-label={t("factsLabel")}>
          <ul>
            {facts.map(({ key, icon: Icon }) => (
              <li key={key}>
                <Icon aria-hidden="true" className="size-5 text-primary" />
                <div>
                  <h2>{t(`facts.${key}.title`)}</h2>
                  <p>{t(`facts.${key}.description`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="como-funciona"
          className={styles.questions}
          aria-labelledby="questions-title"
        >
          <div className={styles.sectionHeading}>
            <h2 id="questions-title">{t("questionsTitle")}</h2>
            <p>{t("questionsDescription")}</p>
          </div>
          <ol className={styles.questionList}>
            {questions.map((question, index) => (
              <li key={question.key} className={styles.question}>
                <div className={styles.trail} aria-hidden="true">
                  <span className={styles.coin}>{index + 1}</span>
                  {index < questions.length - 1 && (
                    <ScrollReveal className={styles.trailLine} />
                  )}
                </div>
                <div className={styles.questionCopy}>
                  <h3>{t(`questions.${question.key}.title`)}</h3>
                  <p className={styles.answer}>
                    {t(`questions.${question.key}.answer`)}
                  </p>
                  <ul className={styles.points}>
                    {(["one", "two", "three"] as const).map((point) => (
                      <li key={point}>
                        <Check aria-hidden="true" className="size-4" />
                        {t(`questions.${question.key}.${point}`)}
                      </li>
                    ))}
                  </ul>
                </div>
                <ProductShot
                  screen={question.screen}
                  locale={locale}
                  alt={t(`questions.${question.key}.alt`)}
                  caption={t("fictionalCaption")}
                  sizes={questionSizes}
                  framing={`${styles.cropSidebar} ${question.screen === "overview" ? styles.cropOverview : ""}`}
                />
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.more} aria-labelledby="more-title">
          <div className={styles.sectionHeading}>
            <h2 id="more-title">{t("moreTitle")}</h2>
            <p>{t("moreDescription")}</p>
          </div>
          <div className={styles.panels}>
            {(["goals", "investments"] as const).map((key) => (
              <article key={key} className={styles.panel}>
                <h3>{t(`${key}.title`)}</h3>
                <p>{t(`${key}.description`)}</p>
                <ProductShot
                  screen={key}
                  locale={locale}
                  alt={t(`${key}.alt`)}
                  caption={t("fictionalCaption")}
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  layout="panel"
                />
              </article>
            ))}
          </div>
          <ul className={styles.extras}>
            {extras.map(({ key, icon: Icon }) => (
              <li key={key}>
                <Icon aria-hidden="true" className="size-5 text-primary" />
                <h3>{t(`extras.${key}.title`)}</h3>
                <p>{t(`extras.${key}.description`)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.numbers} aria-labelledby="numbers-title">
          <div className={styles.numbersInner}>
            <div>
              <h2 id="numbers-title">{t("numbersTitle")}</h2>
              <p>{t("numbersDescription")}</p>
            </div>
            <ul>
              {numbers.map(({ key, icon: Icon }) => (
                <li key={key}>
                  <Icon aria-hidden="true" className="size-5 text-primary" />
                  <div>
                    <h3>{t(`numbers.${key}.title`)}</h3>
                    <p>{t(`numbers.${key}.description`)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          id="seguranca"
          className={styles.security}
          aria-labelledby="security-title"
        >
          <div className={styles.sectionHeading}>
            <h2 id="security-title">{t("securityTitle")}</h2>
            <p>{t("securityDescription")}</p>
          </div>
          <div className={styles.securityGrid}>
            <div className={styles.securityPanel}>
              <h3>
                <ShieldCheck aria-hidden="true" className="size-5" />
                {t("protectionsTitle")}
              </h3>
              <ul>
                {protections.map((key) => (
                  <li key={key}>
                    <Check aria-hidden="true" className="size-4" />
                    {t(`protections.${key}`)}
                  </li>
                ))}
              </ul>
            </div>
            <div className={`${styles.securityPanel} ${styles.limitsPanel}`}>
              <h3>
                <CircleDashed aria-hidden="true" className="size-5" />
                {t("limitsTitle")}
              </h3>
              <ul>
                {limits.map((key) => (
                  <li key={key}>
                    <CircleDashed aria-hidden="true" className="size-4" />
                    {t(`limits.${key}`)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section
          id="duvidas"
          className={styles.faq}
          aria-labelledby="faq-title"
        >
          <div className={styles.faqInner}>
            <div className={styles.faqHeading}>
              <h2 id="faq-title">{t("faqTitle")}</h2>
              <p>{t("faqDescription")}</p>
            </div>
            <div className={styles.faqList}>
              {faq.map((key) => (
                <details key={key} className={styles.faqItem}>
                  <summary>
                    {t(`faq.${key}.question`)}
                    <ChevronDown aria-hidden="true" className="size-5" />
                  </summary>
                  <p>{t(`faq.${key}.answer`)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.closing} aria-labelledby="closing-title">
          <div className={styles.closingInner}>
            <div>
              <h2 id="closing-title">{t("closingTitle")}</h2>
              <p>{t("closingDescription")}</p>
            </div>
            <div className={styles.closingAction}>
              {entry(styles.closingCta)}
              <p>{t("closedBeta")}</p>
            </div>
          </div>
        </section>
      </main>
      <footer className={styles.footer}>
        <BrandLogo />
        <p>{t("footer")}</p>
        <a href="#main">
          {t("backToTop")}
          <ArrowRight aria-hidden="true" className="size-3.5 -rotate-90" />
        </a>
      </footer>
    </div>
  );
}
