import { toast } from '../../shared/toast';
import { Button } from '../../shared/components';
import './codebox.css';

/** A gift card code shown as text, with a Copy button. */
export function CodeBox({ code }: { code: string }) {
  async function copy() {
    try { await navigator.clipboard.writeText(code); toast('Code copied', 'ok'); } catch { toast('Press and hold the code to copy it', 'bad'); }
  }
  return (
    <div className="code-box">
      <code className="code-box__code">{code}</code>
      <Button variant="secondary" onClick={() => void copy()}>Copy code</Button>
    </div>
  );
}
