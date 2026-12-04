import React, { useState } from 'react';
import {
  Keyboard,
  Mail,
  Lock,
  User as UserIcon,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  BarChart3,
  Trophy,
  HelpCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'signin' | 'signup' | 'forgot';

export const AuthScreen: React.FC = () => {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showEmailHelp, setShowEmailHelp] = useState(false);

  const [copiedDomain, setCopiedDomain] = useState(false);
  const currentHostname =
    typeof window !== 'undefined' ? window.location.hostname : 'localhost';

  const handleCopyHostname = async () => {
    try {
      await navigator.clipboard.writeText(currentHostname);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowEmailHelp(false);
    setSubmitting(true);
    try {
      await signInWithGoogle({ email, displayName });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowEmailHelp(false);
    setSubmitting(true);

    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else if (mode === 'signup') {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters long.');
        }
        await signUpWithEmail(email, password, displayName);
      } else if (mode === 'forgot') {
        if (!email.trim()) {
          throw new Error('Please enter your account email address.');
        }
        await resetPassword(email);
        setSuccessMsg('Password reset complete. You can now sign in with a new password.');
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setErrorMsg('Invalid email or password. Please verify your credentials.');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('An account with this email already exists. Please sign in instead.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* Ambient Liquid Glass Mesh Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-48 -left-48 w-[520px] h-[520px] rounded-full bg-violet-600/20 blur-3xl" />
        <div className="absolute top-1/3 -right-48 w-[480px] h-[480px] rounded-full bg-blue-600/15 blur-3xl" />
        <div className="absolute -bottom-48 left-1/3 w-[500px] h-[500px] rounded-full bg-purple-600/15 blur-3xl" />
      </div>

      {/* Top Bar Contract: 3 Zones */}
      <header className="relative z-10 flex items-center justify-between gap-8 px-8 py-5 border-b border-white/15 bg-white/5 backdrop-blur-xl">
        <a
          href="#top"
          className="text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          TypeRush
        </a>

        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-300">
          <a
            href="#features"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Telemetry
          </a>
          <a
            href="#ai-engine"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            AI Passages
          </a>
          <a
            href="#modes"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Challenge Modes
          </a>
          <a
            href="#leaderboards"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Leaderboards
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={submitting}
            className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-full border border-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Quick Launch
          </button>
        </div>
      </header>

      {/* Main Split Viewport */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left Column: Value Proposition & Platform Preview */}
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-4">
            <p className="text-xs font-medium text-violet-300 tracking-wide">
              Desktop Typing Speed Challenge Platform · Windows &amp; macOS
            </p>
            <h1
              className="text-4xl xl:text-5xl font-extrabold tracking-tight text-white leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Precision keyboard telemetry powered by adaptive AI passages.
            </h1>
            <p className="text-base text-slate-300 max-w-2xl leading-relaxed">
              Benchmark your real-time keystroke velocity, practice across 11 specialized domains generated dynamically by Google Gemini, and track long-term accuracy gains in a distraction-free desktop workspace.
            </p>
          </div>

          {/* Interactive Sample Monospace Preview Card */}
          <div
            id="features"
            className="bg-white/10 backdrop-blur-xl border border-white/25 rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between text-xs text-slate-400 border-b border-white/10 pb-3">
              <span>Live Engine Preview · Artificial Intelligence · 60s Sprint</span>
              <span className="font-typing-jetbrains text-violet-300">
                118 WPM · 99.2% ACC
              </span>
            </div>
            <p className="font-typing-jetbrains text-lg leading-relaxed select-none">
              <span className="text-emerald-400">
                Transformer architectures rely on self-attention mechanisms to weigh the relevance
              </span>{' '}
              <span className="bg-red-500/30 text-red-300 underline decoration-red-400">
                fo
              </span>{' '}
              <span className="text-white border-l-2 border-violet-400 pl-0.5">
                each token within a sequence, enabling deep contextual understanding across long documents.
              </span>
            </p>
          </div>

          {/* 3 Feature Highlights */}
          <div id="ai-engine" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white/10 backdrop-blur-xl border border-white/25 rounded-2xl p-5">
              <Sparkles className="w-5 h-5 text-violet-400 mb-3" />
              <h3 className="text-sm font-semibold text-white mb-1">
                Dynamic Gemini Passages
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Fresh, unrepeated passages tailored across 5 difficulty tiers and 11 subject categories.
              </p>
            </div>
            <div id="modes" className="bg-white/10 backdrop-blur-xl border border-white/25 rounded-2xl p-5">
              <BarChart3 className="w-5 h-5 text-blue-400 mb-3" />
              <h3 className="text-sm font-semibold text-white mb-1">
                Keystroke Analytics
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Character-level accuracy, net vs. raw WPM trends, and daily practice time goals.
              </p>
            </div>
            <div id="leaderboards" className="bg-white/10 backdrop-blur-xl border border-white/25 rounded-2xl p-5">
              <Trophy className="w-5 h-5 text-purple-400 mb-3" />
              <h3 className="text-sm font-semibold text-white mb-1">
                Verified Cloud Rankings
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Server-validated scores with privacy-first opt-in global leaderboards.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Authentication Card */}
        <div className="lg:col-span-5">
          <div className="bg-white/10 backdrop-blur-xl border border-white/25 rounded-2xl p-8 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-bold text-white">
                  {mode === 'signin'
                    ? 'Sign in to TypeRush'
                    : mode === 'signup'
                    ? 'Create your account'
                    : 'Reset your password'}
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  {mode === 'signin'
                    ? 'Access your personal telemetry, history, and custom settings.'
                    : mode === 'signup'
                    ? 'Start tracking your desktop typing velocity and personal records.'
                    : 'Enter your email to receive a password reset link.'}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-white/25 flex items-center justify-center text-violet-300">
                <Keyboard className="w-5 h-5" />
              </div>
            </div>

            {/* Mode Switch Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900/70 border border-white/15 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {errorMsg && (
              <div className="mb-5 p-3.5 rounded-xl bg-red-500/15 border border-red-400/30 text-xs text-red-200 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p>{errorMsg}</p>
                  {showEmailHelp && (
                    <p className="text-slate-300">
                      Tip: Google Sign-In is ready immediately, or enable Email/Password in Firebase Console &rarr; Authentication &rarr; Sign-in method.
                    </p>
                  )}
                </div>
              </div>
            )}

            {successMsg && (
              <div className="mb-5 p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-200 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p>{successMsg}</p>
              </div>
            )}

            {/* Google Sign-In Primary Button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-white text-slate-900 hover:bg-slate-100 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors shadow cursor-pointer disabled:opacity-50 mb-5"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="relative flex py-2 items-center mb-5">
              <div className="flex-grow border-t border-white/15" />
              <span className="flex-shrink mx-3 text-xs text-slate-400">
                or use email &amp; password
              </span>
              <div className="flex-grow border-t border-white/15" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Display Name
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Mercer"
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border border-white/20 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-400"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border border-white/20 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-400"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-slate-300">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setErrorMsg(null);
                          setSuccessMsg(null);
                        }}
                        className="text-xs text-violet-300 hover:text-violet-200 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border border-white/20 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-400"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm flex items-center justify-center gap-2 border border-white/25 transition-colors cursor-pointer disabled:opacity-50"
              >
                <span>
                  {submitting
                    ? 'Please wait...'
                    : mode === 'signin'
                    ? 'Sign In'
                    : mode === 'signup'
                    ? 'Create Account'
                    : 'Send Reset Link'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {mode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="w-full text-center text-xs text-slate-300 hover:text-white pt-1 cursor-pointer"
                >
                  Back to Sign In
                </button>
              )}
            </form>

            <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
              <span>Private Firestore Records</span>
              <button
                type="button"
                onClick={() => setShowEmailHelp((prev) => !prev)}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Auth Setup Info
              </button>
            </div>

            {showEmailHelp && (
              <div className="mt-3 p-3.5 rounded-xl bg-slate-900/90 border border-white/15 text-xs text-slate-300 space-y-2.5">
                <p className="font-semibold text-white">
                  Instant Hybrid Auth &amp; Firebase Console Setup:
                </p>
                <p className="leading-relaxed">
                  TypeRush automatically enables instant account creation and sign-in even before you configure your Firebase Console. To sync directly with Firebase Auth popups, add this domain in{' '}
                  <span className="text-white font-medium">
                    Firebase Console &rarr; Authentication &rarr; Settings &rarr; Authorized domains
                  </span>
                  :
                </p>
                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-950 border border-white/15">
                  <code className="font-typing-jetbrains text-[11px] text-violet-300 truncate">
                    {currentHostname}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyHostname}
                    className="px-2.5 py-1 rounded-md bg-violet-600 hover:bg-violet-500 text-white font-semibold text-[11px] shrink-0 cursor-pointer"
                  >
                    {copiedDomain ? 'Copied!' : 'Copy Domain'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 px-8 py-4 border-t border-white/10 text-xs text-slate-400 flex items-center justify-between">
        <span>TypeRush Desktop Platform</span>
        <span>Built for Windows &amp; macOS Keyboards</span>
      </footer>
    </div>
  );
};
