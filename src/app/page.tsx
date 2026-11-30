import { Comparator } from "@/components/home/comparator";
import { Hero } from "@/components/home/hero";
import { ClosingCta, Pillars } from "@/components/home/pillars";

export default function HomePage() {
  return (
    <main>
      <Hero />
      <div className="border-t border-line">
        <Comparator />
      </div>
      <div className="border-t border-line">
        <Pillars />
      </div>
      <ClosingCta />
    </main>
  );
}
