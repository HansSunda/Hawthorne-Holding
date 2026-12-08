import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

function hashNum(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL_UNPOOLED / DATABASE_URL");
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query("BEGIN");

    const clockRes = await client.query<{ current_sim_day: number }>(
      "SELECT current_sim_day FROM sim_global_clock WHERE id = 1"
    );
    const currentSimDay = clockRes.rows[0]?.current_sim_day ?? 366;

    const bizRes = await client.query<{
      id: number;
      slug: string;
      brand_name: string;
      sector: string;
    }>("SELECT id, slug, brand_name, sector FROM businesses ORDER BY id");
    const bizBySlug = new Map(bizRes.rows.map((b) => [b.slug, b]));

    // 1. Seed Suppliers for Coffee (3), Restaurant (2), Clothing (2)
    const supplierCatalog: Array<{
      slug: string;
      code: string;
      name: string;
      category: string;
      leadTime: number;
      reliability: number;
      priceIdx: number;
    }> = [
      { slug: "alder-roast", code: "SUP-AR-01", name: "Highland Origin Roasters", category: "Specialty Coffee Beans", leadTime: 2, reliability: 96.5, priceIdx: 1.02 },
      { slug: "alder-roast", code: "SUP-AR-02", name: "Valley Meadow Creamery", category: "Dairy & Oat Milk", leadTime: 1, reliability: 94.0, priceIdx: 0.99 },
      { slug: "alder-roast", code: "SUP-AR-03", name: "Hearthstone Artisanal Bakery", category: "Morning Pastries", leadTime: 1, reliability: 92.5, priceIdx: 1.01 },

      { slug: "birch-steam", code: "SUP-BS-01", name: "Pacific Matcha & Botanicals", category: "Tea & Matcha", leadTime: 3, reliability: 95.0, priceIdx: 1.03 },
      { slug: "birch-steam", code: "SUP-BS-02", name: "Cloverbrook Organic Dairy", category: "Dairy & Alt-Milk", leadTime: 1, reliability: 93.5, priceIdx: 1.0 },
      { slug: "birch-steam", code: "SUP-BS-03", name: "Nordic Micro-Lot Roastery", category: "Light Roast Coffee", leadTime: 2, reliability: 91.8, priceIdx: 1.04 },

      { slug: "rowan-house", code: "SUP-RE-01", name: "Torino Espresso Imports", category: "Espresso Blends", leadTime: 2, reliability: 95.8, priceIdx: 0.98 },
      { slug: "rowan-house", code: "SUP-RE-02", name: "Metro Cold-Chain Dairy", category: "Dairy & Syrups", leadTime: 1, reliability: 92.0, priceIdx: 0.97 },

      { slug: "hearth-sage", code: "SUP-HS-01", name: "Greenfield Heritage Farms", category: "Seasonal Produce & Herbs", leadTime: 1, reliability: 94.2, priceIdx: 1.01 },
      { slug: "hearth-sage", code: "SUP-HS-02", name: "Briarwood Pastures Meats", category: "Prime Proteins & Cuts", leadTime: 2, reliability: 96.0, priceIdx: 1.05 },
      { slug: "hearth-sage", code: "SUP-HS-03", name: "Cellar & Pantry Provisions", category: "Dry Pantry & Oils", leadTime: 3, reliability: 97.5, priceIdx: 0.99 },

      { slug: "bramble-bowl", code: "SUP-BB-01", name: "Sunbelt Grain & Bowl Co.", category: "Grains & Legumes", leadTime: 2, reliability: 96.8, priceIdx: 0.96 },
      { slug: "bramble-bowl", code: "SUP-BB-02", name: "Cascade Fresh Hydroponics", category: "Greens & Produce", leadTime: 1, reliability: 93.0, priceIdx: 1.0 },

      { slug: "linen-loom", code: "SUP-LL-01", name: "Loomcraft Linen Mills", category: "Woven Textiles", leadTime: 5, reliability: 95.2, priceIdx: 1.0 },
      { slug: "linen-loom", code: "SUP-LL-02", name: "Mercer Knitwear Studio", category: "Organic Cotton Apparel", leadTime: 4, reliability: 93.8, priceIdx: 1.02 },

      { slug: "wren-stitch", code: "SUP-WS-01", name: "Atelier Indigo Denim Mill", category: "Selvedge & Heavyweight", leadTime: 6, reliability: 91.5, priceIdx: 1.06 },
      { slug: "wren-stitch", code: "SUP-WS-02", name: "Harbor Trim & Tailoring", category: "Outerwear & Capsule", leadTime: 5, reliability: 93.2, priceIdx: 1.03 },
    ];

    for (const s of supplierCatalog) {
      const biz = bizBySlug.get(s.slug);
      if (!biz) continue;
      await client.query(
        `
        INSERT INTO suppliers (
          business_id, supplier_code, name, category, lead_time_days, reliability_pct, unit_price_index, is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, true)
        ON CONFLICT (supplier_code) DO NOTHING
        `,
        [biz.id, s.code, s.name, s.category, s.leadTime, s.reliability, s.priceIdx]
      );
    }

    const supRes = await client.query<{
      id: number;
      business_id: number;
      supplier_code: string;
      lead_time_days: number;
      reliability_pct: string;
    }>(
      "SELECT id, business_id, supplier_code, lead_time_days, reliability_pct::text FROM suppliers ORDER BY business_id, id"
    );
    const supsByBiz = new Map<number, typeof supRes.rows>();
    for (const s of supRes.rows) {
      const list = supsByBiz.get(s.business_id) ?? [];
      list.push(s);
      supsByBiz.set(s.business_id, list);
    }

    // 2A. Backfill F&B Purchase Orders directly from historical inventory_lots receipts
    const lotAggRes = await client.query<{
      business_id: number;
      received_day: number;
      items_count: number;
      total_cost: string;
    }>(
      `
      SELECT
        business_id,
        received_day,
        COUNT(*)::INT AS items_count,
        ROUND(SUM(qty_received * unit_cost), 4)::text AS total_cost
      FROM inventory_lots
      GROUP BY business_id, received_day
      ORDER BY business_id, received_day
      `
    );

    const poCodes: string[] = [];
    const poBizIds: number[] = [];
    const poSupIds: number[] = [];
    const poSimDays: number[] = [];
    const poExpDays: number[] = [];
    const poRecDays: number[] = [];
    const poItems: number[] = [];
    const poCosts: number[] = [];
    const poOnTime: boolean[] = [];
    const poFillRates: number[] = [];

    for (const row of lotAggRes.rows) {
      const sups = supsByBiz.get(row.business_id);
      if (!sups || sups.length === 0) continue;
      const sup = sups[(row.received_day + row.business_id) % sups.length];
      const h = hashNum(row.business_id * 1009 + row.received_day * 37);
      const rel = Number(sup.reliability_pct) / 100;
      const onTime = h < rel;
      const delay = onTime ? 0 : h < rel + 0.04 ? 1 : 2;
      const simDay = Math.max(0, row.received_day - sup.lead_time_days);
      const expectedDay = simDay + sup.lead_time_days;
      const receivedDay = expectedDay + delay;
      const fillRate = round2(onTime ? 97 + hashNum(row.received_day * 13) * 3 : 89 + hashNum(row.received_day * 17) * 8);

      poCodes.push(`PO-${sup.supplier_code}-D${String(row.received_day).padStart(3, "0")}`);
      poBizIds.push(row.business_id);
      poSupIds.push(sup.id);
      poSimDays.push(simDay);
      poExpDays.push(expectedDay);
      poRecDays.push(receivedDay);
      poItems.push(row.items_count);
      poCosts.push(round4(Number(row.total_cost)));
      poOnTime.push(onTime);
      poFillRates.push(fillRate);
    }

    // 2B. Backfill Clothing Purchase Orders from weekly sales cycles (Days 1..currentSimDay)
    const clothOrderAgg = await client.query<{
      business_id: number;
      week_idx: number;
      order_count: number;
      cogs_sum: string;
    }>(
      `
      SELECT
        o.business_id,
        ((o.sim_day - 1) / 7)::INT AS week_idx,
        COUNT(*)::INT AS order_count,
        ROUND(SUM(o.cogs_total), 4)::text AS cogs_sum
      FROM orders o
      JOIN businesses b ON b.id = o.business_id
      WHERE b.sector = 'clothing'
      GROUP BY o.business_id, ((o.sim_day - 1) / 7)
      ORDER BY o.business_id, week_idx
      `
    );

    for (const row of clothOrderAgg.rows) {
      const sups = supsByBiz.get(row.business_id);
      if (!sups || sups.length === 0) continue;
      const sup = sups[row.week_idx % sups.length];
      const recDay = Math.min(currentSimDay, Math.max(1, row.week_idx * 7 + 3));
      const h = hashNum(row.business_id * 2003 + row.week_idx * 53);
      const onTime = h < Number(sup.reliability_pct) / 100;
      const delay = onTime ? 0 : 1 + (row.week_idx % 2);
      const simDay = Math.max(1, recDay - sup.lead_time_days);
      const expectedDay = simDay + sup.lead_time_days;
      const receivedDay = expectedDay + delay;
      const fillRate = round2(onTime ? 96 + hashNum(row.week_idx * 19) * 4 : 88 + hashNum(row.week_idx * 23) * 8);

      poCodes.push(`PO-${sup.supplier_code}-W${String(row.week_idx).padStart(3, "0")}`);
      poBizIds.push(row.business_id);
      poSupIds.push(sup.id);
      poSimDays.push(simDay);
      poExpDays.push(expectedDay);
      poRecDays.push(receivedDay);
      poItems.push(Math.max(1, Math.round(row.order_count * 0.6)));
      poCosts.push(round4(Math.max(120, Number(row.cogs_sum) * 0.98)));
      poOnTime.push(onTime);
      poFillRates.push(fillRate);
    }

    if (poCodes.length > 0) {
      await client.query(
        `
        INSERT INTO purchase_orders (
          business_id, supplier_id, po_code, sim_day, expected_day, received_day,
          items_count, total_cost, on_time, fill_rate_pct, status
        )
        SELECT * FROM UNNEST(
          $1::int[], $2::int[], $3::text[], $4::int[], $5::int[], $6::int[],
          $7::int[], $8::numeric[], $9::boolean[], $10::numeric[], $11::text[]
        )
        ON CONFLICT (po_code) DO NOTHING
        `,
        [
          poBizIds,
          poSupIds,
          poCodes,
          poSimDays,
          poExpDays,
          poRecDays,
          poItems,
          poCosts,
          poOnTime,
          poFillRates,
          poCodes.map(() => "received"),
        ]
      );
    }

    // 3. Backfill Clothing variant_stock_movements (aggregated bi-weekly sales + returns + restocks to keep Neon compact)
    const vsmCountRes = await client.query<{ c: string }>(
      "SELECT COUNT(*)::text AS c FROM variant_stock_movements"
    );
    if (Number(vsmCountRes.rows[0]?.c ?? 0) === 0) {
      await client.query(`
        INSERT INTO variant_stock_movements (business_id, variant_id, sim_day, movement_type, qty_delta, unit_cost, note)
        SELECT
          o.business_id,
          oi.variant_id,
          LEAST($1::int, (FLOOR((o.sim_day - 1) / 14)::int + 1) * 14) AS sim_day,
          'sale' AS movement_type,
          -SUM(oi.quantity)::int AS qty_delta,
          ROUND(AVG(oi.unit_cost)::numeric, 4) AS unit_cost,
          'Bi-weekly variant POS/online sales ledger' AS note
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN product_variants pv ON pv.id = oi.variant_id
        GROUP BY o.business_id, oi.variant_id, FLOOR((o.sim_day - 1) / 14)
      `, [currentSimDay]);

      await client.query(`
        INSERT INTO variant_stock_movements (business_id, variant_id, sim_day, movement_type, qty_delta, unit_cost, note)
        SELECT
          o.business_id,
          oi.variant_id,
          GREATEST(1, FLOOR((o.sim_day - 1) / 14)::int * 14 + 1) AS sim_day,
          'restock' AS movement_type,
          SUM(oi.quantity)::int AS qty_delta,
          ROUND(AVG(oi.unit_cost)::numeric, 4) AS unit_cost,
          'Supplier bi-weekly variant replenishment' AS note
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN product_variants pv ON pv.id = oi.variant_id
        GROUP BY o.business_id, oi.variant_id, FLOOR((o.sim_day - 1) / 14)
      `);

      await client.query(`
        INSERT INTO variant_stock_movements (business_id, variant_id, sim_day, movement_type, qty_delta, unit_cost, note)
        SELECT
          r.business_id,
          r.variant_id,
          r.sim_day,
          CASE WHEN r.restockable THEN 'return_restock' ELSE 'write_off' END AS movement_type,
          CASE WHEN r.restockable THEN 1 ELSE -1 END AS qty_delta,
          COALESCE(NULLIF(r.write_off_cost, 0), ROUND((r.refund_amount * 0.42)::numeric, 4)) AS unit_cost,
          CONCAT('Return ', r.reason) AS note
        FROM order_returns r
        WHERE r.variant_id IS NOT NULL
      `);
    }

    // 4. Logistics Routes, External 3PL Contracts & Fleet Maintenance Events
    const cairn = bizBySlug.get("cairn-courier");
    if (cairn) {
      const routes = [
        { code: "RT-CORE", zone: "Downtown Financial & Retail Core", dist: 3.4, cong: 1.24, sla: 40 },
        { code: "RT-NORTH", zone: "Northside Roastery & University Belt", dist: 5.8, cong: 1.05, sla: 50 },
        { code: "RT-HARBOR", zone: "Harbor Industrial & Fulfillment Corridor", dist: 8.6, cong: 0.94, sla: 65 },
        { code: "RT-WEST", zone: "Westgate Residential Precinct", dist: 6.2, cong: 1.08, sla: 55 },
        { code: "RT-EAST", zone: "Eastside Commercial Park", dist: 7.1, cong: 1.12, sla: 60 },
      ];
      for (const rt of routes) {
        await client.query(
          `
          INSERT INTO delivery_routes (
            business_id, route_code, zone_name, avg_distance_km, congestion_factor, base_sla_min, is_active
          )
          VALUES ($1, $2, $3, $4, $5, $6, true)
          ON CONFLICT (route_code) DO NOTHING
          `,
          [cairn.id, rt.code, rt.zone, rt.dist, rt.cong, rt.sla]
        );
      }

      const contracts = [
        { code: "3PL-HAW-01", client: "Hawthorne E-Commerce Partners", ind: "Direct-to-Consumer Apparel", minShip: 450, rate: 7.45, sla: 94.0 },
        { code: "3PL-MER-02", client: "Meridian Medical Cold-Chain", ind: "Healthcare Diagnostics", minShip: 320, rate: 11.80, sla: 97.5 },
        { code: "3PL-OAK-03", client: "Oakridge Home & Living", ind: "Specialty Home Goods", minShip: 520, rate: 8.20, sla: 92.5 },
        { code: "3PL-CRS-04", client: "Crestline Audio & Tech", ind: "Consumer Electronics", minShip: 380, rate: 9.50, sla: 95.0 },
        { code: "3PL-NRP-05", client: "Northport Artisanal Grocers", ind: "Perishable Food & Beverage", minShip: 600, rate: 6.90, sla: 93.5 },
      ];
      for (const ct of contracts) {
        await client.query(
          `
          INSERT INTO logistics_contracts (
            business_id, contract_code, client_name, industry, monthly_min_shipments, rate_per_parcel, sla_target_pct, start_day, status
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, 1, 'active')
          ON CONFLICT (contract_code) DO NOTHING
          `,
          [cairn.id, ct.code, ct.client, ct.ind, ct.minShip, ct.rate, ct.sla]
        );
      }

      const fmeCount = await client.query<{ c: string }>(
        "SELECT COUNT(*)::text AS c FROM fleet_maintenance_events"
      );
      if (Number(fmeCount.rows[0]?.c ?? 0) === 0) {
        const fleetDays = await client.query<{
          sim_day: number;
          active_drivers: number;
          total_dispatched: number;
          max_deliveries_per_day: number;
        }>(
          `
          SELECT sim_day, active_drivers, total_dispatched, max_deliveries_per_day
          FROM fleet_daily_capacity
          WHERE business_id = $1
          ORDER BY sim_day
          `,
          [cairn.id]
        );
        const maintTypes = [
          { type: "Preventive Oil & Filter Service", hrs: 3.0, cost: 165.0 },
          { type: "Brake Pad & Rotor Inspection", hrs: 4.5, cost: 340.0 },
          { type: "EV Battery & Thermal Check", hrs: 2.5, cost: 190.0 },
          { type: "Tire Rotation & Alignment", hrs: 2.0, cost: 135.0 },
          { type: "Transmission & Suspension Tune", hrs: 6.0, cost: 480.0 },
        ];
        const mDays: number[] = [];
        const mVeh: string[] = [];
        const mType: string[] = [];
        const mHrs: number[] = [];
        const mCost: number[] = [];

        for (const fd of fleetDays.rows) {
          const util = fd.max_deliveries_per_day > 0 ? fd.total_dispatched / fd.max_deliveries_per_day : 0;
          if (fd.sim_day % 6 === 0 || util > 0.92) {
            const mt = maintTypes[(fd.sim_day + fd.total_dispatched) % maintTypes.length];
            const vanNo = ((fd.sim_day * 3 + fd.total_dispatched) % Math.max(8, fd.active_drivers)) + 1;
            mDays.push(fd.sim_day);
            mVeh.push(`VAN-${String(vanNo).padStart(2, "0")}`);
            mType.push(mt.type);
            mHrs.push(mt.hrs);
            mCost.push(round2(mt.cost * (0.9 + hashNum(fd.sim_day) * 0.2)));
          }
        }
        if (mDays.length > 0) {
          await client.query(
            `
            INSERT INTO fleet_maintenance_events (
              business_id, sim_day, vehicle_code, maintenance_type, downtime_hours, cost, status
            )
            SELECT * FROM UNNEST(
              $1::int[], $2::int[], $3::text[], $4::text[], $5::numeric[], $6::numeric[], $7::text[]
            )
            `,
            [
              mDays.map(() => cairn.id),
              mDays,
              mVeh,
              mType,
              mHrs,
              mCost,
              mDays.map(() => "completed"),
            ]
          );
        }
      }
    }

    // 5. Banking Branches, Loan Repayment Schedules & Representative Cashflow Transactions
    const bank = bizBySlug.get("sterling-vale");
    if (bank) {
      const branches = [
        { code: "BR-MAIN", name: "Financial District HQ Branch", district: "Financial Core", mgr: "Eleanor Vance", openDep: 420000 },
        { code: "BR-NORTH", name: "Midtown Commercial Hub", district: "Midtown North", mgr: "Marcus Thorne", openDep: 265000 },
        { code: "BR-HARBOR", name: "Harbor SME Banking Center", district: "Harbor Industrial", mgr: "Priya Nair", openDep: 195000 },
      ];
      for (const br of branches) {
        await client.query(
          `
          INSERT INTO bank_branches (
            bank_business_id, branch_code, branch_name, district, manager_name, opening_deposits, is_active
          )
          VALUES ($1, $2, $3, $4, $5, $6, true)
          ON CONFLICT (branch_code) DO NOTHING
          `,
          [bank.id, br.code, br.name, br.district, br.mgr, br.openDep]
        );
      }

      const branchRes = await client.query<{ id: number }>(
        "SELECT id FROM bank_branches WHERE bank_business_id = $1 ORDER BY id",
        [bank.id]
      );
      const branchIds = branchRes.rows.map((r) => r.id);

      if (branchIds.length > 0) {
        await client.query(
          `
          UPDATE bank_accounts
          SET branch_id = ($1::int[])[1 + MOD(id::int, $2::int)]
          WHERE bank_business_id = $3 AND branch_id IS NULL
          `,
          [branchIds, branchIds.length, bank.id]
        );

        await client.query(
          `
          UPDATE bank_loans
          SET branch_id = ($1::int[])[1 + MOD(id::int, $2::int)]
          WHERE bank_business_id = $3 AND branch_id IS NULL
          `,
          [branchIds, branchIds.length, bank.id]
        );
      }

      // Generate 12-month repayment schedules for every existing loan deterministically
      const existingLoans = await client.query<{
        id: string;
        principal: string;
        outstanding_balance: string;
        interest_rate_apy: string;
        originated_day: number;
        days_past_due: number;
        status: string;
        defaulted_day: number | null;
      }>(
        `
        SELECT
          id::text, principal::text, outstanding_balance::text, interest_rate_apy::text,
          originated_day, days_past_due, status, defaulted_day
        FROM bank_loans
        WHERE bank_business_id = $1
        ORDER BY id
        `,
        [bank.id]
      );

      const sLoanIds: number[] = [];
      const sInstNo: number[] = [];
      const sDueDay: number[] = [];
      const sPrin: number[] = [];
      const sInt: number[] = [];
      const sPaid: number[] = [];
      const sStatus: string[] = [];

      for (const l of existingLoans.rows) {
        const lid = Number(l.id);
        const principal = Number(l.principal);
        const apy = Number(l.interest_rate_apy);
        const monthlyPrin = round4(principal / 12);
        const monthlyInt = round4((principal * apy) / 12);
        const monthlyTotal = round4(monthlyPrin + monthlyInt);

        for (let inst = 1; inst <= 12; inst++) {
          const dueDay = l.originated_day + inst * 30;
          let st: "paid" | "due" | "overdue" | "defaulted" = "due";
          let paid = 0;

          if (l.status === "written_off" || l.status === "npl_90") {
            const defDay = l.defaulted_day ?? currentSimDay - l.days_past_due;
            if (dueDay < defDay) {
              st = "paid";
              paid = monthlyTotal;
            } else if (dueDay <= currentSimDay) {
              st = l.status === "written_off" ? "defaulted" : "overdue";
              paid = 0;
            } else {
              st = "due";
              paid = 0;
            }
          } else if (l.status === "delinquent_30") {
            if (dueDay <= currentSimDay - 30) {
              st = "paid";
              paid = monthlyTotal;
            } else if (dueDay <= currentSimDay) {
              st = "overdue";
              paid = 0;
            } else {
              st = "due";
              paid = 0;
            }
          } else if (l.status === "repaid") {
            st = "paid";
            paid = monthlyTotal;
          } else {
            if (dueDay <= currentSimDay) {
              st = "paid";
              paid = monthlyTotal;
            } else {
              st = "due";
              paid = 0;
            }
          }

          sLoanIds.push(lid);
          sInstNo.push(inst);
          sDueDay.push(dueDay);
          sPrin.push(monthlyPrin);
          sInt.push(monthlyInt);
          sPaid.push(paid);
          sStatus.push(st);
        }
      }

      if (sLoanIds.length > 0) {
        await client.query(
          `
          INSERT INTO bank_loan_schedules (
            loan_id, installment_no, due_day, scheduled_principal, scheduled_interest, paid_amount, status
          )
          SELECT * FROM UNNEST(
            $1::bigint[], $2::int[], $3::int[], $4::numeric[], $5::numeric[], $6::numeric[], $7::text[]
          )
          ON CONFLICT (loan_id, installment_no) DO NOTHING
          `,
          [sLoanIds, sInstNo, sDueDay, sPrin, sInt, sPaid, sStatus]
        );
      }

      // Representative deposit_inflow / withdrawal_outflow / treasury_transfer sub-ledger entries (preserving P&L)
      const cashTxRes = await client.query<{ c: string }>(
        `
        SELECT COUNT(*)::text AS c
        FROM bank_daily_transactions
        WHERE tx_type IN ('deposit_inflow', 'withdrawal_outflow', 'treasury_transfer')
        `
      );
      if (Number(cashTxRes.rows[0]?.c ?? 0) === 0) {
        const bDays: number[] = [];
        const bTypes: string[] = [];
        const bInter: boolean[] = [];
        const bAmt: number[] = [];
        const bMemo: string[] = [];

        for (let d = 1; d <= currentSimDay; d++) {
          const h = hashNum(d * 197 + 11);
          const isInflow = h >= 0.44;
          bDays.push(d);
          bTypes.push(isInflow ? "deposit_inflow" : "withdrawal_outflow");
          bInter.push(false);
          bAmt.push(round2(2400 + h * 4800));
          bMemo.push(
            isInflow
              ? "Retail & SME net customer branch deposit inflow"
              : "Commercial client working capital withdrawal"
          );

          if (d % 5 === 0) {
            bDays.push(d);
            bTypes.push("treasury_transfer");
            bInter.push(true);
            bAmt.push(round2(4500 + hashNum(d * 83) * 3200));
            bMemo.push("Holding cash-pool intercompany liquidity sweep");
          }
        }

        if (bDays.length > 0) {
          await client.query(
            `
            INSERT INTO bank_daily_transactions (
              bank_business_id, sim_day, tx_type, is_intercompany, counterparty_business_id, loan_id, amount, memo
            )
            SELECT * FROM UNNEST(
              $1::int[], $2::int[], $3::text[], $4::boolean[], $5::int[], $6::bigint[], $7::numeric[], $8::text[]
            )
            `,
            [
              bDays.map(() => bank.id),
              bDays,
              bTypes,
              bInter,
              bDays.map(() => null),
              bDays.map(() => null),
              bAmt,
              bMemo,
            ]
          );
        }
      }
    }

    await client.query("COMMIT");

    // Report summary counts & DB health
    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM suppliers)::int AS suppliers,
        (SELECT COUNT(*) FROM purchase_orders)::int AS purchase_orders,
        (SELECT COUNT(*) FROM variant_stock_movements)::int AS variant_stock_movements,
        (SELECT COUNT(*) FROM delivery_routes)::int AS delivery_routes,
        (SELECT COUNT(*) FROM logistics_contracts)::int AS logistics_contracts,
        (SELECT COUNT(*) FROM fleet_maintenance_events)::int AS fleet_maintenance_events,
        (SELECT COUNT(*) FROM bank_branches)::int AS bank_branches,
        (SELECT COUNT(*) FROM bank_loan_schedules)::int AS bank_loan_schedules,
        (SELECT COUNT(*) FROM bank_daily_transactions WHERE tx_type IN ('deposit_inflow','withdrawal_outflow','treasury_transfer'))::int AS bank_cashflow_tx,
        ROUND((pg_database_size(current_database())::numeric / 1048576.0), 2)::text AS db_size_mb,
        COALESCE(MAX(ABS(accounting_drift)), 0)::text AS max_drift
      FROM daily_business_pnl
    `);
    console.log("PHASE 3 BACKFILL COMPLETE:", counts.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
