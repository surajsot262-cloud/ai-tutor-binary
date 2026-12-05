import { TutorApp } from "@/components/TutorApp";
import { handleStartRun } from "@/lib/turnHandler";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const initialStart = handleStartRun();
  return <TutorApp initialStart={initialStart} />;
}
