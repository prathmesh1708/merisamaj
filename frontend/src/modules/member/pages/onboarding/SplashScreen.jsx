import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Heart, Calendar, ChevronRight, ArrowRight } from 'lucide-react';
import { LanguageChooser, hasChosenLanguage, hasSeenIntro, markIntroSeen } from './LanguageChooser';
import { useAuth } from '../../../../core/auth/useAuth';

const hasStored = (...keys) => {
  try { return keys.every(k => !!localStorage.getItem(k)); } catch { return false; }
};

// Already registered / used the app on this phone: logged in (member or Head), a login
// that can be restored, or logged out after using it. They never see the logo splash.
const isKnownPhone = () =>
  hasSeenIntro() || hasStored('merisamaj_user', 'merisamaj_token') || hasStored('merisamaj_has_session')
  || hasStored('head_has_session', 'head_auth_token');

// This is the start of the USER app: a logged-in person always lands in the user app.
// The Admin and Head panels open only from their own addresses (/admin, /head), even when
// this browser is also logged into them.
const homeFor = (user) => (!(user?.communityId || user?.community) ? '/member/onboarding' : '/member/home');

const slides = [
  {
    icon: Users,
    color: 'text-brand-primary',
    bgColor: 'bg-gradient-to-br from-purple-100 to-violet-50',
    title: 'Your Community, One App',
    description: 'Connect with your samaj members, stay updated with announcements, and participate in community activities.',
  },
  {
    icon: Heart,
    color: 'text-matrimonial-module',
    bgColor: 'bg-gradient-to-br from-pink-100 to-rose-50',
    title: 'Find Your Life Partner',
    description: 'Browse verified matrimonial profiles within your community. Safe, private, and trusted by families.',
  },
  {
    icon: Calendar,
    color: 'text-social-module',
    bgColor: 'bg-gradient-to-br from-blue-100 to-sky-50',
    title: 'Events & Social',
    description: 'Never miss a community event. RSVP, share updates, and connect with fellow members.',
  },
];

const SplashScreen = () => {
  const navigate = useNavigate();
  const { auth } = useAuth();
  const [phase, setPhase] = useState('splash'); // 'splash' | 'language' | 'onboarding'
  const [currentSlide, setCurrentSlide] = useState(0);
  // The logo splash is only for a new install; everyone else goes straight on
  const [showLogo] = useState(() => !isKnownPhone());
  const [splashDone, setSplashDone] = useState(!showLogo);
  useEffect(() => {
    if (!showLogo) return undefined;
    const timer = setTimeout(() => setSplashDone(true), 2200);
    return () => clearTimeout(timer);
  }, [showLogo]);

  useEffect(() => {
    if (phase !== 'splash' || !splashDone || !auth.isInitialized) return;

    // 1. Still logged in → straight to Home (or the panel / setup step they belong to)
    if (auth.isAuthenticated && auth.user) {
      try { localStorage.removeItem('merisamaj_just_registered'); } catch { /* storage unavailable */ }
      markIntroSeen(); // after a logout they go to Login, not through the new-install screens
      navigate(homeFor(auth.user), { replace: true });
      return;
    }
    // A Head logged into the Head Panel opens the user app with that same login
    if (hasStored('head_has_session', 'head_auth_token')) { navigate('/member/home', { replace: true }); return; }

    // 2. Logged out on a phone that has used the app before → Login
    if (hasSeenIntro()) { navigate('/login', { replace: true }); return; }

    // 3. First time (new install): language → intro slides → Login
    setPhase(hasChosenLanguage() ? 'onboarding' : 'language');
  }, [phase, splashDone, auth.isInitialized, auth.isAuthenticated, auth.user, navigate]);

  const finishIntro = () => {
    markIntroSeen();
    navigate('/login');
  };

  if (phase === 'splash' && !showLogo) {
    // Usually gone at once; stays only while a saved login is being restored
    return (
      <div className="h-screen w-full flex items-center justify-center bg-surface">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-primary" />
      </div>
    );
  }

  if (phase === 'splash') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#4C1D95] via-[#6D28D9] to-[#7C3AED] flex flex-col items-center justify-center relative overflow-hidden">
        {/* Animated gradient orbs */}
        <div className="absolute top-1/4 left-1/2 w-96 h-96 bg-purple-400/10 rounded-full -translate-x-1/2 -translate-y-1/2 blur-3xl animate-float" />
        <div className="absolute bottom-1/4 left-1/3 w-64 h-64 bg-violet-300/10 rounded-full blur-2xl" style={{ animationDelay: '-2s' }} />
        <div className="absolute top-1/3 right-1/4 w-48 h-48 bg-fuchsia-400/8 rounded-full blur-2xl animate-float" style={{ animationDelay: '-4s' }} />

        <div className="animate-fade-in flex flex-col items-center z-10">
          <div className="w-22 h-22 bg-white/95 rounded-3xl flex items-center justify-center shadow-2xl shadow-purple-900/30 mb-5 backdrop-blur-md border border-white/20">
            <span className="text-brand-primary text-4xl font-bold font-serif">म</span>
          </div>
          <h1 className="text-white text-3xl font-bold tracking-tight">ApniSamaj</h1>
          <p className="text-white/50 text-sm mt-1.5 font-medium tracking-wide">Your Community, Your Family</p>
        </div>

        <div className="absolute bottom-16">
          <div className="w-7 h-7 border-2 border-white/20 border-t-white rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (phase === 'language') {
    return <LanguageChooser onContinue={() => setPhase('onboarding')} />;
  }

  const slide = slides[currentSlide];
  const isLast = currentSlide === slides.length - 1;

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Skip */}
      <div className="flex justify-end p-5">
        <button onClick={finishIntro} className="text-xs text-text-secondary font-medium press-scale px-3 py-1.5 rounded-full bg-gray-100/80 hover:bg-purple-50 transition-colors">
          Skip
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-8 animate-fade-in" key={currentSlide}>
        <div className={`w-28 h-28 rounded-[32px] ${slide.bgColor} flex items-center justify-center mb-8 shadow-lg`}>
          <slide.icon size={48} className={slide.color} />
        </div>
        <h2 className="text-2xl font-bold text-text-primary text-center leading-tight tracking-tight">{slide.title}</h2>
        <p className="text-sm text-text-secondary text-center mt-3 leading-relaxed max-w-[280px]">{slide.description}</p>
      </div>

      {/* Bottom */}
      <div className="px-8 pb-10">
        {/* Dots */}
        <div className="flex justify-center gap-2 mb-8">
          {slides.map((_, i) => (
            <div key={i} className={`h-2 rounded-full transition-all duration-300 ${i === currentSlide ? 'w-8 bg-gradient-to-r from-brand-primary to-brand-glow' : 'w-2 bg-purple-200/60'}`} />
          ))}
        </div>

        <button
          onClick={() => {
            if (isLast) finishIntro();
            else setCurrentSlide(prev => prev + 1);
          }}
          className="w-full py-3.5 bg-gradient-to-r from-brand-primary to-brand-glow text-white rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 press-scale shadow-lg shadow-purple-500/25"
        >
          {isLast ? 'Get Started' : 'Next'}
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};

export default SplashScreen;
