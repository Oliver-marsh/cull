import { fmtNum } from '../lib/format';
import type { Progress } from '../lib/scan';

export function Loading({ progress }: { progress: Progress & { name: string } }) {
  const { phase, done, total, name } = progress;
  const pct = phase === 'meta' && total ? (done / total) * 100 : 0;
  return (
    <div className="loading screen-in">
      <div className="loading-name">{name}</div>
      <div className={`loading-bar ${phase === 'scan' ? 'indeterminate' : ''}`}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <div className="loading-text">
        {phase === 'scan'
          ? `Finding photos${done ? ` · ${fmtNum(done)}` : '…'}`
          : `Reading capture times · ${fmtNum(done)} / ${fmtNum(total)}`}
      </div>
    </div>
  );
}
