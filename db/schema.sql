-- Base PostgreSQL Neon pour Shine Boutique. Montants en XOF.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  size text NOT NULL,
  description text NOT NULL DEFAULT '',
  brand text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '',
  price integer NOT NULL CHECK (price > 0),
  condition text NOT NULL,
  image text NOT NULL,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available','reserved','sold'))
);

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  name text NOT NULL,
  phone text NOT NULL,
  address text,
  delivery text NOT NULL CHECK (delivery IN ('pickup','delivery')),
  provider text NOT NULL CHECK (provider IN ('stripe','ligdicash')),
  total integer NOT NULL CHECK (total > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','refunded','cancelled')),
  fulfillment_status text NOT NULL DEFAULT 'unfulfilled' CHECK (fulfillment_status IN ('unfulfilled','preparing','ready_for_pickup','shipped','completed')),
  payment_token text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE TABLE IF NOT EXISTS order_items (
  order_id uuid NOT NULL REFERENCES orders(id),
  product_id text NOT NULL REFERENCES products(id),
  price integer NOT NULL CHECK (price > 0),
  PRIMARY KEY(order_id, product_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_reservation_per_product ON order_items(product_id);

CREATE TABLE IF NOT EXISTS loyalty_ledger (
  order_id uuid PRIMARY KEY REFERENCES orders(id),
  email text NOT NULL,
  points integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_users (
  user_id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_fulfillment_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id),
  actor_id text REFERENCES admin_users(user_id),
  from_status text NOT NULL,
  to_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION reserve_order(product_ids text[], customer_email text, customer_name text,
  customer_phone text, customer_address text, delivery_method text, payment_provider text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE new_id uuid; subtotal integer; product_count integer; item_data jsonb;
BEGIN
  IF cardinality(product_ids)<1 OR cardinality(product_ids)>20 OR delivery_method NOT IN ('pickup','delivery')
    OR payment_provider NOT IN ('stripe','ligdicash') THEN RAISE EXCEPTION 'Invalid order'; END IF;
  PERFORM id FROM products WHERE id=ANY(product_ids) ORDER BY id FOR UPDATE;
  SELECT count(*),sum(price),jsonb_agg(jsonb_build_object('name',name,'price',price))
    INTO product_count,subtotal,item_data FROM products WHERE id=ANY(product_ids) AND status='available';
  IF product_count<>cardinality(product_ids) THEN RAISE EXCEPTION 'Unavailable product'; END IF;
  subtotal:=subtotal+CASE WHEN delivery_method='delivery' THEN 1500 ELSE 0 END;
  INSERT INTO orders(email,name,phone,address,delivery,provider,total)
    VALUES(customer_email,customer_name,customer_phone,customer_address,delivery_method,payment_provider,subtotal) RETURNING id INTO new_id;
  INSERT INTO order_items(order_id,product_id,price) SELECT new_id,id,price FROM products WHERE id=ANY(product_ids);
  UPDATE products SET status='reserved' WHERE id=ANY(product_ids);
  RETURN jsonb_build_object('id',new_id,'total',subtotal,'items',item_data);
END; $$;

CREATE OR REPLACE FUNCTION confirm_order(order_id uuid, paid_amount integer, provider_name text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE target orders%rowtype;
BEGIN
  SELECT * INTO target FROM orders WHERE id=order_id FOR UPDATE;
  IF NOT FOUND OR target.total<>paid_amount OR target.provider<>provider_name THEN RAISE EXCEPTION 'Payment mismatch'; END IF;
  IF target.status='paid' THEN RETURN; END IF;
  IF target.status<>'pending' THEN RAISE EXCEPTION 'Unexpected status'; END IF;
  UPDATE orders SET status='paid',paid_at=now(),fulfillment_status='preparing' WHERE id=order_id;
  UPDATE products SET status='sold' WHERE id IN (SELECT product_id FROM order_items WHERE order_items.order_id=confirm_order.order_id);
  INSERT INTO order_fulfillment_events(order_id,from_status,to_status) VALUES(order_id,'unfulfilled','preparing');
  INSERT INTO loyalty_ledger(order_id,email,points)
    VALUES(order_id,target.email,floor((target.total-CASE WHEN target.delivery='delivery' THEN 1500 ELSE 0 END)/1000.0));
END; $$;

CREATE OR REPLACE FUNCTION advance_order_fulfillment(order_uuid uuid,next_status text,actor_uuid text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE target orders%rowtype;
BEGIN
  SELECT * INTO target FROM orders WHERE id=order_uuid FOR UPDATE;
  IF NOT FOUND OR target.status<>'paid' THEN RAISE EXCEPTION 'Order is not paid'; END IF;
  IF NOT EXISTS(SELECT 1 FROM admin_users WHERE user_id=actor_uuid) THEN RAISE EXCEPTION 'Admin required'; END IF;
  IF NOT ((target.fulfillment_status='preparing' AND ((target.delivery='pickup' AND next_status='ready_for_pickup') OR (target.delivery='delivery' AND next_status='shipped')))
    OR (target.fulfillment_status='ready_for_pickup' AND next_status='completed')
    OR (target.fulfillment_status='shipped' AND next_status='completed')) THEN RAISE EXCEPTION 'Invalid fulfillment transition'; END IF;
  UPDATE orders SET fulfillment_status=next_status WHERE id=order_uuid;
  INSERT INTO order_fulfillment_events(order_id,actor_id,from_status,to_status)
    VALUES(order_uuid,actor_uuid,target.fulfillment_status,next_status);
  RETURN next_status;
END; $$;

CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders(created_at DESC);
