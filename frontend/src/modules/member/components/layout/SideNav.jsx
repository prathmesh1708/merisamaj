import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, Users, Heart, BookOpen, User, Settings, LogOut, MessageCircle, Gift, ShieldCheck, ChevronRight } from 'lucide-react';
import { useData } from '../../context/DataProvider';
import { useAuth } from '../../../../core/auth/useAuth';
import { useHeadAuth } from '../../../head/auth/useHeadAuth';
import { useNotifications } from '../../context/NotificationContext';
import { isMemberApproved, showApprovalRequiredNotice } from '../../utils/approvalUtils';
import { useReferralProgramActive } from '../../hooks/useReferralProgram';

const tabPaths = ['/member/home', '/member/social', '/member/matrimonial', '/member/directory', '/member/profile'];
const hiddenPaths = ['/member/events', '/member/groups', '/member/notifications', '/member/splash', '/member/login', '/member/setup-profile', '/member/select-community', '/member/verify-otp'];

export const SideNav = () => {
  // Admin's referral program ON/OFF (called before any early return)
  const referralProgramActive = useReferralProgramActive();
  const location = useLocation();
  const { logoutUser, currentUser } = useData();
  const { auth } = useAuth();
  const { headAuth } = useHeadAuth();
  const { unreadChatCount } = useNotifications();

  const activeUser = auth?.isAuthenticated ? auth?.user : currentUser;
  const effectiveRole = activeUser?.role;
  const isHeadUser = activeUser && ['head', 'sub_head', 'admin'].includes(effectiveRole);
  const isApproved = isMemberApproved(activeUser);
  
  const shouldHide = hiddenPaths.some(p => location.pathname.startsWith(p));
  const pathSegments = location.pathname.split('/').filter(Boolean);
  if (shouldHide || pathSegments.length > 2) {
    return null;
  }

  // Matrimony is hidden when the member's community plan has that module
  // switched off (Admin → Subscriptions → assign a plan without the feature).
  const communitySettings = activeUser?.communityModuleSettings || activeUser?.communityId?.settings || {};
  const matrimonialEnabled = communitySettings.matrimonialEnabled !== false;
  const socialEnabled = communitySettings.socialFeedEnabled !== false;
  const chatEnabled = communitySettings.chatEnabled !== false;
  const directoryEnabled = communitySettings.directoryEnabled !== false;
  const memberDirectoryEnabled = communitySettings.memberDirectoryEnabled !== false;
  // Community module on AND Admin's referral program ON
  const referralEnabled = communitySettings.referralEnabled !== false && referralProgramActive !== false;

  const navItems = [
    { name: 'Home', path: '/member/home', icon: Home },
    ...(socialEnabled ? [{ name: 'Social', path: '/member/social', icon: Users }] : []),
    ...(matrimonialEnabled ? [{ name: 'Matrimony', path: '/member/matrimonial', icon: Heart }] : []),
    ...(chatEnabled ? [{ name: 'Chat', path: '/member/chat', icon: MessageCircle }] : []),
    ...(directoryEnabled && memberDirectoryEnabled ? [{ name: 'Directory', path: '/member/directory', icon: BookOpen }] : []),
    ...(referralEnabled ? [{ name: 'Refer & Earn', path: '/member/referral', icon: Gift }] : []),
    { name: 'Profile', path: '/member/profile', icon: User },
  ];

  const handleNavClick = (e, item) => {
    const unrestrictedPaths = ['/member/home', '/member/profile', '/member/referral', '/member/chat', '/member/matrimonial'];
    if (!isApproved && !unrestrictedPaths.includes(item.path)) {
      e.preventDefault();
      showApprovalRequiredNotice(item.name);
    }
  };

  return (
    <div className="hidden md:flex flex-col w-[260px] h-screen bg-gradient-to-b from-[#1e1145] via-[#25175a] to-[#2d1b69] fixed top-0 left-0 border-r border-white/5 z-20 overflow-y-auto scrollbar-hide">
      {/* Brand Logo */}
      <div className="px-6 pt-7 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-400 to-violet-600 flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-purple-500/30">
            म
          </div>
          <div>
            <h1 className="text-[18px] font-bold text-white tracking-tight">ApniSamaj</h1>
            <p className="text-[10px] font-medium text-purple-300/60 tracking-wide">Your Community Platform</p>
          </div>
        </div>
      </div>

      {/* Privileged Head Panel Switcher Button — ONLY visible to Community Head, Local Head or Admin */}
      {isHeadUser && (
        <div className="px-3 mb-2">
          <NavLink
            to="/head/dashboard"
            className="p-3 bg-gradient-to-r from-amber-500/20 via-purple-500/20 to-indigo-500/20 border border-amber-400/40 rounded-xl text-amber-200 flex items-center justify-between shadow-sm hover:border-amber-400 hover:bg-amber-500/30 transition-all font-bold text-xs group"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-amber-400 animate-pulse shrink-0" />
              <span className="truncate">{effectiveRole === 'sub_head' ? 'Local Head Panel' : 'Head Control Panel'}</span>
            </div>
            <ChevronRight size={14} className="text-amber-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </NavLink>
        </div>
      )}

      {/* Separator */}
      <div className="mx-5 h-[1px] bg-gradient-to-r from-transparent via-purple-400/20 to-transparent mb-3" />

      {/* Navigation */}
      <nav className="flex-1 px-3 py-2 space-y-1">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <NavLink 
              key={item.name}
              to={item.path}
              replace
              onClick={(e) => handleNavClick(e, item)}
              className={`flex items-center px-4 py-3 rounded-xl transition-all duration-250 group relative ${
                isActive 
                  ? 'bg-white/10 text-white font-semibold' 
                  : 'text-purple-200/60 hover:bg-white/5 hover:text-purple-100'
              }`}
            >
              {/* Active left accent bar */}
              {isActive && (
                <div className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-gradient-to-b from-purple-400 to-violet-400" />
              )}
              
              <item.icon 
                size={20} 
                strokeWidth={isActive ? 2.5 : 2} 
                className={`mr-3 transition-all duration-300 ${isActive ? 'text-purple-300' : 'text-purple-400/50 group-hover:text-purple-300/70'}`}
                fill={isActive && item.icon === Heart ? 'currentColor' : 'none'}
              />
              <span className={`text-[14px] ${isActive ? 'font-semibold' : 'font-medium'}`}>
                {item.name}
              </span>

              {/* Chat Unread Badge */}
              {item.name === 'Chat' && unreadChatCount > 0 && (
                <span className="ml-auto px-2 py-0.5 bg-gradient-to-r from-rose-500 to-red-600 text-white text-[11px] font-black rounded-full shadow-md shadow-rose-500/30">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="px-3 pb-5 space-y-1">
        <div className="mx-2 mb-2 h-[1px] bg-gradient-to-r from-transparent via-purple-400/15 to-transparent" />
        <NavLink 
          to="/member/settings"
          className="flex items-center px-4 py-2.5 text-purple-200/50 hover:bg-white/5 hover:text-purple-100 rounded-xl transition-all"
        >
          <Settings size={18} className="mr-3 text-purple-400/40" />
          <span className="text-[13px] font-medium">Settings</span>
        </NavLink>
        <button 
          onClick={logoutUser}
          className="w-full flex items-center px-4 py-2.5 text-rose-300/60 hover:bg-rose-500/10 hover:text-rose-300 rounded-xl transition-all"
        >
          <LogOut size={18} className="mr-3" />
          <span className="text-[13px] font-medium">Logout</span>
        </button>
      </div>
    </div>
  );
};
