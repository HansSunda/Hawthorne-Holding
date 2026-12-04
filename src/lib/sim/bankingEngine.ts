import type { PoolClient } from "pg";
import {
  createPrng,
  round2,
  round4,
  type SubsidiaryMdrLink,
} from "@/lib/sim/fnbEngine";

export interface BankingDaySummary {
  mdrIncome: number;
  loanInterestIncome: number;
  depositInterestExpense: number;
  loanLossProvision: number;
  netProfit: number;
  nimPct: number;
  ldrPct: number;
  nplRatioPct: number;
  feeIncomeSharePct: number;
  maxAbsDrift: number;
}

export async function simulateBankingDay(
  client: PoolClient,
  simDay: number,
  simDate: string,
  subsidiaryLinks: SubsidiaryMdrLink[]
): Promise<BankingDaySummary> {
  const rand = createPrng(20261900, simDay);

  const bankRes = await client.query<{
    id: number;
    cash_balance: string;
    staff_per_shift: number | null;
    hourly_wage: string | null;
    daily_marketing_budget: string | null;
    daily_rent_overhead: string | null;
  }>(`
    SELECT
      b.id, b.cash_balance::text,
      p.staff_per_shift, p.hourly_wage::text,
      p.daily_marketing_budget::text, p.daily_rent_overhead::text
    FROM businesses b
    LEFT JOIN business_operating_params p ON p.business_id = b.id
    WHERE b.slug = 'sterling-vale'
    LIMIT 1
  `);

  const bank = bankRes.rows[0];
  if (!bank) {
    throw new Error("sterling-vale bank record not found.");
  }

  const bankId = bank.id;
  const staffCount = bank.staff_per_shift ?? 6;
  const hourlyWage = Number(bank.hourly_wage ?? 32);
  const rentAndOverhead = round4(Number(bank.daily_rent_overhead ?? 420));
  const marketingCost = round4(Number(bank.daily_marketing_budget ?? 60));

  // 1. Load deposit accounts & loan book
  const accRes = await client.query<{
    id: string;
    account_scope: "internal_subsidiary" | "external_retail" | "external_sme";
    owner_business_id: number | null;
    balance: string;
    interest_rate_apy: string;
  }>(
    `SELECT id::text, account_scope, owner_business_id, balance::text, interest_rate_apy::text FROM bank_accounts WHERE bank_business_id = $1 AND status = 'active'`,
    [bankId]
  );

  const loanRes = await client.query<{
    id: string;
    loan_scope: "internal_credit_line" | "external_sme";
    borrower_business_id: number | null;
    risk_tier: "Prime" | "Standard" | "Subprime";
    principal: string;
    outstanding_balance: string;
    interest_rate_apy: string;
    days_past_due: number;
    status: "active" | "delinquent_30" | "npl_90" | "written_off" | "repaid";
  }>(
    `SELECT id::text, loan_scope, borrower_business_id, risk_tier, principal::text, outstanding_balance::text, interest_rate_apy::text, days_past_due, status FROM bank_loans WHERE bank_business_id = $1 AND status IN ('active', 'delinquent_30', 'npl_90')`,
    [bankId]
  );

  const endingCashByBizId = new Map<number, number>();
  for (const link of subsidiaryLinks) {
    endingCashByBizId.set(link.businessId, link.endingCash);
  }

  const updatedAccIds: number[] = [];
  const updatedAccBalances: number[] = [];
  let totalDeposits = 0;
  let depositInterestExpense = 0;

  for (const acc of accRes.rows) {
    const accId = Number(acc.id);
    let nextBal = Number(acc.balance);
    const apy = Number(acc.interest_rate_apy);

    if (acc.account_scope === "internal_subsidiary" && acc.owner_business_id) {
      const subCash = endingCashByBizId.get(acc.owner_business_id);
      if (typeof subCash === "number") {
        nextBal = round4(Math.max(0, subCash));
      }
      // Internal treasury checking accounts remain 0% APY for clean 1:1 elimination
    } else {
      const dailyNetFlow = 1 + (rand() - 0.48) * 0.008;
      nextBal = round4(Math.max(5000, nextBal * dailyNetFlow));
      const dailyInterest = round4((nextBal * apy) / 365);
      depositInterestExpense = round4(depositInterestExpense + dailyInterest);
    }

    totalDeposits = round4(totalDeposits + nextBal);
    updatedAccIds.push(accId);
    updatedAccBalances.push(nextBal);
  }

  if (updatedAccIds.length > 0) {
    await client.query(
      `
      UPDATE bank_accounts AS ba
      SET balance = v.balance
      FROM UNNEST($1::bigint[], $2::numeric[]) AS v(id, balance)
      WHERE ba.id = v.id
      `,
      [updatedAccIds, updatedAccBalances]
    );
  }

  // 2. Process loans, interest accrual, risk migration & provisions
  const txTypes: string[] = [];
  const txIntercompany: boolean[] = [];
  const txCounterparties: Array<number | null> = [];
  const txLoanIds: Array<number | null> = [];
  const txAmounts: number[] = [];
  const txMemos: string[] = [];

  let mdrIncome = 0;
  for (const link of subsidiaryLinks) {
    if (link.mdrAmount <= 0) continue;
    mdrIncome = round4(mdrIncome + link.mdrAmount);
    txTypes.push("mdr_fee_income");
    txIntercompany.push(true);
    txCounterparties.push(link.businessId);
    txLoanIds.push(null);
    txAmounts.push(link.mdrAmount);
    txMemos.push(`Daily card acquiring MDR from ${link.slug}`);
  }

  if (depositInterestExpense > 0) {
    txTypes.push("deposit_interest_expense");
    txIntercompany.push(false);
    txCounterparties.push(null);
    txLoanIds.push(null);
    txAmounts.push(depositInterestExpense);
    txMemos.push("Daily external retail & SME deposit cost of funds");
  }

  const updatedLoanIds: number[] = [];
  const updatedLoanBal: number[] = [];
  const updatedLoanDpd: number[] = [];
  const updatedLoanStatus: string[] = [];

  let loanInterestIncome = 0;
  let loanLossProvision = 0;
  let totalLoans = 0;
  let nplBalance = 0;

  for (const loan of loanRes.rows) {
    const lid = Number(loan.id);
    let bal = Number(loan.outstanding_balance);
    const apy = Number(loan.interest_rate_apy);
    let dpd = loan.days_past_due;
    let status = loan.status;

    if (status === "active") {
      const interest = round4((bal * apy) / 365);
      const repay = round4(bal * 0.0012);
      loanInterestIncome = round4(loanInterestIncome + interest);
      bal = round4(Math.max(0, bal - repay));

      txTypes.push("loan_interest_income");
      txIntercompany.push(false);
      txCounterparties.push(null);
      txLoanIds.push(lid);
      txAmounts.push(interest);
      txMemos.push(`Interest accrual ${loan.risk_tier} loan`);

      // Credit risk delinquency trigger
      const delinqProb =
        loan.risk_tier === "Subprime"
          ? 0.018
          : loan.risk_tier === "Standard"
          ? 0.006
          : 0.0015;
      if (bal > 0 && rand() < delinqProb) {
        status = "delinquent_30";
        dpd = 30;
        const prov = round4(bal * 0.05);
        loanLossProvision = round4(loanLossProvision + prov);
        txTypes.push("loan_loss_provision");
        txIntercompany.push(false);
        txCounterparties.push(null);
        txLoanIds.push(lid);
        txAmounts.push(prov);
        txMemos.push(`5% stage-2 provision on ${loan.risk_tier} delinquency`);
      }
    } else if (status === "delinquent_30") {
      dpd += 5;
      // 35% cure rate back to active, 18% migration to NPL 90
      const roll = rand();
      if (roll < 0.25) {
        status = "active";
        dpd = 0;
      } else if (dpd >= 60 || roll > 0.84) {
        status = "npl_90";
        dpd = Math.max(90, dpd);
        const prov = round4(bal * 0.25);
        loanLossProvision = round4(loanLossProvision + prov);
        txTypes.push("loan_loss_provision");
        txIntercompany.push(false);
        txCounterparties.push(null);
        txLoanIds.push(lid);
        txAmounts.push(prov);
        txMemos.push(`25% NPL-90 provision (${loan.risk_tier})`);
      }
    } else if (status === "npl_90") {
      dpd += 5;
    }

    if (bal <= 0) {
      status = "repaid";
    }

    if (status === "active" || status === "delinquent_30" || status === "npl_90") {
      totalLoans = round4(totalLoans + bal);
    }
    if (status === "npl_90") {
      nplBalance = round4(nplBalance + bal);
    }

    updatedLoanIds.push(lid);
    updatedLoanBal.push(bal);
    updatedLoanDpd.push(dpd);
    updatedLoanStatus.push(status);
  }

  if (updatedLoanIds.length > 0) {
    await client.query(
      `
      UPDATE bank_loans AS bl
      SET
        outstanding_balance = v.bal,
        days_past_due = v.dpd,
        status = v.status
      FROM UNNEST($1::bigint[], $2::numeric[], $3::int[], $4::text[]) AS v(id, bal, dpd, status)
      WHERE bl.id = v.id
      `,
      [updatedLoanIds, updatedLoanBal, updatedLoanDpd, updatedLoanStatus]
    );
  }

  if (txTypes.length > 0) {
    await client.query(
      `
      INSERT INTO bank_daily_transactions (
        bank_business_id, sim_day, tx_type, is_intercompany,
        counterparty_business_id, loan_id, amount, memo
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::int[], $3::text[], $4::boolean[],
        $5::int[], $6::bigint[], $7::numeric[], $8::text[]
      )
      `,
      [
        txTypes.map(() => bankId),
        txTypes.map(() => simDay),
        txTypes,
        txIntercompany,
        txCounterparties,
        txLoanIds,
        txAmounts,
        txMemos,
      ]
    );
  }

  // 3. Banking ratios (NIM, LDR, NPL, Fee Income Share)
  const netInterestDaily = round4(loanInterestIncome - depositInterestExpense);
  const earningAssets = Math.max(1, totalLoans);
  const nimPct = round2(((netInterestDaily * 365) / earningAssets) * 100);
  const ldrPct = round2(
    totalDeposits > 0 ? (totalLoans / totalDeposits) * 100 : 0
  );
  const nplRatioPct = round2(
    totalLoans > 0 ? (nplBalance / totalLoans) * 100 : 0
  );
  const netRevenue = round4(mdrIncome + loanInterestIncome);
  const feeIncomeSharePct = round2(
    netRevenue > 0 ? (mdrIncome / netRevenue) * 100 : 0
  );

  await client.query(
    `
    INSERT INTO bank_daily_ratios (
      bank_business_id, sim_day, total_deposits, total_loans, npl_balance,
      nim_pct, ldr_pct, npl_ratio_pct, fee_income_share_pct
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    ON CONFLICT (bank_business_id, sim_day) DO UPDATE SET
      total_deposits = EXCLUDED.total_deposits,
      total_loans = EXCLUDED.total_loans,
      npl_balance = EXCLUDED.npl_balance,
      nim_pct = EXCLUDED.nim_pct,
      ldr_pct = EXCLUDED.ldr_pct,
      npl_ratio_pct = EXCLUDED.npl_ratio_pct,
      fee_income_share_pct = EXCLUDED.fee_income_share_pct
    `,
    [
      bankId,
      simDay,
      totalDeposits,
      totalLoans,
      nplBalance,
      nimPct,
      ldrPct,
      nplRatioPct,
      feeIncomeSharePct,
    ]
  );

  // 4. Daily P&L and exact double-entry ledger
  const cogs = depositInterestExpense;
  const wasteAndProvisions = loanLossProvision;
  const laborCost = round4(staffCount * 8 * hourlyWage * 0.45);
  const netProfit = round4(
    netRevenue -
      cogs -
      wasteAndProvisions -
      laborCost -
      rentAndOverhead -
      marketingCost
  );

  const endingCash = round4(Number(bank.cash_balance) + netProfit);

  const ledgerLines: Array<{
    account_code: string;
    account_name: string;
    debit: number;
    credit: number;
    is_intercompany: boolean;
    elimination_category: string | null;
  }> = [];

  if (netProfit >= 0) {
    ledgerLines.push({
      account_code: "1000",
      account_name: "Cash",
      debit: netProfit,
      credit: 0,
      is_intercompany: false,
      elimination_category: null,
    });
  } else {
    ledgerLines.push({
      account_code: "1000",
      account_name: "Cash",
      debit: 0,
      credit: Math.abs(netProfit),
      is_intercompany: false,
      elimination_category: null,
    });
  }

  if (loanInterestIncome > 0) {
    ledgerLines.push({
      account_code: "4020",
      account_name: "External SME Loan Interest Income",
      debit: 0,
      credit: loanInterestIncome,
      is_intercompany: false,
      elimination_category: null,
    });
  }
  if (mdrIncome > 0) {
    ledgerLines.push({
      account_code: "4060",
      account_name: "Intercompany Bank MDR Income",
      debit: 0,
      credit: mdrIncome,
      is_intercompany: true,
      elimination_category: "bank_mdr",
    });
  }
  if (cogs > 0) {
    ledgerLines.push({
      account_code: "5010",
      account_name: "Deposit Interest Expense (Cost of Funds)",
      debit: cogs,
      credit: 0,
      is_intercompany: false,
      elimination_category: null,
    });
  }
  if (wasteAndProvisions > 0) {
    ledgerLines.push({
      account_code: "5060",
      account_name: "Loan Loss Provision",
      debit: wasteAndProvisions,
      credit: 0,
      is_intercompany: false,
      elimination_category: null,
    });
  }
  if (laborCost > 0) {
    ledgerLines.push({
      account_code: "6100",
      account_name: "Bank Staff Labor Expense",
      debit: laborCost,
      credit: 0,
      is_intercompany: false,
      elimination_category: null,
    });
  }
  if (rentAndOverhead > 0) {
    ledgerLines.push({
      account_code: "6200",
      account_name: "Branch & Core Banking Overhead",
      debit: rentAndOverhead,
      credit: 0,
      is_intercompany: false,
      elimination_category: null,
    });
  }
  if (marketingCost > 0) {
    ledgerLines.push({
      account_code: "6300",
      account_name: "Marketing Expense",
      debit: marketingCost,
      credit: 0,
      is_intercompany: false,
      elimination_category: null,
    });
  }

  const debitsSum = round4(ledgerLines.reduce((a, l) => a + l.debit, 0));
  const creditsSum = round4(ledgerLines.reduce((a, l) => a + l.credit, 0));
  const imbalance = round4(debitsSum - creditsSum);
  if (Math.abs(imbalance) > 0.0001) {
    throw new Error(`Sterling bank imbalance day ${simDay}: ${imbalance}`);
  }

  await client.query(
    `
    INSERT INTO daily_business_pnl (
      business_id, sim_day, sim_date, orders_count, gross_revenue, discounts,
      net_revenue, intercompany_revenue, cogs, waste_and_returns_cost,
      labor_cost, rent_and_overhead, marketing_cost, shipping_expense,
      bank_fees_and_interest, intercompany_expense, net_profit, ending_cash,
      accounting_drift
    )
    VALUES ($1, $2, $3::date, $4, $5, 0, $5, $6, $7, $8, $9, $10, $11, 0, 0, 0, $12, $13, 0)
    ON CONFLICT (business_id, sim_day) DO UPDATE SET
      orders_count = EXCLUDED.orders_count,
      gross_revenue = EXCLUDED.gross_revenue,
      net_revenue = EXCLUDED.net_revenue,
      intercompany_revenue = EXCLUDED.intercompany_revenue,
      cogs = EXCLUDED.cogs,
      waste_and_returns_cost = EXCLUDED.waste_and_returns_cost,
      labor_cost = EXCLUDED.labor_cost,
      rent_and_overhead = EXCLUDED.rent_and_overhead,
      marketing_cost = EXCLUDED.marketing_cost,
      net_profit = EXCLUDED.net_profit,
      ending_cash = EXCLUDED.ending_cash,
      accounting_drift = 0
    `,
    [
      bankId,
      simDay,
      simDate,
      txTypes.length,
      netRevenue,
      mdrIncome,
      cogs,
      wasteAndProvisions,
      laborCost,
      rentAndOverhead,
      marketingCost,
      netProfit,
      endingCash,
    ]
  );

  if (ledgerLines.length > 0) {
    await client.query(
      `
      INSERT INTO ledger_entries (
        business_id, sim_day, account_code, account_name, debit, credit,
        is_intercompany, counterparty_business_id, elimination_category, memo
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::int[], $3::text[], $4::text[], $5::numeric[], $6::numeric[],
        $7::boolean[], $8::int[], $9::text[], $10::text[]
      )
      `,
      [
        ledgerLines.map(() => bankId),
        ledgerLines.map(() => simDay),
        ledgerLines.map((l) => l.account_code),
        ledgerLines.map((l) => l.account_name),
        ledgerLines.map((l) => l.debit),
        ledgerLines.map((l) => l.credit),
        ledgerLines.map((l) => l.is_intercompany),
        ledgerLines.map(() => null),
        ledgerLines.map((l) => l.elimination_category),
        ledgerLines.map(() => `Day ${simDay} sterling-vale`),
      ]
    );
  }

  await client.query(
    `UPDATE businesses SET cash_balance = $1, current_sim_day = $2 WHERE id = $3`,
    [endingCash, simDay, bankId]
  );

  return {
    mdrIncome,
    loanInterestIncome,
    depositInterestExpense,
    loanLossProvision,
    netProfit,
    nimPct,
    ldrPct,
    nplRatioPct,
    feeIncomeSharePct,
    maxAbsDrift: Math.abs(imbalance),
  };
}
