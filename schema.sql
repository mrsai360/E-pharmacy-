CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents > 0),
  currency VARCHAR(10) NOT NULL DEFAULT 'usd',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TYPE campaign_status AS ENUM ('open', 'succeeded', 'failed');

CREATE TABLE campaigns (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id),
  title VARCHAR(255) NOT NULL,
  moq INTEGER NOT NULL CHECK (moq > 0),
  joined_quantity INTEGER NOT NULL DEFAULT 0,
  deadline_at TIMESTAMP NOT NULL,
  status campaign_status NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TYPE order_status AS ENUM ('authorized', 'captured', 'refunded', 'cancelled');

CREATE TABLE campaign_orders (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency VARCHAR(10) NOT NULL DEFAULT 'usd',
  stripe_payment_intent_id VARCHAR(255) NOT NULL UNIQUE,
  status order_status NOT NULL DEFAULT 'authorized',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_campaigns_deadline_status ON campaigns(deadline_at, status);
CREATE INDEX idx_orders_campaign ON campaign_orders(campaign_id);
