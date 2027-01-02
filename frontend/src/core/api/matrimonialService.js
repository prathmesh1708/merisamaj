/**
 * matrimonialService.js
 * All Axios calls for the Matrimonial module.
 */
import { axiosPrivate } from './axiosPrivate';

const BASE  = '/member/matrimonial';
const NOTIF = '/member/notifications';

// ─── Profile ──────────────────────────────────────────────────────────────────
export const matrimonialProfileService = {
  createProfile:   (data)       => axiosPrivate.post(`${BASE}/profile`, data),
  updateProfile:   (data)       => axiosPrivate.put(`${BASE}/profile`, data),
  getMyProfile:    ()           => axiosPrivate.get(`${BASE}/profile/me`),
  getUserProfile:  (id)         => axiosPrivate.get(`${BASE}/profile/${id}`),
  searchProfiles:  (params)     => axiosPrivate.get(`${BASE}/profile/search`, { params }),
  // Visibility & Privacy Settings
  getVisibilitySettings: ()           => axiosPrivate.get(`${BASE}/profile/visibility`),
  updateVisibilitySettings: (data)   => axiosPrivate.put(`${BASE}/profile/visibility`, data),
  getAvailableCommunities: ()        => axiosPrivate.get(`${BASE}/profile/communities`),
  getAvailableCommunitiesWithCounts: () => axiosPrivate.get(`${BASE}/profile/communities-with-counts`),
  // params: the communities chosen on the visibility screen (myCommunity, subCommunities, otherScope, communities)
  getAvailableLocations:   (params)  => axiosPrivate.get(`${BASE}/profile/locations`, { params }),
  getPreferenceOptions:    ()        => axiosPrivate.get(`${BASE}/profile/preference-options`),
  getAccountStatusPolicy: () => axiosPrivate.get(`${BASE}/profile/account-status`),
  setAccountStatus:        (status)  => axiosPrivate.put(`${BASE}/profile/account-status`, { status }),
  // Photos
  uploadPhotos:    (formData)   => axiosPrivate.post(`${BASE}/profile/photos/upload`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  getPhotos:       ()           => axiosPrivate.get(`${BASE}/profile/photos/all`),
  setPrimaryPhoto: (photoId)    => axiosPrivate.put(`${BASE}/profile/photos/${photoId}/primary`),
  reorderPhotos:   (photoIds)   => axiosPrivate.put(`${BASE}/profile/photos/reorder`, { photoIds }),
  deletePhoto:     (photoId)    => axiosPrivate.delete(`${BASE}/profile/photos/${photoId}`),
};

// ─── Subscription ─────────────────────────────────────────────────────────────
export const matrimonialSubscriptionService = {
  requestPremierCallback: () => axiosPrivate.post('/member/premier-callback'),
  listPlans:          ()     => axiosPrivate.get(`${BASE}/subscription/plans`),
  getPlanFeatures:    (id)   => axiosPrivate.get(`${BASE}/subscription/plans/${id}/features`),
  getMySubscription:  ()     => axiosPrivate.get(`${BASE}/subscription/me`),
  getHistory:         ()     => axiosPrivate.get(`${BASE}/subscription/history`),
  getOverview:        ()     => axiosPrivate.get(`${BASE}/subscription/overview`),
  quotePurchase:      (data) => axiosPrivate.post(`${BASE}/subscription/purchase/quote`, data),
  initiatePurchase:   (data) => axiosPrivate.post(`${BASE}/subscription/purchase`, data),
  cancelPurchase:     (data) => axiosPrivate.post(`${BASE}/subscription/purchase/cancel`, data),
  verifyAndActivate:  (data) => axiosPrivate.post(`${BASE}/subscription/verify`, data),
  cancelSubscription: (data) => axiosPrivate.post(`${BASE}/subscription/cancel`, data),
};

// ─── Interests ────────────────────────────────────────────────────────────────
export const matrimonialInterestService = {
  sendInterest:         (data)   => axiosPrivate.post(`${BASE}/interests/send`, data),
  acceptInterest:       (id)     => axiosPrivate.post(`${BASE}/interests/accept/${id}`),
  rejectInterest:       (id)     => axiosPrivate.post(`${BASE}/interests/reject/${id}`),
  cancelInterest:       (id)     => axiosPrivate.post(`${BASE}/interests/cancel/${id}`),
  withdrawInterest:     (id)     => axiosPrivate.post(`${BASE}/interests/cancel/${id}`),
  getSentInterests:     (params) => axiosPrivate.get(`${BASE}/interests/sent`, { params }),
  getReceivedInterests: (params) => axiosPrivate.get(`${BASE}/interests/received`, { params }),
  getDeclinedInterests: ()       => axiosPrivate.get(`${BASE}/interests/declined`),
};

// ─── Chat ─────────────────────────────────────────────────────────────────────
export const matrimonialChatService = {
  getConversations:     ()              => axiosPrivate.get(`${BASE}/chat/conversations`).catch(err => {
    if (err.response?.status === 403) return { data: { data: { conversations: [] } } };
    throw err;
  }),
  openConversation:     (profileId)     => axiosPrivate.post(`${BASE}/chat/conversations`, { profileId }),
  getMessages:          (cId, params)   => axiosPrivate.get(`${BASE}/chat/conversations/${cId}/messages`, { params }),
  sendMessage:          (cId, data)     => axiosPrivate.post(`${BASE}/chat/conversations/${cId}/messages`, data),
  sendImageMessage:     (cId, formData) => axiosPrivate.post(`${BASE}/chat/conversations/${cId}/messages`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  markSeen:             (cId, messageIds = []) => axiosPrivate.post(`${BASE}/chat/conversations/${cId}/seen`, { messageIds }),
  deleteMessage:        (msgId, data)   => axiosPrivate.delete(`${BASE}/chat/messages/${msgId}`, { data }),
};

// ─── Dashboard ────────────────────────────────────────────────────────────────
export const matrimonialDashboardService = {
  // params: feed filters the server applies (maritalStatus, diet, nearby, subCommunity)
  getDashboard: (params) => axiosPrivate.get(`${BASE}/dashboard`, { params }),
};

// ─── Shortlist ────────────────────────────────────────────────────────────────
export const matrimonialShortlistService = {
  addToShortlist:     (data)      => axiosPrivate.post(`${BASE}/shortlist`, data),
  removeFromShortlist:(profileId) => axiosPrivate.delete(`${BASE}/shortlist/${profileId}`),
  getShortlist:       (params)    => axiosPrivate.get(`${BASE}/shortlist`, { params }),
  // Members who shortlisted ME ("They Shortlisted"); only a count when the plan lacks visitor history
  getShortlistedMe:   ()          => axiosPrivate.get(`${BASE}/shortlisted-me`),
  updateNotes:        (profileId, notes) => axiosPrivate.put(`${BASE}/shortlist/${profileId}`, { notes }),
};

// ─── Visitors ────────────────────────────────────────────────────────────────
export const matrimonialVisitorService = {
  getMyVisitors: (params) => axiosPrivate.get(`${BASE}/visitors`, { params }),
  getMyVisited:  (params) => axiosPrivate.get(`${BASE}/visited`, { params }),   // profiles I visited
};

// ─── Block / Report ───────────────────────────────────────────────────────────
export const matrimonialModerationService = {
  blockUser:       (data)   => axiosPrivate.post(`${BASE}/block`, data),
  unblockUser:     (userId) => axiosPrivate.delete(`${BASE}/block/${userId}`),
  getBlockedUsers: ()       => axiosPrivate.get(`${BASE}/blocked`),
  reportProfile:   (data)   => axiosPrivate.post(`${BASE}/report`, data),
  // Contact Views: tapped Call on a connected profile / my history / who viewed mine
  recordContactView:    (profileId) => axiosPrivate.post(`${BASE}/contact-views`, { profileId }),
  getContactsIViewed:   ()          => axiosPrivate.get(`${BASE}/contact-views/mine`),
  getWhoViewedMyContact: ()         => axiosPrivate.get(`${BASE}/contact-views/of-me`),
};

// ─── Notifications ────────────────────────────────────────────────────────────
export const notificationService = {
  getAll:       (params) => axiosPrivate.get(NOTIF, { params }),
  getUnread:    ()       => axiosPrivate.get(`${NOTIF}/unread`),
  markRead:     (id)     => axiosPrivate.put(`${NOTIF}/${id}/read`),
  markAllRead:  (data)   => axiosPrivate.put(`${NOTIF}/read-all`, data),
  deleteOne:    (id)     => axiosPrivate.delete(`${NOTIF}/${id}`),
  clearAll:     (data)   => axiosPrivate.delete(NOTIF, { data }),
};

// ─── Marriage Lifecycle ───────────────────────────────────────────────────────
export const matrimonialMarriageService = {
  sendRequest:    (data) => axiosPrivate.post(`${BASE}/marriage/request`, data),
  respond:        (id, data) => axiosPrivate.post(`${BASE}/marriage/respond/${id}`, data),
  getRequests:    () => axiosPrivate.get(`${BASE}/marriage/requests`),
  getStatus:      () => axiosPrivate.get(`${BASE}/marriage/status`),
  // Marriage ended → profile back in matchmaking with the new marital status
  reopenProfile:  (data) => axiosPrivate.post(`${BASE}/marriage/reopen`, data),
};

// ─── Success Stories ──────────────────────────────────────────────────────────
export const successStoryService = {
  getPublishedStories: ()     => axiosPrivate.get(`${BASE}/success-stories`),
  getStoryDetails:     (id)   => axiosPrivate.get(`${BASE}/success-stories/${id}`),
  updateConsent:       (data) => axiosPrivate.put(`${BASE}/success-stories/request`, data),
};



// ─── App membership plans (Social & more — not matrimony; open to every member) ─
export const appSubscriptionService = {
  listPlans:          ()     => axiosPrivate.get('/member/app-subscription/plans'),
  getPlanFeatures:    (id)   => axiosPrivate.get(`/member/app-subscription/plans/${id}/features`),
  getOverview:        ()     => axiosPrivate.get('/member/app-subscription/overview'),
  initiatePurchase:   (data) => axiosPrivate.post('/member/app-subscription/purchase', data),
  quotePurchase:      (data) => axiosPrivate.post('/member/app-subscription/purchase/quote', data),
  cancelPurchase:     (data) => axiosPrivate.post('/member/app-subscription/purchase/cancel', data),
  verifyAndActivate:  (data) => axiosPrivate.post('/member/app-subscription/verify', data),
  cancelSubscription: (data) => axiosPrivate.post('/member/app-subscription/cancel', data),
};
