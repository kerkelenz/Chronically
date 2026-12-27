import BrandWordmark from "./BrandWordmark";

// The page around the long public texts (privacy, terms, delete account): the
// gradient and wordmark as a header, then plain white, since long text can't be
// read directly on the gradient.
export default function PublicDocument({ children }) {
  return (
    <div className="front-document min-h-screen">
      <header
        className="py-8 text-3xl font-medium text-white"
        style={{
          background: "linear-gradient(160deg, #7C6BAE 0%, #9B8EC4 55%, #C4A8C0 100%)",
          fontFamily: "Playfair Display, Georgia, serif",
        }}
      >
        <div className="max-w-3xl mx-auto px-4">
          <BrandWordmark />
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 py-8">{children}</main>
    </div>
  );
}
