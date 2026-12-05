import HotDealsSection from "../hot-deals-section";

export const metadata = {
  title: "Hot Deals | ZEEMARK Lebanon",
  description: "Limited-time ZEEMARK offers, published after stock and margin checks.",
};

export default function HotDealsPage() {
  return (
    <main>
      <div style={{ padding: "28px 7%", background: "#f7f7f2" }}>
        <a href="/" style={{ fontWeight: 700, letterSpacing: ".12em", fontSize: 13 }}>ZEEMARK</a>
        <span style={{ float: "right", fontSize: 11 }}><a href="/">Back to home ↗</a></span>
      </div>
      <HotDealsSection />
    </main>
  );
}
