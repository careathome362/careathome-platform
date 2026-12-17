/**
 * CareAtHome spot illustrations (premium plan B7): flat, calm scenes drawn in the brand tokens, so they
 * follow light and dark mode. Decorative only (hidden from screen readers); the text beside them says
 * everything. No people's faces, so nothing suggests a real professional.
 */

/** Soft backdrop shared by every scene: a rounded panel, a sun and two hills. */
function Backdrop() {
  return (
    <>
      <rect x="0" y="0" width="320" height="200" rx="28" className="art-sky" />
      <circle cx="262" cy="46" r="20" className="art-sun" />
      <path
        d="M0 158 C60 132 120 136 170 150 S270 170 320 146 V200 H0 Z"
        className="art-hill"
      />
      <path
        d="M0 176 C80 160 160 170 230 178 S300 184 320 178 V200 H0 Z"
        className="art-hill-2"
      />
    </>
  );
}

/** Home nursing: a home with a heart in the window, a care bag and a stethoscope. */
export function NursingArt({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      className={"brand-art " + className}
      aria-hidden
      focusable="false"
    >
      <Backdrop />
      {/* House */}
      <path d="M70 150 V96 L122 58 L174 96 V150 Z" className="art-wall" />
      <path d="M62 100 L122 54 L182 100" className="art-roof" />
      <rect
        x="108"
        y="116"
        width="28"
        height="34"
        rx="6"
        className="art-door"
      />
      <rect
        x="84"
        y="100"
        width="22"
        height="20"
        rx="5"
        className="art-window"
      />
      <path
        d="M95 106 c-3-4-9-1-7 3 l7 6 l7-6 c2-4-4-7-7-3z"
        className="art-heart"
      />
      {/* Care bag */}
      <rect
        x="196"
        y="118"
        width="64"
        height="40"
        rx="10"
        className="art-bag"
      />
      <path
        d="M214 118 v-8 a6 6 0 0 1 6-6 h16 a6 6 0 0 1 6 6 v8"
        className="art-line"
      />
      <path d="M228 128 v20 M218 138 h20" className="art-cross" />
      {/* Stethoscope */}
      <path
        d="M196 96 c0 18 14 22 22 14 M196 96 v-14 M210 96 v-14 M218 110 c10 10 30 4 30-14"
        className="art-line"
      />
      <circle cx="248" cy="92" r="6" className="art-accent" />
    </svg>
  );
}

/** Physiotherapy: a figure stretching with a band, a mat and a progress arc. */
export function PhysioArt({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      className={"brand-art " + className}
      aria-hidden
      focusable="false"
    >
      <Backdrop />
      <rect x="70" y="150" width="180" height="10" rx="5" className="art-mat" />
      {/* Figure (no face) */}
      <circle cx="160" cy="66" r="13" className="art-person" />
      <path d="M160 80 L160 118" className="art-limb" />
      <path d="M160 92 L126 70 M160 92 L194 70" className="art-limb" />
      <path d="M160 118 L138 150 M160 118 L182 150" className="art-limb" />
      {/* Band */}
      <path d="M126 70 C140 40 180 40 194 70" className="art-band" />
      {/* Progress arc */}
      <path d="M232 120 a32 32 0 1 1 30 -42" className="art-arc-track" />
      <path d="M232 120 a32 32 0 0 1 -4 -50" className="art-arc" />
      <circle cx="246" cy="96" r="4" className="art-accent" />
      <path d="M86 112 l8 -8 l8 8 l8 -8" className="art-line" />
    </svg>
  );
}

/** Sign-in: a home at dusk with two figures and a heart between them. */
export function WelcomeArt({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      className={"brand-art " + className}
      aria-hidden
      focusable="false"
    >
      <Backdrop />
      <path d="M36 152 V104 L80 72 L124 104 V152 Z" className="art-wall" />
      <path d="M28 108 L80 66 L132 108" className="art-roof" />
      <rect x="66" y="118" width="26" height="34" rx="6" className="art-door" />
      <rect
        x="44"
        y="110"
        width="16"
        height="16"
        rx="4"
        className="art-window"
      />
      {/* Plant */}
      <path
        d="M284 150 v-26 M284 132 c-10-4-12-14-6-18 c6 4 8 12 6 18 M284 138 c10-4 12-14 6-18 c-6 4-8 12-6 18"
        className="art-leaf"
      />
      <rect x="274" y="148" width="20" height="10" rx="3" className="art-pot" />
      {/* Two figures, no faces */}
      <circle cx="176" cy="92" r="12" className="art-person" />
      <path d="M160 154 c0-30 6-46 16-46 s16 16 16 46 Z" className="art-coat" />
      <circle cx="236" cy="100" r="11" className="art-person-2" />
      <path
        d="M222 154 c0-26 5-40 14-40 s14 14 14 40 Z"
        className="art-coat-2"
      />
      <path
        d="M206 104 c-4-6-13-2-10 4 l10 9 l10-9 c3-6-6-10-10-4z"
        className="art-heart"
      />
    </svg>
  );
}
