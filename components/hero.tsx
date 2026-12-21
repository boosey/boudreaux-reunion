const STEPS = [
  "Sign in with a code we email you. No password to remember.",
  "Pick up to three weekends that work, in order of preference.",
  "Tell us who you're answering for, so we can fill in the family tree.",
];

export default function Hero({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-14 py-2 sm:py-6">
      <section className="flex min-w-0 flex-[999_1_480px] flex-col gap-6 pt-3">
        <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-rust">The family is getting together</p>
        <h1 className="font-display text-[42px] leading-[1.05] font-medium tracking-[-0.01em] sm:text-[56px]">
          Alex &amp; Iola&apos;s family is coming home.
        </h1>
        <p className="max-w-[560px] text-lg leading-relaxed text-body">
          We&apos;re planning a reunion for every descendant of Alex and Iola Boudreaux and the families of
          Irving, Jerry, Calvin and Clara Mae. First, help us choose the weekend.
        </p>
        <ol className="mt-2 flex max-w-[520px] flex-col gap-3.5">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-baseline gap-3.5">
              <span className="w-5 font-display text-xl text-rust">{i + 1}</span>
              <span className="leading-normal">{s}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="box-border w-full max-w-[440px] flex-[1_1_380px] rounded-2xl border border-line bg-white p-7 shadow-[0_1px_2px_rgba(42,33,24,0.04),0_12px_32px_rgba(42,33,24,0.06)] sm:p-9">
        {children}
      </section>
    </div>
  );
}
