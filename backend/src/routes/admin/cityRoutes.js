const express = require('express');
const { protect, authorize } = require('../../middleware/authMiddleware');
const {
  getCities,
  createCity,
  updateCity,
  toggleCityStatus,
  getCityStatistics,
  getCityDetails,
  importCities,
  getPlaces
} = require('../../controllers/admin/cityController');

const router = express.Router();

// Apply auth middleware to all routes
router.use(protect);
router.use(authorize('admin')); // Only Admin can manage cities

router.route('/')
  .get(getCities)
  .post(createCity);

// Bulk import from the admin's CSV (before '/:id' so "import" isn't read as an id)
router.post('/import', importCities);

// Cities / villages of a district for the City / Village picker (before '/:id' too)
router.get('/places', getPlaces);

router.route('/:id')
  .put(updateCity);

router.route('/:id/status')
  .patch(toggleCityStatus);

router.route('/:id/details')
  .get(getCityDetails);

router.route('/:id/statistics')
  .get(getCityStatistics);

module.exports = router;
