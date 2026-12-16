import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const TABS = ['matches', 'activity', 'messenger', 'my-profile'];

/**
 * Where the member is inside Matrimonial, kept in the page address so that the phone's
 * Back button / swipe goes back one screen instead of leaving Matrimonial:
 *   ?tab=     activity | messenger | my-profile   (no tab = Matches)
 *   &view=    sub-page of Activity: visits | shortlisted | contacts | interests
 *   &screen=  settings screen of My profile: visibility | privacy | photos | …
 *   &sheet=   open bottom sheet: filter | reopen
 *   &list=    selected list inside a page (Received / Sent …); changing it is not a Back step
 *
 * Each history entry remembers (location.state.matri):
 *   depth       how many entries were opened on top of the first one
 *   tabDepth    the depth at which the current tab was opened
 *   fromMatches the first entry is the Matches tab
 */
export const useMatrimonialNav = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const at = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const view = params.get('view');
    const tab = TABS.includes(params.get('tab')) ? params.get('tab') : (view ? 'activity' : 'matches');
    return {
      tab,
      view: tab === 'activity' ? view : null,
      screen: params.get('screen'),
      sheet: params.get('sheet'),
      list: params.get('list')
    };
  }, [location.search]);

  const { depth = 0, tabDepth = 0, fromMatches = at.tab === 'matches' } = location.state?.matri || {};

  // A second tap while the first Back is still running must not go back twice
  const goingBack = useRef(false);
  useEffect(() => { goingBack.current = false; }, [location]);

  // True when the member already moved to another screen (for example pressed Back while
  // a save was still running). Old handlers must then not move them again.
  const isStale = useCallback(() => goingBack.current
    || window.location.pathname !== location.pathname
    || window.location.search !== location.search, [location.pathname, location.search]);

  const open = useCallback((values, options) => {
    const params = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) => {
      if (value && !(key === 'tab' && value === 'matches')) params.set(key, value);
    });
    const search = params.toString();
    navigate({ pathname: location.pathname, search: search ? `?${search}` : '' }, options);
  }, [navigate, location.pathname]);

  const back = useCallback((steps) => { goingBack.current = true; navigate(-steps); }, [navigate]);

  /** Opens a sub-page, settings screen or sheet on top of the current one. */
  const push = useCallback((values) => {
    if (isStale()) return;
    open({ tab: at.tab, ...values }, { state: { matri: { depth: depth + 1, tabDepth, fromMatches } } });
  }, [isStale, open, at.tab, depth, tabDepth, fromMatches]);

  /** Back arrow. `parent` is shown when this page was opened directly (from a notification). */
  const goBack = useCallback((parent = {}) => {
    if (isStale()) return;
    if (depth > tabDepth) back(1);
    else open({ tab: at.tab, ...parent }, { replace: true, state: { matri: { depth, tabDepth, fromMatches } } });
  }, [isStale, back, open, at.tab, depth, tabDepth, fromMatches]);

  /** Switches tab. Back from any tab returns to Matches, then leaves Matrimonial. */
  const openTab = useCallback((tab) => {
    if (isStale()) return;
    if (tab === at.tab) {
      // Tapping the open tab returns to its first page
      if (depth > tabDepth) back(depth - tabDepth);
      else if (at.view || at.screen) open({ tab }, { replace: true, state: { matri: { depth, tabDepth, fromMatches } } });
    } else if (tab === 'matches') {
      if (fromMatches && depth > 0) back(depth);
      else open({ tab }, { replace: true });
    } else if (at.tab === 'matches') {
      open({ tab }, { state: { matri: { depth: depth + 1, tabDepth: depth + 1, fromMatches: true } } });
    } else {
      open({ tab }, { replace: true, state: { matri: { depth, tabDepth: depth, fromMatches } } });
    }
  }, [isStale, back, open, at, depth, tabDepth, fromMatches]);

  /** Selects a list inside the page; kept when the member opens a profile and comes back. */
  const setList = useCallback((list) => {
    if (isStale()) return;
    open({ ...at, list }, { replace: true, state: location.state });
  }, [isStale, open, at, location.state]);

  return { ...at, push, goBack, openTab, setList };
};
