import { MathGame } from "@/components/math-game";
import { findCustomSounds } from "@/lib/custom-sounds";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 py-3 sm:py-6">
      <MathGame customSounds={findCustomSounds()} />
    </main>
  );
}
