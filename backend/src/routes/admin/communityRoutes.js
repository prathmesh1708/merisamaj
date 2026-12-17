const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../../middleware/authMiddleware');
const upload = require('../../middleware/uploadMiddleware');
const {
  getCommunities,
  getCommunityById,
  createCommunity,
  updateCommunity,
  assignHead,
  removeHead,
  deleteCommunity,
  toggleCommunityStatus,
  getSubCommunityStats,
  addSubCommunity,
  renameSubCommunity,
  toggleSubCommunityStatus,
  updateSubCommunityModules,
  deleteSubCommunity,
  getSubCommunityLocationBreakdown,
  assignLocalHeadToLocationGroup,
  updateGroupMeta,
  searchMantriMandalCandidates,
  addMantriMandalMember,
  removeMantriMandalMember,
  getAvailableLocationCities,
  addLocation,
  toggleLocation,
  removeLocation,
} = require('../../controllers/admin/communityController');

// Secure admin endpoints, allowing 'admin' and 'head' roles where appropriate
router.use(protect);

// GET  /api/v1/admin/communities
router.get('/', authorize('admin', 'head'), getCommunities);

// POST /api/v1/admin/communities
router.post('/', authorize('admin'), createCommunity);

// Communities members asked for under "Other" (must come before '/:id')
// GET /api/v1/admin/communities/requests?status=pending
// PUT /api/v1/admin/communities/requests/:requestId  { action: create | merge | dismiss }
router.get('/requests/count', authorize('admin'), require('../../controllers/admin/communityController').countCommunityRequests);
router.get('/requests', authorize('admin'), require('../../controllers/admin/communityController').listCommunityRequests);
router.put('/requests/:requestId', authorize('admin'), require('../../controllers/admin/communityController').resolveCommunityRequest);

// GET  /api/v1/admin/communities/:id
router.get('/:id', authorize('admin', 'head'), getCommunityById);

// PUT  /api/v1/admin/communities/:id
router.put('/:id', authorize('admin'), updateCommunity);

// PATCH /api/v1/admin/communities/:id/toggle-status
router.patch('/:id/toggle-status', authorize('admin'), toggleCommunityStatus);

// GET    /api/v1/admin/communities/:id/deletion-impact?subCommunity= → counts for the delete confirmation
router.get('/:id/deletion-impact', authorize('admin'), require('../../controllers/admin/communityController').getDeletionImpact);

// GET    /api/v1/admin/communities/:id/people?type=community_heads|local_heads|sub_heads|users&q=
//        → who is behind each stat card on the community page
router.get('/:id/people', authorize('admin'), require('../../controllers/admin/communityController').getCommunityPeople);

// DELETE /api/v1/admin/communities/:id
router.delete('/:id', authorize('admin'), deleteCommunity);

// PUT    /api/v1/admin/communities/:id/assign-head  → Assign head (atomic)
router.put('/:id/assign-head', authorize('admin'), assignHead);

// DELETE /api/v1/admin/communities/:id/assign-head  → Remove head (atomic)
router.delete('/:id/assign-head', authorize('admin'), removeHead);

// ── Sub-Communities (drill-down under a Community) ──────────────────────────
// GET    /api/v1/admin/communities/:id/sub-communities            → list with real member/location stats
router.get('/:id/sub-communities', authorize('admin', 'head'), getSubCommunityStats);
// POST   /api/v1/admin/communities/:id/sub-communities            → add one
router.post('/:id/sub-communities', authorize('admin', 'head'), addSubCommunity);
// PATCH  /api/v1/admin/communities/:id/sub-communities/:subId     → rename one
router.patch('/:id/sub-communities/:subId', authorize('admin', 'head'), renameSubCommunity);
// PATCH  /api/v1/admin/communities/:id/sub-communities/:subId/toggle → activate/deactivate one
router.patch('/:id/sub-communities/:subId/toggle', authorize('admin', 'head'), toggleSubCommunityStatus);
router.patch('/:id/sub-communities/:subId/modules', authorize('admin'), updateSubCommunityModules);
// DELETE /api/v1/admin/communities/:id/sub-communities/:subId     → delete one
router.delete('/:id/sub-communities/:subId', authorize('admin'), deleteSubCommunity);

// GET    /api/v1/admin/communities/:id/sub-communities/:subName/locations → detailed location breakdown with real Local Heads
router.get('/:id/sub-communities/:subName/locations', authorize('admin', 'head'), getSubCommunityLocationBreakdown);
// POST   /api/v1/admin/communities/:id/sub-communities/:subName/assign-head → assign/create local head or sub-head
router.post('/:id/sub-communities/:subName/assign-head', authorize('admin', 'head'), upload.uploadProfileMedia, assignLocalHeadToLocationGroup);

// PATCH  /api/v1/admin/communities/:id/groups/:groupName → rename a Group and/or toggle its Home-page visibility
router.patch('/:id/groups/:groupName', authorize('admin', 'head'), updateGroupMeta);

// ── Locations (cities assigned to this community) ──
// GET    /api/v1/admin/communities/:id/locations/available → active cities not yet added
router.get('/:id/locations/available', authorize('admin'), getAvailableLocationCities);
// POST   /api/v1/admin/communities/:id/locations            → add a city as a location
router.post('/:id/locations', authorize('admin'), addLocation);
// PATCH  /api/v1/admin/communities/:id/locations/:cityId/toggle → activate/deactivate for this community
router.patch('/:id/locations/:cityId/toggle', authorize('admin'), toggleLocation);
// DELETE /api/v1/admin/communities/:id/locations/:cityId   → remove (blocked while heads are assigned)
router.delete('/:id/locations/:cityId', authorize('admin'), removeLocation);

// ── A member's address: which location they are counted in ──
const memberLocation = require('../../controllers/admin/memberLocationController');
// GET    /api/v1/admin/communities/:id/sub-communities/:subName/members[?city=Indore] → people of one location; without city: people outside every location
router.get('/:id/sub-communities/:subName/members', authorize('admin'), memberLocation.listMembers);
// PATCH  /api/v1/admin/communities/:id/members/:userId/location → change the address / assign to a location
router.patch('/:id/members/:userId/location', authorize('admin'), memberLocation.setMemberLocation);

// ── Mantri Mandal (display-only committee a Head curates from existing members) ──
// GET    /api/v1/admin/communities/:id/mantri-mandal/search?q=... → search existing members to add
router.get('/:id/mantri-mandal/search', authorize('admin', 'head'), searchMantriMandalCandidates);
// POST   /api/v1/admin/communities/heads/:headId/mantri-mandal    → add a member
router.post('/heads/:headId/mantri-mandal', authorize('admin', 'head'), addMantriMandalMember);
// DELETE /api/v1/admin/communities/heads/:headId/mantri-mandal/:userId → remove a member
router.delete('/heads/:headId/mantri-mandal/:userId', authorize('admin', 'head'), removeMantriMandalMember);

module.exports = router;

