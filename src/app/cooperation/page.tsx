import type { Metadata } from "next";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { CooperationContent } from "@/components/cooperation/cooperation-content";

export const metadata: Metadata = {
  title: "Співпраця з Batch — кава для вашого закладу",
  description:
    "Хочете додати каву Batch у свій заклад? Залиште заявку — ми зв'яжемося та обговоримо співпрацю.",
};

export default function CooperationPage() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <CooperationContent />
      </main>
      <Footer />
    </>
  );
}
