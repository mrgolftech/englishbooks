export default function StorybookArt() {
  return (
    <div className="auth-stage" aria-hidden="true">
      <div className="stage-glow stage-glow-a" />
      <div className="stage-glow stage-glow-b" />

      <div className="book-fan">
        {/* Left tilted book: Space Patrol */}
        <div className="mini-book book-left">
          <div className="mini-book-badge">Space Patrol</div>
          <svg viewBox="0 0 140 102" className="mini-book-svg">
            <defs>
              <linearGradient id="spSky" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1D2B64" />
                <stop offset="100%" stopColor="#3E4E96" />
              </linearGradient>
            </defs>
            <rect width="140" height="102" rx="10" fill="url(#spSky)" />
            <circle cx="24" cy="22" r="2.2" fill="#FFE699" />
            <circle cx="112" cy="18" r="1.8" fill="#FFF7D6" />
            <circle cx="95" cy="76" r="1.6" fill="#B8D0FF" />
            <circle cx="32" cy="74" r="12" fill="#F5A623" opacity="0.92" />
            <ellipse
              cx="32"
              cy="74"
              rx="22"
              ry="5"
              fill="none"
              stroke="#FFE08A"
              strokeWidth="2.2"
              transform="rotate(-18 32 74)"
            />
            <g transform="translate(66 20) rotate(24)">
              <path d="M16 4 C24 14 25 32 22 44 L10 44 C7 32 8 14 16 4 Z" fill="#FFFDF8" />
              <path d="M16 4 C20 10 22 15 22.5 19 L9.5 19 C10 15 12 10 16 4 Z" fill="#E55E24" />
              <circle cx="16" cy="29" r="5" fill="#46B8E8" stroke="#1D2B64" strokeWidth="2" />
              <path d="M9 36 L2 46 L10 44 Z" fill="#F5A623" />
              <path d="M23 36 L30 46 L22 44 Z" fill="#F5A623" />
              <path d="M12 45 Q16 58 20 45 Z" fill="#FF7E36" />
            </g>
          </svg>
          <div className="mini-book-title">A Tiny Bug</div>
        </div>

        {/* Right tilted book: Bird and Kip */}
        <div className="mini-book book-right">
          <div className="mini-book-badge">Bird and Kip</div>
          <svg viewBox="0 0 140 102" className="mini-book-svg">
            <defs>
              <linearGradient id="bkSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#9EDAF2" />
                <stop offset="100%" stopColor="#E6F6EC" />
              </linearGradient>
            </defs>
            <rect width="140" height="102" rx="10" fill="url(#bkSky)" />
            <circle cx="112" cy="22" r="11" fill="#FFD166" />
            <path d="M0 78 Q42 58 84 74 T140 72 L140 102 L0 102 Z" fill="#63B97B" />
            <path d="M22 64 Q64 48 110 66" stroke="#8C5A3C" strokeWidth="5" fill="none" strokeLinecap="round" />
            <ellipse cx="64" cy="48" rx="16" ry="13" fill="#3B82C4" />
            <circle cx="75" cy="42" r="8" fill="#3B82C4" />
            <circle cx="77.5" cy="40.5" r="2.2" fill="#FFF" />
            <circle cx="78.2" cy="40.5" r="1.1" fill="#1E232C" />
            <polygon points="82,42 90,44.5 82,47" fill="#F5A623" />
            <ellipse cx="56" cy="49" rx="9" ry="5" fill="#63A8E6" transform="rotate(-12 56 49)" />
          </svg>
          <div className="mini-book-title">A Perfect Tree</div>
        </div>

        {/* Center hero open storybook */}
        <div className="mini-book book-center">
          <div className="mini-book-badge accent">Sam and Lucky · 精读中</div>
          <div className="open-spread">
            <div className="spread-page spread-left">
              <svg viewBox="0 0 112 88" className="spread-art">
                <defs>
                  <linearGradient id="slBg" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FFE9C7" />
                    <stop offset="100%" stopColor="#FFF7EA" />
                  </linearGradient>
                </defs>
                <rect width="112" height="88" rx="8" fill="url(#slBg)" />
                <circle cx="88" cy="20" r="9" fill="#FFBE55" />
                <path d="M0 64 Q36 52 72 62 T112 60 L112 88 L0 88 Z" fill="#7AC793" />
                <ellipse cx="48" cy="60" rx="18" ry="11" fill="#D98245" />
                <circle cx="65" cy="50" r="10" fill="#E39456" />
                <ellipse cx="70" cy="54" rx="4.5" ry="6.5" fill="#9E5629" transform="rotate(14 70 54)" />
                <circle cx="66" cy="48.5" r="1.8" fill="#1E232C" />
                <circle cx="73" cy="51" r="2" fill="#2A1D17" />
                <path d="M30 58 Q22 46 29 42" stroke="#D98245" strokeWidth="4" fill="none" strokeLinecap="round" />
              </svg>
            </div>
            <div className="spread-page spread-right">
              <div className="spread-sentence">
                “Look! Lucky can <span className="word-hl">sparkle</span> in the warm sun!”
              </div>
              <div className="spread-zh">“看！Lucky 在暖暖的阳光下闪闪发光！”</div>
              <div className="spread-audio-bar">
                <span className="eq-bars">
                  <i /><i /><i /><i />
                </span>
                <span className="spread-track">动画原声 · 自动翻页</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating word lookup chip */}
      <div className="floating-word-card">
        <div className="fw-top">
          <span className="fw-word">sparkle</span>
          <span className="fw-ipa">/ˈspɑːrkl/</span>
        </div>
        <div className="fw-def">v. 闪耀，发光 · 点词即听美式原音</div>
      </div>
    </div>
  );
}
