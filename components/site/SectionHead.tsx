export function SectionHead({ kicker, title, id }: { kicker: string; title: string; id: string }) {
  return <header className="home-head"><p className="home-kicker">{kicker}</p><h2 id={id}>{title}</h2></header>;
}
