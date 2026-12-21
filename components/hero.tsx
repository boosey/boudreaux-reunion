export default function Hero({ children }: { children: React.ReactNode }) {
  return (
    <section className="invitation">
      <div className="invite-copy">
        <p className="season">Spring 2027</p>
        <h1>Boudreaux<br /><em>Family Reunion</em></h1>
        <p className="intro">Calling all of Alex &amp; Iola’s family! Help us pick a weekend and grow our family tree.</p>
        <div className="entry">{children}</div>
      </div>
    </section>
  );
}
