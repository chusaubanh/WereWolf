import "./hero-wordmark.css";

export function HeroWordmark({ headingId }: { headingId: string }) {
  return (
    <div className="blood-moon-lockup">
      <h1 id={headingId}>
        <span className="blood-moon-name">WEREWOLF</span>
        <svg className="blood-moon-lettering" viewBox="0 0 804 132" width="804" height="132" aria-hidden="true">
          <defs>
            <linearGradient id="forged-lettering" x2="0" y2="1">
              <stop offset="0" stopColor="#f0e6dc" />
              <stop offset=".44" stopColor="#e4d8ca" />
              <stop offset=".51" stopColor="#b6a695" />
              <stop offset=".57" stopColor="#dacabc" />
              <stop offset="1" stopColor="#9d8261" />
            </linearGradient>
            <mask id="claw-cuts" maskUnits="userSpaceOnUse" x="0" y="0" width="804" height="132">
              <rect width="804" height="132" fill="white" />
              <path d="m86 78-17 25 20-23zm9 4-17 27 20-25zm8 4-13 23 16-21z" fill="black" />
            </mask>
          </defs>
          <use href="/brand/werewolf-wordmark.svg#lettering" fill="url(#forged-lettering)"
            stroke="#f0e6dc" strokeWidth=".6" mask="url(#claw-cuts)" />
        </svg>
      </h1>
      <div className="blood-moon-signature">
        <span lang="en">Table &amp; Phone</span>
      </div>
    </div>
  );
}
