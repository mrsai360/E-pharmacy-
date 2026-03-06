const pool = require('../db');
const stripe = require('../stripe');

async function settleCampaign(campaignId) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const campaignResult = await client.query(
      `SELECT id, moq, joined_quantity, status, deadline_at
       FROM campaigns
       WHERE id = $1
       FOR UPDATE`,
      [campaignId]
    );

    if (!campaignResult.rowCount) {
      await client.query('ROLLBACK');
      return { handled: false, reason: 'campaign_not_found' };
    }

    const campaign = campaignResult.rows[0];

    if (campaign.status !== 'open') {
      await client.query('ROLLBACK');
      return { handled: false, reason: 'already_settled' };
    }

    const success = Number(campaign.joined_quantity) >= Number(campaign.moq);

    const ordersResult = await client.query(
      `SELECT id, stripe_payment_intent_id, status
       FROM campaign_orders
       WHERE campaign_id = $1`,
      [campaignId]
    );

    await client.query(
      `UPDATE campaigns
       SET status = $1, updated_at = NOW()
       WHERE id = $2`,
      [success ? 'succeeded' : 'failed', campaignId]
    );

    for (const order of ordersResult.rows) {
      if (order.status !== 'authorized') {
        continue;
      }

      if (success) {
        await stripe.paymentIntents.capture(order.stripe_payment_intent_id);
        await client.query(
          `UPDATE campaign_orders
           SET status = 'captured', updated_at = NOW()
           WHERE id = $1`,
          [order.id]
        );
      } else {
        await stripe.paymentIntents.cancel(order.stripe_payment_intent_id);
        await client.query(
          `UPDATE campaign_orders
           SET status = 'refunded', updated_at = NOW()
           WHERE id = $1`,
          [order.id]
        );
      }
    }

    await client.query('COMMIT');

    return { handled: true, success, ordersProcessed: ordersResult.rowCount };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function settleExpiredCampaigns() {
  const { rows } = await pool.query(
    `SELECT id
     FROM campaigns
     WHERE status = 'open' AND deadline_at <= NOW()`
  );

  const results = [];
  for (const row of rows) {
    const result = await settleCampaign(row.id);
    results.push({ campaignId: row.id, ...result });
  }

  return results;
}

module.exports = {
  settleCampaign,
  settleExpiredCampaigns,
};
