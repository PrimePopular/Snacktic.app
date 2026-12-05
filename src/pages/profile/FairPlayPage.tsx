import { Button, PageHeader } from '../../shared/components';
import './profile.css';

/**
 * The fair-play notice. It is linked from sign-up, Profile and Find a Friend. Plain language, and the owner can change the wording
 * here at any time. Have it checked before public launch.
 */
export default function FairPlayPage() {
  return (
    <>
      <PageHeader title="Fair play" description="How Snacktic keeps points fair for everyone." />
      <div className="legal">
        <section>
          <h2>Play fair</h2>
          <p>
            Snacktic is a fair-play community. If our team finds activity that looks like cheating or abuse, such as fake accounts, scanning your own accounts, or using tricks to earn points, we may remove the points from any account involved.
            We may do this without a long dispute, and we will always keep a record of what we did and why.
          </p>
          <p>Please play fair, and tell us if you see something wrong. You can reach us from Support &amp; Feedback in Profile.</p>
        </section>
        <section>
          <h2>What counts as abuse</h2>
          <ul>
            <li>Making extra accounts to collect points, or to give points to yourself or to friends.</li>
            <li>Scanning your own codes, or arranging scans that are not real meetings.</li>
            <li>Using tools, scripts or edited requests to earn points faster than a real player could.</li>
            <li>Anything that stops other students from enjoying Snacktic.</li>
          </ul>
        </section>
        <Button variant="secondary" to="/profile">
          Back to Profile
        </Button>
      </div>
    </>
  );
}
