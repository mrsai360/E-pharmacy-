const cron = require('node-cron');
const { settleExpiredCampaigns } = require('../services/campaignService');

function startDeadlineCron() {
  const schedule = process.env.CRON_SCHEDULE || '*/1 * * * *';

  cron.schedule(schedule, async () => {
    try {
      const results = await settleExpiredCampaigns();
      if (results.length) {
        console.log('[deadline-cron] Settled campaigns:', results);
      }
    } catch (error) {
      console.error('[deadline-cron] Failed to settle campaigns:', error.message);
    }
  });

  console.log(`[deadline-cron] Running with schedule: ${schedule}`);
}

module.exports = { startDeadlineCron };
