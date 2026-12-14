import { Button, PageHeader } from '../../shared/components';
import './profile.css';

const contactEmail = import.meta.env.VITE_CONTACT_EMAIL || 'snacktic.service@gmail.com';

/**
 * Plain-language terms of service. Have a lawyer in Nigeria read it before public launch, and update it
 * whenever Snacktic starts doing something new (vendors, ambassadors, new kinds of posts).
 */
export default function TermsPage() {
  return (
    <>
      <PageHeader title="Terms of Service" description="The rules for using Snacktic. By creating an account you agree to them." />
      <div className="legal">
        <section>
          <h2>What Snacktic is</h2>
          <p>
            Snacktic is a campus app where students find events, places and news, play games, and collect Crumb Points that can be used for rewards. Snacktic is a middleman. It connects students with events, shops, vendors,
            advertisers and other students, but it does not own, run or control what they offer.
          </p>
        </section>

        <section>
          <h2>Things you deal with outside Snacktic</h2>
          <ul>
            <li>Snacktic is not responsible for what a vendor, shop, event organiser, advertiser or other student says, sells, delivers or does.</li>
            <li>If something is not delivered, is not as described, or a vendor or another person scams you, Snacktic is not liable for your loss or for any claim that follows. Deal with people carefully and at your own risk.</li>
            <li>Snacktic will never message you asking you to send money, share your password, or pay for a reward. If anyone claiming to be Snacktic asks, it is a scam. Please report it.</li>
          </ul>
        </section>

        <section>
          <h2>Crumb Points and rewards</h2>
          <ul>
            <li>Crumb Points have no cash value and cannot be exchanged for money.</li>
            <li>Snacktic may refuse or withhold a reward at its discretion, for example because of cost, stock, delivery problems, or a suspicion of cheating. When it does, the points spent on that reward are returned to you.</li>
            <li>Points gained by cheating, using several accounts, or breaking the Fair play notice can be removed, and the account can be suspended.</li>
            <li>Rewards, prices, points amounts and rules can change at any time.</li>
          </ul>
        </section>

        <section>
          <h2>Your account</h2>
          <ul>
            <li>Give true details and keep your password private. You are responsible for what happens on your account.</li>
            <li>One person, one account.</li>
            <li>We can suspend or remove an account that breaks these terms or harms other people.</li>
          </ul>
        </section>

        <section>
          <h2>What you post</h2>
          <ul>
            <li>Events you send and anonymous posts must be true to the best of your knowledge, legal, and kind. No hate, threats, harassment, nudity, scams or private details about other people.</li>
            <li>Admins check events before they show, and can remove any event or post at any time.</li>
            <li>Anonymous posts do not show your name to other students. For safety and legal reasons, the Snacktic owner can link a post to its account, and may share that with the authorities when the law requires it. See the Privacy notice.</li>
            <li>You keep ownership of what you write, and you let Snacktic show it in the app.</li>
          </ul>
        </section>

        <section>
          <h2>Limits</h2>
          <p>
            Snacktic is provided as it is. It can have mistakes or be unavailable. To the extent the law allows, Snacktic is not liable for losses that come from using the app or from anything done by third parties found through it.
            We may update these terms, and will update this page when we do. Using the app after a change means you accept it. These terms are governed by the laws of Nigeria.
          </p>
          <p>Questions? Contact us at <a href={`mailto:${contactEmail}`}>{contactEmail}</a>. Last updated: 14 December 2026.</p>
        </section>

        <Button variant="secondary" to="/profile">
          Back to Profile
        </Button>
      </div>
    </>
  );
}
