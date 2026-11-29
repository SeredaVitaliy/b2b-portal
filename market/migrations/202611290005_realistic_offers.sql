DELETE FROM offers o
WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.offer = o.id)
  AND NOT EXISTS (SELECT 1 FROM market_offer_history mh WHERE mh.offer = o.id)
  AND NOT EXISTS (SELECT 1 FROM market_prices mp WHERE mp.offer = o.id);

WITH profile_map(category, supplier, max_rank, price_mult) AS (
  VALUES
    (1, 1, 40, 1.00), (1, 4, 35, 1.06), (1, 6, 15, 1.12),
    (2, 2, 40, 1.00), (2, 1, 20, 1.08), (2, 5, 10, 1.14),
    (3, 3, 40, 1.00), (3, 7, 20, 1.07), (3, 1, 15, 1.13),
    (4, 4, 40, 1.00), (4, 1, 30, 1.05), (4, 8, 15, 1.12),
    (5, 5, 40, 1.00), (5, 2, 25, 1.06), (5, 8, 20, 1.11),
    (6, 6, 40, 1.00), (6, 1, 25, 1.05), (6, 4, 15, 1.10),
    (7, 7, 40, 1.00), (7, 3, 20, 1.08), (7, 1, 15, 1.14),
    (8, 8, 40, 1.00), (8, 6, 25, 1.07), (8, 5, 15, 1.12)
),
ranked_products AS (
  SELECT id, category, row_number() OVER (PARTITION BY category ORDER BY id) AS rn
  FROM products
  WHERE approved
)
INSERT INTO offers (product, supplier, price, stock)
SELECT
  rp.id,
  pm.supplier,
  ROUND(((70 + (rp.id % 180)) * (1 + (rp.id - 1) / 64.0) * pm.price_mult))::integer,
  35 + ((rp.id + pm.supplier * 7) % 75)
FROM ranked_products rp
JOIN profile_map pm ON pm.category = rp.category AND rp.rn <= pm.max_rank
ON CONFLICT (product, supplier) DO NOTHING;
