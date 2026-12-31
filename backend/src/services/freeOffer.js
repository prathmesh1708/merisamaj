const DAY = 86400000;

// A member can only use the offer once both the profile and plan exist.
function freeOfferFor(plan, profileCreatedAt, now) {
  if (!plan || !profileCreatedAt || !plan.createdAt || !(plan.durationInDays > 0)) return null;
  const startDate = new Date(Math.max(new Date(profileCreatedAt), new Date(plan.createdAt)));
  const totalDays = Number(plan.durationInDays);
  const endDate = new Date(startDate.getTime() + totalDays * DAY);
  if (!Number.isFinite(endDate.getTime()) || startDate > now) return null;
  const daysLeft = Math.max(0, Math.ceil((endDate - now) / DAY));
  return {
    _id: plan._id, planName: plan.name, startDate, endDate, totalDays,
    daysLeft, daysUsed: totalDays - daysLeft,
    state: daysLeft ? 'active' : 'expired'
  };
}

module.exports = { freeOfferFor };
