// One static, theme-aware SVG. Nested panels reflow vertically on small screens.
// Illustrations show concepts, not live customer data or claimed usage figures.
export default function FeatureGraphic(){
 return <svg className="marketing-graphic" width="100%" role="img" aria-labelledby="graphic-title graphic-description" xmlns="http://www.w3.org/2000/svg">
  <title id="graphic-title">Three ways to make AI your own with chromatic</title>
  <desc id="graphic-description">Bring your own OpenAI, Claude or Gemini key; opt into encrypted short-term conversation memory; and monitor token usage and limits. Illustrative interface, not live data.</desc>
  <svg className="marketing-panel marketing-panel-one" x="0" y="0" width="33.333%" height="100%" viewBox="0 0 330 300">
   <rect x="9" y="9" width="312" height="282" rx="12" fill="var(--panel)" stroke="var(--border)"/>
   <g transform="translate(29 29)" fill="none" stroke="var(--accent)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="9" r="7"/><path d="m16 14 13 13m-7-7 4-4m-1 7 4-4"/></g>
   <text x="29" y="84" className="graphic-title">Bring your own key</text>
   <text x="29" y="105" className="graphic-copy">Your provider. Your API account.</text>
   <rect x="29" y="128" width="272" height="35" rx="7" fill="var(--surface)" stroke="var(--border)"/>
   <text x="43" y="150" className="graphic-small">API credential</text>
   <g fill="var(--muted)">{[0,1,2,3,4,5,6,7].map(n=><circle key={n} cx={205+n*10} cy="146" r="2.1"/>)}</g>
   <g className="graphic-small">
    <rect x="29" y="176" width="84" height="34" rx="6" fill="var(--surface)" stroke="var(--border)"/><text x="71" y="197" textAnchor="middle">OpenAI</text>
    <rect x="123" y="176" width="84" height="34" rx="6" fill="var(--surface)" stroke="var(--border)"/><text x="165" y="197" textAnchor="middle">Claude</text>
    <rect x="217" y="176" width="84" height="34" rx="6" fill="var(--surface)" stroke="var(--border)"/><text x="259" y="197" textAnchor="middle">Gemini</text>
   </g>
   <path d="M29 228h272" stroke="var(--border)"/>
   <circle cx="35" cy="253" r="4" fill="var(--accent)"/><text x="47" y="257" className="graphic-copy">Encrypted credential storage</text>
   <text x="29" y="275" className="graphic-note">Provider access and charges apply.</text>
  </svg>
  <svg className="marketing-panel marketing-panel-two" x="33.333%" y="0" width="33.333%" height="100%" viewBox="0 0 330 300">
   <rect x="9" y="9" width="312" height="282" rx="12" fill="var(--panel)" stroke="var(--border)"/>
   <g transform="translate(29 29)" fill="none" stroke="var(--accent)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m1 7 14-6 14 6-14 6zM1 14l14 6 14-6M1 21l14 6 14-6"/></g>
   <text x="29" y="84" className="graphic-title">Conversation memory</text>
   <text x="29" y="105" className="graphic-copy">Context when you choose it.</text>
   <rect x="29" y="128" width="214" height="34" rx="7" fill="var(--surface)" stroke="var(--border)"/>
   <text x="42" y="149" className="graphic-small">Remember the previous topic?</text>
   <rect x="87" y="174" width="214" height="36" rx="7" fill="var(--active)" stroke="var(--border)"/>
   <text x="100" y="196" className="graphic-small">Continue the conversation.</text>
   <path d="M29 228h272" stroke="var(--border)"/>
   <circle cx="35" cy="253" r="4" fill="var(--accent)"/><text x="47" y="257" className="graphic-copy">Optional, encrypted history</text>
   <text x="29" y="275" className="graphic-note">Up to five exchanges · 24-hour expiry.</text>
  </svg>
  <svg className="marketing-panel marketing-panel-three" x="66.666%" y="0" width="33.333%" height="100%" viewBox="0 0 330 300">
   <rect x="9" y="9" width="312" height="282" rx="12" fill="var(--panel)" stroke="var(--border)"/>
   <g transform="translate(29 29)" fill="none" stroke="var(--accent)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M1 27h28M6 22V12m9 10V2m9 20V8"/></g>
   <text x="29" y="84" className="graphic-title">Usage analytics</text>
   <text x="29" y="105" className="graphic-copy">Know how your AI is being used.</text>
   <rect x="29" y="128" width="272" height="82" rx="7" fill="var(--surface)" stroke="var(--border)"/>
   <text x="42" y="148" className="graphic-small">Token budget</text>
   <rect x="42" y="159" width="246" height="8" rx="4" fill="var(--border)"/>
   <rect x="42" y="159" width="102" height="8" rx="4" fill="var(--accent)"/>
   <text x="42" y="190" className="graphic-note">Requests</text>
   <text x="288" y="190" className="graphic-note" textAnchor="end">Provider-reported usage</text>
   <path d="M29 228h272" stroke="var(--border)"/>
   <circle cx="35" cy="253" r="4" fill="var(--accent)"/><text x="47" y="257" className="graphic-copy">Configurable usage ceilings</text>
   <text x="29" y="275" className="graphic-note">Illustrative display, not billing data.</text>
  </svg>
 </svg>;
}
