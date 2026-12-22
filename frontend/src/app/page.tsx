import Link from "next/link";
import { SearchForm } from "~/components/search-form";
import { Button, Card } from "~/components/ui";

export default function HomePage() {
  return (
    <div className="space-y-16">
      <section className="relative overflow-hidden rounded-3xl bg-brand-900 px-6 py-16 text-white md:px-12 md:py-20">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-brand-500/30 via-transparent to-transparent" />
        <div className="relative max-w-xl">
          <p className="text-sm font-medium uppercase tracking-widest text-brand-200">
            Waterfront luxury
          </p>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-tight md:text-5xl">
            Your perfect stay begins here
          </h1>
          <p className="mt-4 text-lg text-brand-100/90">
            Search available rooms, book instantly, and manage your reservation — all in one place.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/search">
              <Button type="button" className="bg-white text-brand-900 hover:bg-brand-50">
                Explore rooms
              </Button>
            </Link>
            <Link href="/register">
              <Button type="button" variant="secondary" className="border-white/30 text-white hover:bg-white/10">
                Create guest account
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <section>
        <Card>
          <h2 className="mb-6 font-display text-2xl text-brand-900">Check availability</h2>
          <SearchForm />
        </Card>
      </section>

      <section className="grid gap-6 md:grid-cols-3">
        {[
          {
            title: "Transparent pricing",
            text: "See nightly rates, taxes, and totals before you book.",
          },
          {
            title: "Flexible management",
            text: "Modify or cancel according to our clear hotel policies.",
          },
          {
            title: "Secure payments",
            text: "Pay online with encrypted card processing.",
          },
        ].map((item) => (
          <Card key={item.title} className="bg-sand-50/80">
            <h3 className="font-display text-lg text-brand-900">{item.title}</h3>
            <p className="mt-2 text-sm text-brand-600">{item.text}</p>
          </Card>
        ))}
      </section>
    </div>
  );
}