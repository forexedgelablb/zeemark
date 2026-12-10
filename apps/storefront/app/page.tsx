import HotDealsSection from "./hot-deals-section";

const categories = [
  { name: "Fashion", slug: "fashion", detail: "Everyday style and new finds", symbol: "✳" },
  { name: "Jewelry & Bijouterie", slug: "jewelry", detail: "Pieces that finish the look", symbol: "◇" },
  { name: "Beauty & Personal Care", slug: "beauty", detail: "Beauty and personal care", symbol: "✦" },
  { name: "Home & Living", slug: "home-living", detail: "Useful details for every space", symbol: "⌂" },
  { name: "Accessories", slug: "accessories", detail: "Small finds, big impact", symbol: "＋" },
  { name: "Tech & Gadgets", slug: "tech-gadgets", detail: "Practical everyday essentials", symbol: "⌁" },
];

const steps = [
  {
    number: "01",
    title: "Explore",
    description: "Browse a focused catalogue of products selected for the local market.",
  },
  {
    number: "02",
    title: "Place your request",
    description: "Choose what you want and send your order details through the marketplace.",
  },
  {
    number: "03",
    title: "We coordinate",
    description: "The ZEEMARK team coordinates supplier availability and delivery details.",
  },
];

export default function HomePage() {
  return (
    <main id="top">
      <div className="announcement">
        <span className="announcement-dot" />
        ZEEMARK Lebanon pilot is being prepared
        <span className="announcement-divider">·</span>
        A smarter way to discover products
      </div>

      <header className="site-header">
        <a className="brand" href="#" aria-label="ZEEMARK home">
          <span className="brand-mark">Z</span>
          <span className="brand-name">ZEE<span>MARK</span></span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          <a href="#categories">Categories</a>
          <a href="/hot-deals/">Hot Deals</a>
          <a href="#how-it-works">How it works</a>
          <a href="#about">About ZEEMARK</a>
        </nav>
        <a className="header-cta" href="#categories">
          Explore the catalogue <span aria-hidden="true">↗</span>
        </a>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span /> MADE FOR THE WAY WE SHOP</div>
          <h1>Good finds.<br /><em>One marketplace.</em></h1>
          <p className="hero-description">
            Discover fashion, accessories, beauty and everyday essentials —
            brought together in one carefully curated shopping experience for Lebanon.
          </p>
          <div className="hero-actions">
            <a className="button button-primary" href="#categories">
              Explore categories <span aria-hidden="true">→</span>
            </a>
            <a className="text-link" href="#how-it-works">How ZEEMARK works <span aria-hidden="true">↗</span></a>
          </div>
          <div className="hero-footnote">
            <span className="footnote-line" />
            <span>Lebanon first. More markets ahead.</span>
          </div>
        </div>

        <div className="hero-art" aria-label="Abstract ZEEMARK marketplace illustration">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="art-sun" />
          <div className="art-card art-card-main">
            <div className="art-card-top"><span>THE EDIT</span><span>01 / 06</span></div>
            <div className="art-object object-bag"><span /></div>
            <div className="art-card-bottom">
              <span>DISCOVER SOMETHING NEW</span>
              <strong>Curated for you.</strong>
            </div>
          </div>
          <div className="floating-tag tag-top"><span className="tag-icon">✦</span> Carefully selected</div>
          <div className="floating-tag tag-bottom"><span className="tag-dot" /> Lebanon marketplace</div>
          <div className="art-index">Z / LB</div>
        </div>
      </section>

      <HotDealsSection />

      <section className="trust-strip" aria-label="Marketplace principles">
        <div><span className="trust-icon">◎</span><span><strong>One destination</strong><small>Many product categories</small></span></div>
        <div><span className="trust-icon">◇</span><span><strong>Curated discovery</strong><small>Focused on useful finds</small></span></div>
        <div><span className="trust-icon">↗</span><span><strong>Supplier-connected model</strong><small>No owned stock in the pilot model</small></span></div>
      </section>

      <section className="categories-section section-shell" id="categories">
        <div className="section-heading">
          <div>
            <div className="eyebrow">THE ZEEMARK EDIT</div>
            <h2>Explore by <em>category.</em></h2>
          </div>
          <p>A growing selection of categories, organised to make discovering your next find simple.</p>
        </div>
        <div className="category-grid">
          {categories.map((category, index) => (
            <a className="category-card" href={`/catalogue/?category=${category.slug}`} key={category.name}>
              <div className={`category-art category-art-${index + 1}`}>
                <span>{category.symbol}</span>
                <small>0{index + 1}</small>
              </div>
              <div className="category-info">
                <div><h3>{category.name}</h3><p>{category.detail}</p></div>
                <span className="category-arrow" aria-hidden="true">↗</span>
              </div>
            </a>
          ))}
        </div>
        <p className="catalogue-note">Category previews only. Product listings will appear as supplier and delivery checks are completed.</p>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="section-shell how-layout">
          <div className="how-intro">
            <div className="eyebrow eyebrow-light">SIMPLE BY DESIGN</div>
            <h2>A clearer way<br />to <em>shop.</em></h2>
            <p>ZEEMARK brings product discovery and supplier coordination into one experience — without building the business around holding inventory.</p>
          </div>
          <div className="steps">
            {steps.map((step) => (
              <article className="step" key={step.number}>
                <span className="step-number">{step.number}</span>
                <div><h3>{step.title}</h3><p>{step.description}</p></div>
                <span className="step-mark" aria-hidden="true">↗</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="about-section section-shell" id="about">
        <div className="about-mark">Z</div>
        <div className="about-copy">
          <div className="eyebrow">BUILT TO GROW, MARKET BY MARKET</div>
          <h2>Lebanon is <em>the beginning.</em></h2>
          <p>ZEEMARK is being built as one marketplace platform with independent country operations. Lebanon is the first pilot; Egypt is planned as the next market, with its own catalogue, suppliers, payments and customer operations.</p>
        </div>
        <div className="market-pills"><span className="market-active">LB <small>FIRST PILOT</small></span><span>EGY <small>PLANNED</small></span></div>
      </section>

      <footer className="site-footer">
        <a className="brand brand-footer" href="#"><span className="brand-mark">Z</span><span className="brand-name">ZEE<span>MARK</span></span></a>
        <span>© 2026 ZEEMARK. Built for discovery.</span>
        <a href="#top">Back to top ↑</a>
      </footer>
    </main>
  );
}
