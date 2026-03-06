const express = require('express');
const pool = require('../db');
const stripe = require('../stripe');
const { settleCampaign } = require('../services/campaignService');

const router = express.Router();

router.post('/users', async (req, res, next) => {
  try {
    const { email, fullName } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO users (email, full_name)
       VALUES ($1, $2)
       RETURNING *`,
      [email, fullName]
    );

    res.status(201).json(rows[0]);
  } catch (error) {
    next(error);
  }
});

router.post('/products', async (req, res, next) => {
  try {
    const { name, description, unitPriceCents, currency = 'usd' } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO products (name, description, unit_price_cents, currency)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, description, unitPriceCents, currency]
    );

    res.status(201).json(rows[0]);
  } catch (error) {
    next(error);
  }
});

router.post('/campaigns', async (req, res, next) => {
  try {
    const { productId, title, moq, deadlineAt } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO campaigns (product_id, title, moq, deadline_at)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [productId, title, moq, deadlineAt]
    );

    res.status(201).json(rows[0]);
  } catch (error) {
    next(error);
  }
});

router.post('/campaigns/:campaignId/join', async (req, res, next) => {
  const client = await pool.connect();

  try {
    const campaignId = Number(req.params.campaignId);
    const { userId, quantity = 1, paymentMethodId } = req.body;

    await client.query('BEGIN');

    const campaignResult = await client.query(
      `SELECT c.id, c.status, c.deadline_at, c.moq, c.joined_quantity,
              p.unit_price_cents, p.currency
       FROM campaigns c
       JOIN products p ON p.id = c.product_id
       WHERE c.id = $1
       FOR UPDATE`,
      [campaignId]
    );

    if (!campaignResult.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Campaign not found' });
    }

    const campaign = campaignResult.rows[0];

    if (campaign.status !== 'open') {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Campaign is not open' });
    }

    if (new Date(campaign.deadline_at) <= new Date()) {
      await client.query('ROLLBACK');
      await settleCampaign(campaignId);
      return res.status(400).json({ message: 'Campaign deadline passed' });
    }

    const amountCents = Number(campaign.unit_price_cents) * Number(quantity);

    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountCents,
      currency: campaign.currency,
      payment_method: paymentMethodId,
      confirm: true,
      capture_method: 'manual',
      automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
      metadata: {
        campaignId: String(campaignId),
        userId: String(userId),
      },
    });

    const orderResult = await client.query(
      `INSERT INTO campaign_orders
         (campaign_id, user_id, quantity, amount_cents, currency, stripe_payment_intent_id)
       VALUES
         ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        campaignId,
        userId,
        quantity,
        amountCents,
        campaign.currency,
        paymentIntent.id,
      ]
    );

    const updatedCampaign = await client.query(
      `UPDATE campaigns
       SET joined_quantity = joined_quantity + $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [quantity, campaignId]
    );

    await client.query('COMMIT');

    const shouldSettleNow =
      Number(updatedCampaign.rows[0].joined_quantity) >=
      Number(updatedCampaign.rows[0].moq);

    if (shouldSettleNow) {
      await settleCampaign(campaignId);
    }

    res.status(201).json({
      order: orderResult.rows[0],
      campaign: updatedCampaign.rows[0],
      paymentIntentStatus: paymentIntent.status,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
});

router.get('/campaigns/:campaignId', async (req, res, next) => {
  try {
    const campaignId = Number(req.params.campaignId);
    const { rows } = await pool.query(
      `SELECT c.*, p.name AS product_name, p.unit_price_cents, p.currency
       FROM campaigns c
       JOIN products p ON p.id = c.product_id
       WHERE c.id = $1`,
      [campaignId]
    );

    if (!rows.length) {
      return res.status(404).json({ message: 'Campaign not found' });
    }

    return res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
