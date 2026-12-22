export const MONTHS = `
WITH sales AS (
  SELECT substr(o.ordered_on, 1, 7) AS month, COUNT(DISTINCT o.order_id) AS orders, SUM(i.quantity * i.unit_price) AS revenue
  FROM orders o JOIN order_items i USING (order_id) GROUP BY 1
), visits AS (
  SELECT substr(day, 1, 7) AS month, SUM(sessions) AS visits FROM traffic_daily GROUP BY 1
)
SELECT month, revenue, orders, revenue / orders AS average_order, visits, 100.0 * orders / visits AS visitors_who_bought
FROM sales JOIN visits USING (month) ORDER BY month`;

/** Revenue of every category, channel and product in every month. */
export const BREAKDOWN = (dimension: "p.category" | "o.channel" | "p.name") => `
SELECT substr(o.ordered_on, 1, 7) AS month, ${dimension} AS item, SUM(i.quantity * i.unit_price) AS revenue
FROM orders o JOIN order_items i USING (order_id) JOIN products p USING (product_id)
GROUP BY 1, 2`;
