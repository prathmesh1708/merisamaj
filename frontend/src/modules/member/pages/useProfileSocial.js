import { useEffect } from 'react';
import { useAuth } from '../../../core/auth/useAuth';

export function useProfileSocial(currentUser, requestFollowData, requestSocialData) {
  const { auth } = useAuth();
  const viewer = auth?.isAuthenticated ? auth.user : currentUser;
  const settings = viewer?.communityModuleSettings || viewer?.communityId?.settings;
  const enabled = Boolean(viewer) && settings?.socialFeedEnabled !== false;

  useEffect(() => {
    if (!enabled) return;
    requestFollowData?.();
    requestSocialData?.();
  }, [enabled, requestFollowData, requestSocialData]);

  return enabled;
}

export function useFamilyEnabled(currentUser) {
  const { auth } = useAuth();
  const viewer = auth?.isAuthenticated ? auth.user : currentUser;
  const settings = viewer?.communityModuleSettings || viewer?.communityId?.settings;
  return Boolean(viewer) && settings?.familyEnabled !== false;
}
