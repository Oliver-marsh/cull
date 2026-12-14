import { useState } from 'react';

const URL_TO_SHARE = `${location.origin}/app/`;

export function MobileScreen({ onContinue }: { onContinue: () => void }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(URL_TO_SHARE);
    } catch {
      const t = document.createElement('textarea');
      t.value = URL_TO_SHARE;
      document.body.appendChild(t);
      t.select();
      document.execCommand('copy');
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="mobile screen-in">
      <div className="brand small">
        <span className="brand-mark" aria-hidden>
          <span />
        </span>
        <h1>Cull</h1>
      </div>
      <h2>Cull works best on a computer</h2>
      <p className="muted">
        It opens a whole folder of photos from your drive and is built for a keyboard or game controller. Open this
        link in Chrome or Edge on your PC or Mac:
      </p>
      <div className="mobile-link">{URL_TO_SHARE.replace(/^https?:\/\//, '')}</div>
      <button className="btn-primary big" onClick={copy}>
        {copied ? 'Link copied ✓' : 'Copy link'}
      </button>
      <div className="mobile-alt">
        <a href="/">What is Cull?</a>
        <button className="linkish" onClick={onContinue}>
          Try it here anyway
        </button>
      </div>
    </div>
  );
}
