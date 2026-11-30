import React, { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { useHeadAuth } from '../../modules/head/auth/useHeadAuth';
import CommunityRequestedScreen from '../../modules/member/pages/onboarding/CommunityRequestedScreen';

const MemberProtectedRoute = () => {
  const { auth, adoptSession } = useAuth();
  const { headAuth } = useHeadAuth();
  const location = useLocation();

  // A Head/Local Head already logged into the Head Panel can switch here without logging in again
  const headToken = headAuth.isAuthenticated ? localStorage.getItem('head_auth_token') : null;
  const canAdoptHeadSession =
    auth.isInitialized &&
    !auth.isAuthenticated &&
    !!headAuth.headUser &&
    !!headToken;

  useEffect(() => {
    if (canAdoptHeadSession) adoptSession(headAuth.headUser, headToken);
  }, [canAdoptHeadSession, adoptSession, headAuth.headUser, headToken]);

  if (!auth.isInitialized || canAdoptHeadSession) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-surface">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-primary"></div>
      </div>
    );
  }

  if (auth.isAuthenticated) {
    const hasCommunity = !!(auth.user?.communityId || auth.user?.community);
    const isOnboardingPath = location.pathname.startsWith('/member/onboarding') || location.pathname.startsWith('/member/splash');
    
    // Allow onboarding if explicitly resuming from home, newly registered, or onboarding resume step is set
    const isResumingOnboarding = !!localStorage.getItem('merisamaj_onboarding_resume_step') ||
                                 localStorage.getItem('merisamaj_just_registered') === 'true' ||
                                 localStorage.getItem('merisamaj_onboarding_from_home') === 'true';

    // Asked for a community that doesn't exist yet ("Other"): wait for the admin
    if (!hasCommunity && auth.user?.requestedCommunity && !isOnboardingPath) {
      return <CommunityRequestedScreen />;
    }

    // Redirect authenticated users without a community to the onboarding flow
    if (!hasCommunity && !isOnboardingPath) {
      return <Navigate to="/member/onboarding" replace />;
    }

    // Registration not finished (skipped a step and logged in later): only onboarding
    // is open until all 4 steps are done. The server refuses member features too.
    const registrationIncomplete = auth.user?.role === 'user' && auth.user?.registrationComplete === false;
    if (registrationIncomplete && hasCommunity && !isOnboardingPath) {
      try {
        if (!localStorage.getItem('merisamaj_onboarding_resume_step')) {
          localStorage.setItem('merisamaj_onboarding_resume_step', `onboarding-${auth.user?.nextRegistrationStep || 3}`);
        }
        sessionStorage.setItem('merisamaj_registration_notice', '1');
      } catch { /* storage unavailable */ }
      return <Navigate to="/member/onboarding" replace />;
    }

    // The admin deleted this member's sub-community: send them to the community /
    // sub-community step until they pick a new one (the server clears the flag).
    const mustChooseSub = !!auth.user?.mustChooseSubCommunity;
    if (hasCommunity && mustChooseSub && !isOnboardingPath) {
      try { localStorage.setItem('merisamaj_onboarding_resume_step', 'onboarding-2'); } catch { /* storage unavailable */ }
      return <Navigate to="/member/onboarding" replace />;
    }

    // If onboarding is complete and not resuming, prevent navigating back to onboarding screen
    if (hasCommunity && location.pathname.startsWith('/member/onboarding') && !isResumingOnboarding && !mustChooseSub && !registrationIncomplete) {
      return <Navigate to="/member/home" replace />;
    }
    
    return <Outlet />;
  }

  return <Navigate to="/member/login" state={{ from: location }} replace />;
};

export default MemberProtectedRoute;
