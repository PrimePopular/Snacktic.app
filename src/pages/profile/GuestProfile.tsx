import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from '../../core/router';
import { openOnboarding } from '../../features/onboarding';
import { listRewards } from '../../features/points';
import type { Reward } from '../../features/points';
import { pictureUrl } from '../../services/pictures';
import { isDatabaseConfigured } from '../../services/database';
import { GoogleButton, useAuth, useSignupBonus } from '../../features/authentication';
import {
  MIN_PASSWORD_LENGTH,
  validateEmail,
  validateFullName,
  validatePassword,
  validatePhone,
  validateUsername,
} from '../../features/authentication/validation';
import { Button, Card, CheckboxField, Logo, PasswordField, TextField } from '../../shared/components';
import { appVersionLabel } from '../../shared/version';
import { InstallCard } from '../../pwa/install';
import { SoundToggle } from './SoundToggle';

type Mode = 'signup' | 'signin' | 'reset';

/** A row of real rewards with pictures, so the sign-up screen shows what the points are for. Hidden if there is nothing to show. */
function Showcase() {
  const [items, setItems] = useState<Reward[]>([]);
  useEffect(() => {
    if (!isDatabaseConfigured) return;
    let active = true;
    void listRewards()
      .then((all) => active && setItems(all.filter((r) => r.imagePath && r.stock !== 0).slice(0, 8)))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  if (items.length < 2) return null;
  return (
    <ul className="guest-showcase" aria-label="Some of the rewards you can get">
      {items.map((r) => (
        <li key={r.id}>
          <img src={pictureUrl(r.imagePath as string)} alt="" loading="lazy" decoding="async" />
          <span>{r.name}</span>
        </li>
      ))}
    </ul>
  );
}

/** What a guest sees: a welcome and the account forms. Guests can still use the rest of the app. */
const STEP_NAMES = ['You', 'Contact', 'Password'];

/** Three connected dots: the line between them fills as each step is finished. */
function SignupSteps({ step }: { step: number }) {
  return (
    <ol className="steps" aria-label={`Step ${step + 1} of 3`}>
      {STEP_NAMES.map((name, i) => (
        <li key={name} className={`steps__item ${i < step ? 'steps__item--done' : ''} ${i === step ? 'steps__item--now' : ''}`}>
          <span className="steps__dot">{i < step ? '✓' : i + 1}</span>
          <span className="steps__name">{name}</span>
        </li>
      ))}
    </ol>
  );
}

export function GuestProfile() {
  const auth = useAuth();
  const bonus = useSignupBonus();
  const [mode, setMode] = useState<Mode>('signup');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errors, setErrors] = useState<{ fullName?: string; username?: string; phone?: string; email?: string; password?: string }>({});
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Sign-up is three short steps so it never feels like a wall of fields.
  const [step, setStep] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const firstStep = useRef(true);
  useEffect(() => {
    // Moving to another step brings the step line back into view.
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    formRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [step]);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const touch = (key: string) => () => setTouched((t) => (t[key] ? t : { ...t, [key]: true }));
  // Errors show while typing (once a field has been left or has text), not only after submitting.
  const live = {
    fullName: fullName && touched.fullName ? validateFullName(fullName) ?? undefined : undefined,
    username: username && touched.username ? validateUsername(username) ?? undefined : undefined,
    phone: phone && touched.phone ? validatePhone(phone) ?? undefined : undefined,
    email: email && touched.email ? validateEmail(email) ?? undefined : undefined,
  };
  const shown = (key: 'fullName' | 'username' | 'phone' | 'email') => errors[key] ?? live[key];

  function switchMode(next: Mode) {
    setMode(next);
    setStep(0);
    setTouched({});
    setErrors({});
    setFormMessage(null);
    setNotice(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormMessage(null);
    setNotice(null);

    if (mode === 'reset') {
      const emailError = validateEmail(email) ?? undefined;
      setErrors({ email: emailError });
      if (emailError) return;
      setBusy(true);
      const result = await auth.requestPasswordReset(email);
      setBusy(false);
      if (!result.ok) setFormMessage(result.message);
      else setNotice('If an account exists for that email, a reset link is on its way. Check your inbox and your spam folder.');
      return;
    }

    const nextErrors = {
      fullName: mode === 'signup' ? validateFullName(fullName) ?? undefined : undefined,
      username: mode === 'signup' ? validateUsername(username) ?? undefined : undefined,
      phone: mode === 'signup' ? validatePhone(phone) ?? undefined : undefined,
      email: validateEmail(email) ?? undefined,
      password: mode === 'signup' ? validatePassword(password) ?? undefined : password ? undefined : 'Enter your password.',
    };
    setErrors(nextErrors);
    if (mode === 'signup' && step < 2) {
      // Only check the fields on this step, then move on.
      const here = step === 0 ? [nextErrors.fullName, nextErrors.username] : [nextErrors.email, nextErrors.phone];
      setErrors(step === 0 ? { fullName: nextErrors.fullName, username: nextErrors.username } : { email: nextErrors.email, phone: nextErrors.phone });
      if (here.some(Boolean)) return;
      setStep(step + 1);
      return;
    }
    if (nextErrors.fullName || nextErrors.username || nextErrors.phone || nextErrors.email || nextErrors.password) {
      // A mistake on an earlier step: go back to it.
      if (mode === 'signup') setStep(nextErrors.fullName || nextErrors.username ? 0 : nextErrors.email || nextErrors.phone ? 1 : 2);
      return;
    }

    if (mode === 'signup' && !acceptedTerms) {
      setFormMessage('Please tick the box to accept the Terms of Service and Privacy notice.');
      return;
    }

    setBusy(true);
    const result =
      mode === 'signup'
        ? await auth.signUp({ fullName, phone, email, password, username, marketingOptIn })
        : await auth.signIn(email, password);
    setBusy(false);

    if (!result.ok) {
      setFormMessage(result.message);
    } else if (result.needsEmailConfirmation) {
      setNotice('Almost there! Check your email and tap the confirmation link, then sign in.');
      setMode('signin');
      setPassword('');
    }
    // On success without confirmation, the auth state changes and this screen is replaced.
  }

  return (
    <>
      <Card tone="dark" className="guest-hero">
        <Logo size={56} tone="light" />
        <h1>{bonus > 0 ? `Sign up and get ${bonus} Crumb Points` : 'Sign up to start earning'}</h1>
        <p>Keep your Crumb Points, play games and get rewards.</p>
      </Card>

      <Showcase />

      <div className="segmented" role="group" aria-label="Account options">
        <button type="button" aria-pressed={mode === 'signup'} onClick={() => switchMode('signup')}>
          Create account
        </button>
        <button type="button" aria-pressed={mode === 'signin'} onClick={() => switchMode('signin')}>
          Sign in
        </button>
      </div>

      {mode !== 'reset' && (
        <>
          <GoogleButton label={mode === 'signup' ? 'Sign up with Google' : 'Sign in with Google'} />
          <p className="text-secondary text-small" style={{ textAlign: 'center' }}>
            or use your email
          </p>
        </>
      )}

      <form className="auth-form" ref={formRef} onSubmit={handleSubmit} noValidate>
        {mode === 'reset' && (
          <div className="auth-form__intro">
            <h2>Reset your password</h2>
            <p className="text-secondary">Enter the email you signed up with and we'll send you a link to choose a new password.</p>
          </div>
        )}

        {notice && (
          <p className="form-notice" role="status">
            {notice}
          </p>
        )}

        {mode === 'signup' && <SignupSteps step={step} />}

        {mode === 'signup' && step === 0 && (
          <div className="auth-step" key="step-0">
            <h2 className="auth-step__title">First, who are you?</h2>
            <TextField
              label="Your name"
              hint="Your real name. Only the Snacktic team can see it."
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              onBlur={touch('fullName')}
              error={shown('fullName')}
              autoComplete="name"
              maxLength={60}
            />
            <TextField
              label="Nickname"
              hint="The name you'd like to be called. Friends use it to send you points. Letters, numbers and underscores only."
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onBlur={touch('username')}
              error={shown('username')}
              autoComplete="username"
              autoCapitalize="none"
              maxLength={20}
            />
          </div>
        )}

        {mode === 'signup' && step === 1 && (
          <div className="auth-step" key="step-1">
            <h2 className="auth-step__title">How can we reach you?</h2>
          <TextField
            label="WhatsApp number (optional)"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            onBlur={touch('phone')}
            error={shown('phone')}
            hint="Only used to contact you about rewards you order. Start with 0 or +234. You can add it later."
            autoComplete="tel"
            maxLength={25}
          />
          </div>
        )}

        {(mode !== 'signup' || step === 1) && (
        <TextField
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={touch('email')}
          error={shown('email')}
          autoComplete="email"
          inputMode="email"
        />
        )}

        {mode !== 'reset' && (mode !== 'signup' || step === 2) && (
          <PasswordField
            label="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          />
        )}

        {mode === 'signup' && step === 2 && (
          <p className={`rule-line ${password.length >= MIN_PASSWORD_LENGTH ? 'rule-line--ok' : ''}`} aria-live="polite">
            <span className="rule-line__tick" aria-hidden="true">{password.length >= MIN_PASSWORD_LENGTH ? '✓' : '○'}</span>
            {password.length >= MIN_PASSWORD_LENGTH ? 'Strong enough' : `At least ${MIN_PASSWORD_LENGTH} characters (${password.length} so far)`}
          </p>
        )}

        {mode === 'signin' && (
          <button type="button" className="link-button" onClick={() => switchMode('reset')}>
            Forgot password?
          </button>
        )}

        {mode === 'signup' && step === 2 && (
          <CheckboxField checked={acceptedTerms} onChange={(e) => { setAcceptedTerms(e.target.checked); setFormMessage(null); }}>
            I have read and accept the <Link to="/terms">Terms of Service</Link> and the <Link to="/privacy">Privacy notice</Link>. Required.
          </CheckboxField>
        )}

        {mode === 'signup' && step === 2 && (
          <CheckboxField checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)}>
            Send me news and offers by email. Optional, and you can change this any time in your profile.
          </CheckboxField>
        )}

        {formMessage && (
          <p className="form-error" role="alert">
            {formMessage}
          </p>
        )}

        {mode === 'signup' && step === 2 && (
          <p className="text-xs text-secondary">
            We store your name and email to run your account. <Link to="/privacy">How we use them</Link>. Please play fair: <Link to="/fair-play">Fair play notice</Link>.
          </p>
        )}

        <Button type="submit" disabled={busy}>
          {busy ? 'One moment…' : mode === 'signup' ? (step < 2 ? 'Next' : 'Create account') : mode === 'signin' ? 'Sign in' : 'Send reset link'}
        </Button>
        {mode === 'signup' && step > 0 && (
          <button type="button" className="link-button" onClick={() => setStep(step - 1)}>
            Back
          </button>
        )}

        {mode === 'reset' && (
          <button type="button" className="link-button" onClick={() => switchMode('signin')}>
            Back to sign in
          </button>
        )}
      </form>

      <p className="guest-links">
        <button type="button" className="link-button" onClick={openOnboarding}>
          Take a quick tour and earn points
        </button>
        <span aria-hidden="true"> · </span>
        <Link to="/about">About</Link>
        <span aria-hidden="true"> · </span>
        <Link to="/privacy">Privacy</Link>
        <span aria-hidden="true"> · </span>
        <Link to="/terms">Terms</Link>
        <span aria-hidden="true"> · </span>
        <Link to="/fair-play">Fair play</Link>
      </p>

      <div className="guest-settings">
        <InstallCard />
        <SoundToggle />
        <Button variant="secondary" to="/support">
          Report a problem or send feedback
        </Button>
        <p className="text-xs text-secondary">{appVersionLabel()}</p>
      </div>
    </>
  );
}
