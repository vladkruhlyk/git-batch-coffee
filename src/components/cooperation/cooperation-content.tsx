"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { Container } from "@/components/layout/container";
import { SectionKicker } from "@/components/layout/section-kicker";
import { WordReveal } from "@/components/animations/word-reveal";
import { Reveal } from "@/components/animations/reveal";
import { Button } from "@/components/ui/button";
import { normalizePhone } from "@/lib/auth-store";
import { EASING } from "@/lib/easing";

type Status = "idle" | "sending" | "done";

/** Fire a lead conversion into whatever ad/analytics tag is present. All
 *  guarded — no-ops when nothing is installed, so it never breaks. */
function trackLead() {
  try {
    const w = window as unknown as {
      fbq?: (...a: unknown[]) => void;
      gtag?: (...a: unknown[]) => void;
      dataLayer?: unknown[];
    };
    w.fbq?.("track", "Lead");
    w.gtag?.("event", "generate_lead");
    w.dataLayer?.push({ event: "cooperation_lead" });
  } catch {
    /* ignore */
  }
}

export function CooperationContent() {
  const formRef = useRef<HTMLDivElement>(null);
  const [business, setBusiness] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [interest, setInterest] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const scrollToForm = () =>
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const phoneOk = normalizePhone(phone).replace(/\D/g, "").length >= 10;
  const canSubmit =
    business.trim() !== "" &&
    name.trim() !== "" &&
    phoneOk &&
    interest.trim() !== "";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "sending") return;
    setError(null);
    if (!canSubmit) {
      setError("Будь ласка, заповніть усі поля.");
      return;
    }
    setStatus("sending");
    try {
      const res = await fetch("/api/cooperation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          business: business.trim(),
          name: name.trim(),
          phone: normalizePhone(phone),
          interest: interest.trim(),
        }),
      });
      if (!res.ok) throw new Error("request failed");
      setStatus("done");
      trackLead();
    } catch {
      setStatus("idle");
      setError(
        "Не вдалося надіслати. Спробуйте ще раз або зв'яжіться з нами напряму.",
      );
    }
  }

  return (
    <>
      {/* HERO / offer */}
      <section className="relative bg-[var(--color-bg-primary)] pt-28 lg:pt-36 pb-16 lg:pb-24 overflow-hidden">
        <Container>
          <div className="max-w-3xl">
            <Reveal>
              <SectionKicker label="Для закладів" />
            </Reveal>
            <h1 className="font-display font-semibold text-[clamp(2.25rem,5.5vw,4.75rem)] leading-[1] tracking-[-0.045em] mt-10">
              <WordReveal duration={1} stagger={0.07}>
                Співпраця з Batch
              </WordReveal>
            </h1>
            <Reveal delay={0.25}>
              <p className="mt-8 text-lg lg:text-xl text-[var(--color-text-secondary)] leading-relaxed max-w-xl">
                Хочете додати каву Batch у свій заклад? Залиште заявку — ми
                зв&rsquo;яжемося з вами та обговоримо співпрацю.
              </p>
            </Reveal>
            <Reveal delay={0.4}>
              <div className="mt-10">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  onClick={scrollToForm}
                >
                  Обговорити співпрацю →
                </Button>
              </div>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* FORM */}
      <section
        ref={formRef}
        id="cooperation-form"
        className="scroll-mt-24 bg-[var(--color-bg-secondary)] py-16 lg:py-24"
      >
        <Container size="narrow">
          {status === "done" ? (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASING.smooth }}
              className="text-center py-10"
            >
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[var(--color-text-primary)] text-[var(--color-text-inverse)]">
                <Check className="h-7 w-7" strokeWidth={1.8} />
              </span>
              <h2 className="font-display font-semibold text-3xl lg:text-4xl tracking-[-0.03em] mt-8">
                Дякуємо!
              </h2>
              <p className="mt-4 text-[var(--color-text-secondary)] text-lg leading-relaxed max-w-md mx-auto">
                Ми отримали вашу заявку. Менеджер Batch зв&rsquo;яжеться з вами
                найближчим часом.
              </p>
            </motion.div>
          ) : (
            <>
              <Reveal>
                <h2 className="font-display font-semibold text-[clamp(1.75rem,4vw,3rem)] leading-[1.05] tracking-[-0.035em]">
                  Розкажіть, що вас цікавить
                </h2>
              </Reveal>

              <form onSubmit={handleSubmit} className="mt-10 flex flex-col gap-5">
                <Field
                  id="coop-business"
                  label="Назва закладу"
                  value={business}
                  onChange={setBusiness}
                  autoComplete="organization"
                  placeholder="Напр. Кав'ярня «Ранок»"
                />
                <Field
                  id="coop-name"
                  label="Ім'я"
                  value={name}
                  onChange={setName}
                  autoComplete="name"
                  placeholder="Як до вас звертатися"
                />
                <Field
                  id="coop-phone"
                  label="Телефон"
                  value={phone}
                  onChange={setPhone}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+380 50 123 45 67"
                />
                <div>
                  <label
                    htmlFor="coop-interest"
                    className="block text-[11px] tracking-[0.2em] uppercase text-[var(--color-text-muted)] mb-2"
                  >
                    Що вас цікавить?
                  </label>
                  <textarea
                    id="coop-interest"
                    rows={3}
                    value={interest}
                    onChange={(e) => setInterest(e.target.value)}
                    placeholder="Напр. гуртові ціни на зерно для кав'ярні"
                    className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-primary)] px-4 py-3.5 text-[15px] focus:border-[var(--color-text-primary)] outline-none transition-colors resize-none"
                  />
                </div>

                {error && (
                  <p className="text-sm text-rose-700 rounded-[var(--radius-lg)] border border-rose-200 bg-rose-50 px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={status === "sending"}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--color-text-primary)] text-[var(--color-text-inverse)] px-6 py-4 text-sm tracking-[0.12em] uppercase hover:opacity-85 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {status === "sending" ? "Надсилаємо…" : "Надіслати заявку"}
                </button>
              </form>
            </>
          )}
        </Container>
      </section>
    </>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  inputMode,
  placeholder,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  inputMode?: "text" | "tel" | "email";
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-[11px] tracking-[0.2em] uppercase text-[var(--color-text-muted)] mb-2"
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-primary)] px-4 py-3.5 text-[15px] focus:border-[var(--color-text-primary)] outline-none transition-colors"
      />
    </div>
  );
}
