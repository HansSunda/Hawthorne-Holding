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
  icLoanInterestIncome: number;
  originationFeeIncome: number;
  recoveryIncome: number;
  netRevenue: number;
  depositInterestExpense: number;
  loanLossProvision: number;
  netProfit: number;
  nimPct: number;
  ldrPct: number;
  nplRatioPct: number;
  feeIncomeSharePct: number;
  maxAbsDrift: number;
}

const UNDERWRITING_PROSPECTS: Array<{
  name: string;
  industry: string;
}> = [
  { name: "Olympic Timber Craft LLC", industry: "Woodworking" },
  { name: "Silverton Fresh Produce", industry: "Agri-Food" },
  { name: "Willamette Cold Logistics", industry: "Logistics" },
  { name: "Multnomah Precision Tools", industry: "Manufacturing" },
  { name: "St. Johns Specialty Bakehouse", industry: "Foodservice" },
  { name: "Hawthorne Apparel Dyeing Co.", industry: "Apparel" },
  { name: "Deschutes Grain Roasters", industry: "Beverage" },
  { name: "Tacoma Port Packaging", industry: "Packaging" },
  { name: "Spokane Medical Supply", industry: "Healthcare" },
  { name: "Eugene Solar Installers", industry: "CleanTech" },
  { name: "Hood River Cidery", industry: "Beverage" },
  { name: "Yakima Valley Hops Exchange", industry: "Agri-Food" },
  { name: "Olympia Sound Studios", industry: "Media" },
  { name: "Chehalis Freight Brokerage", industry: "Logistics" },
];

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
    price_multiplier: string | null;
    promo_discount_pct: string | null;
    staff_per_shift: number | null;
    hourly_wage: string | null;
    daily_marketing_budget: string | null;
    daily_rent_overhead: string | null;
    min_credit_score: number | null;
    origination_fee_rate: string | null;
    deposit_apy_spread: string | null;
  }>(`
    SELECT
      b.id, b.cash_balance::text,
      p.price_multiplier::text,
      p.promo_discount_pct::text,
      p.staff_per_shift, p.hourly_wage::text,
      p.daily_marketing_budget::text, p.daily_rent_overhead::text,
      p.min_credit_score, p.origination_fee_rate::text,
      p.deposit_apy_spread::text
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
  const spreadMult = Number(bank.price_multiplier ?? 1.0);
  const promoPct = Number(bank.promo_discount_pct ?? 0);
  const staffCount = bank.staff_per_shift ?? 6;
  const hourlyWage = Number(bank.hourly_wage ?? 32);
  const rentAndOverhead = round4(Number(bank.daily_rent_overhead ?? 320));
  const marketingCost = round4(Number(bank.daily_marketing_budget ?? 60));
  const minCreditScore = Math.max(500, Math.min(760, bank.min_credit_score ?? 585));
  const origFeeRate = Math.max(0.002, Math.min(0.05, Number(bank.origination_fee_rate ?? 0.015)));
  const depositApySpread = Math.max(-0.02, Math.min(0.03, Number(bank.deposit_apy_spread ?? 0)));

  // 1. Deposits (internal subsidiary 0% treasury + external retail/SME deposits)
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

  const branchRes = await client.query<{ id: number }>(
    `SELECT id FROM bank_branches WHERE bank_business_id = $1 AND is_active = true ORDER BY id`,
    [bankId]
  );
  const branchIds = branchRes.rows.map((r) => r.id);

  const loanRes = await client.query<{
    id: string;
    loan_code: string;
    loan_scope: "internal_credit_line" | "external_sme";
    borrower_business_id: number | null;
    risk_tier: "Prime" | "Standard" | "Subprime";
    principal: string;
    outstanding_balance: string;
    interest_rate_apy: string;
    originated_day: number;
    days_past_due: number;
    status: "active" | "delinquent_30" | "npl_90" | "written_off" | "repaid";
    allowance_balance: string;
    cumulative_interest_paid: string;
    cumulative_principal_repaid: string;
    defaulted_day: number | null;
    charged_off_principal: string;
    recovered_amount: string;
    collateral_ltv_pct: string;
  }>(
    `
    SELECT
      id::text, loan_code, loan_scope, borrower_business_id, risk_tier,
      principal::text, outstanding_balance::text, interest_rate_apy::text,
      originated_day, days_past_due, status,
      allowance_balance::text, cumulative_interest_paid::text,
      cumulative_principal_repaid::text, defaulted_day,
      charged_off_principal::text, recovered_amount::text,
      collateral_ltv_pct::text
    FROM bank_loans
    WHERE bank_business_id = $1
      AND status IN ('active', 'delinquent_30', 'npl_90', 'written_off')
    ORDER BY id ASC
    `,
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
    } else {
      const effectiveApy = Math.max(0.001, apy + depositApySpread);
      const depositGrowthBias = 0.475 - Math.min(0.05, Math.max(-0.04, depositApySpread * 1.4));
      const dailyNetFlow = 1 + (rand() - depositGrowthBias) * 0.004;
      nextBal = round4(Math.max(5000, nextBal * dailyNetFlow));
      const dailyInterest = round4((nextBal * effectiveApy) / 365);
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

  // 2. Credit Lifecycle Servicing: repayment -> delinquency -> default -> recovery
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

  // Representative retail & SME branch deposit/withdrawal & treasury sweep events
  const cashFlowIsInflow = rand() >= 0.44;
  txTypes.push(cashFlowIsInflow ? "deposit_inflow" : "withdrawal_outflow");
  txIntercompany.push(false);
  txCounterparties.push(null);
  txLoanIds.push(null);
  txAmounts.push(round2(2400 + rand() * 4800));
  txMemos.push(
    cashFlowIsInflow
      ? "Retail & SME net customer branch deposit inflow"
      : "Commercial client working capital withdrawal"
  );

  if (simDay % 5 === 0) {
    txTypes.push("treasury_transfer");
    txIntercompany.push(true);
    txCounterparties.push(null);
    txLoanIds.push(null);
    txAmounts.push(round2(4500 + rand() * 3200));
    txMemos.push("Holding cash-pool intercompany liquidity sweep");
  }

  const updatedLoanIds: number[] = [];
  const updatedLoanBal: number[] = [];
  const updatedLoanDpd: number[] = [];
  const updatedLoanStatus: string[] = [];
  const updatedLoanAllow: number[] = [];
  const updatedLoanCumInt: number[] = [];
  const updatedLoanCumPrin: number[] = [];
  const updatedLoanDefDay: Array<number | null> = [];
  const updatedLoanChargedOff: number[] = [];
  const updatedLoanRecovered: number[] = [];

  let loanInterestIncome = 0;
  let icLoanInterestIncome = 0;
  let originationFeeIncome = 0;
  let recoveryIncome = 0;
  let loanLossProvision = 0;
  let totalLoans = 0;
  let nplBalance = 0;

  for (const loan of loanRes.rows) {
    const lid = Number(loan.id);
    let bal = Number(loan.outstanding_balance);
    const apy = Number(loan.interest_rate_apy);
    let dpd = loan.days_past_due;
    let status = loan.status;
    let allowance = Number(loan.allowance_balance);
    let cumInt = Number(loan.cumulative_interest_paid);
    let cumPrin = Number(loan.cumulative_principal_repaid);
    let defaultedDay = loan.defaulted_day;
    let chargedOff = Number(loan.charged_off_principal);
    let recovered = Number(loan.recovered_amount);
    const collatLtv = Number(loan.collateral_ltv_pct ?? 70);

    if (status === "active") {
      const isIcLoan =
        loan.loan_scope === "internal_credit_line" && loan.borrower_business_id !== null;
      const interest = round4((bal * apy) / 365);
      const repay = round4(Math.min(bal, bal * 0.00085));
      loanInterestIncome = round4(loanInterestIncome + interest);
      if (isIcLoan) {
        icLoanInterestIncome = round4(icLoanInterestIncome + interest);
      }
      cumInt = round4(cumInt + interest);
      bal = round4(Math.max(0, bal - repay));
      cumPrin = round4(cumPrin + repay);

      txTypes.push("loan_interest_income");
      txIntercompany.push(isIcLoan);
      txCounterparties.push(isIcLoan ? loan.borrower_business_id : null);
      txLoanIds.push(lid);
      txAmounts.push(interest);
      txMemos.push(`Interest accrual ${loan.loan_code} (${loan.risk_tier})`);

      if (repay > 0) {
        txTypes.push("principal_repayment");
        txIntercompany.push(isIcLoan);
        txCounterparties.push(isIcLoan ? loan.borrower_business_id : null);
        txLoanIds.push(lid);
        txAmounts.push(repay);
        txMemos.push(`Scheduled principal amortization ${loan.loan_code}`);
      }

      if (!isIcLoan && simDay - loan.originated_day >= 30) {
        const delinqProb =
          loan.risk_tier === "Subprime"
            ? 0.0032
            : loan.risk_tier === "Standard"
            ? 0.0009
            : 0.00025;
        if (bal > 0 && rand() < delinqProb) {
          status = "delinquent_30";
          dpd = 30;
          const targetReserve = round4(bal * 0.05);
          const prov = Math.max(0, round4(targetReserve - allowance));
          allowance = round4(allowance + prov);
          if (prov > 0) {
            loanLossProvision = round4(loanLossProvision + prov);
            txTypes.push("loan_loss_provision");
            txIntercompany.push(false);
            txCounterparties.push(null);
            txLoanIds.push(lid);
            txAmounts.push(prov);
            txMemos.push(`Stage-2 5% delinquency reserve on ${loan.loan_code}`);
          }
        }
      }
    } else if (status === "delinquent_30") {
      const interest = round4((bal * apy) / 365);
      loanInterestIncome = round4(loanInterestIncome + interest);
      cumInt = round4(cumInt + interest);
      txTypes.push("loan_interest_income");
      txIntercompany.push(false);
      txCounterparties.push(null);
      txLoanIds.push(lid);
      txAmounts.push(interest);
      txMemos.push(`Delinquent contractual interest ${loan.loan_code}`);

      dpd += 1;
      const cureProb = dpd <= 45 ? 0.025 : 0.004;
      if (rand() < cureProb) {
        status = "active";
        dpd = 0;
      } else if (dpd >= 90) {
        status = "npl_90";
        const targetReserve = round4(bal * 0.25);
        const prov = Math.max(0, round4(targetReserve - allowance));
        allowance = round4(allowance + prov);
        if (prov > 0) {
          loanLossProvision = round4(loanLossProvision + prov);
          txTypes.push("loan_loss_provision");
          txIntercompany.push(false);
          txCounterparties.push(null);
          txLoanIds.push(lid);
          txAmounts.push(prov);
          txMemos.push(`Stage-3 25% NPL-90 reserve on ${loan.loan_code}`);
        }
      }
    } else if (status === "npl_90") {
      // Non-accrual: 0 interest booked
      dpd += 1;
      if (dpd >= 120) {
        status = "written_off";
        defaultedDay = simDay;
        chargedOff = bal;
        const expectedLoss = round4(chargedOff * 0.35);
        const prov = Math.max(0, round4(expectedLoss - allowance));
        if (prov > 0) {
          loanLossProvision = round4(loanLossProvision + prov);
          txTypes.push("loan_loss_provision");
          txIntercompany.push(false);
          txCounterparties.push(null);
          txLoanIds.push(lid);
          txAmounts.push(prov);
          txMemos.push(`Default charge-off provision ${loan.loan_code} (${dpd} DPD)`);
        }
        bal = 0;
        allowance = 0;
      }
    } else if (status === "written_off") {
      if (
        recovered === 0 &&
        defaultedDay !== null &&
        simDay - defaultedDay >= 12
      ) {
        const recovRate = Math.min(
          0.62,
          Math.max(0.4, (100 - collatLtv + 32) / 100)
        );
        const recov = round4(chargedOff * recovRate);
        if (recov > 0) {
          recovered = recov;
          recoveryIncome = round4(recoveryIncome + recov);
          txTypes.push("loan_recovery");
          txIntercompany.push(false);
          txCounterparties.push(null);
          txLoanIds.push(lid);
          txAmounts.push(recov);
          txMemos.push(`Collateral liquidation & workout recovery on ${loan.loan_code}`);
        }
      }
    }

    if (bal <= 0 && status === "active") {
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
    updatedLoanAllow.push(allowance);
    updatedLoanCumInt.push(cumInt);
    updatedLoanCumPrin.push(cumPrin);
    updatedLoanDefDay.push(defaultedDay);
    updatedLoanChargedOff.push(chargedOff);
    updatedLoanRecovered.push(recovered);
  }

  if (updatedLoanIds.length > 0) {
    await client.query(
      `
      UPDATE bank_loans AS bl
      SET
        outstanding_balance = v.bal,
        days_past_due = v.dpd,
        status = v.status,
        allowance_balance = v.allowance,
        cumulative_interest_paid = v.cum_int,
        cumulative_principal_repaid = v.cum_prin,
        defaulted_day = v.def_day,
        charged_off_principal = v.charged_off,
        recovered_amount = v.recovered
      FROM UNNEST(
        $1::bigint[], $2::numeric[], $3::int[], $4::text[], $5::numeric[],
        $6::numeric[], $7::numeric[], $8::int[], $9::numeric[], $10::numeric[]
      ) AS v(id, bal, dpd, status, allowance, cum_int, cum_prin, def_day, charged_off, recovered)
      WHERE bl.id = v.id
      `,
      [
        updatedLoanIds,
        updatedLoanBal,
        updatedLoanDpd,
        updatedLoanStatus,
        updatedLoanAllow,
        updatedLoanCumInt,
        updatedLoanCumPrin,
        updatedLoanDefDay,
        updatedLoanChargedOff,
        updatedLoanRecovered,
      ]
    );
  }

  // 3. New Credit Underwriting & Loan Disbursement Funnel
  const baseApps = simDay % 2 === 1 ? (simDay % 6 === 1 ? 2 : 1) : 0;
  const extraAppFromMkt = marketingCost >= 120 && simDay % 2 === 0 && rand() < 0.45 ? 1 : 0;
  const appSeqCount = baseApps + extraAppFromMkt;
  for (let idx = 0; idx < appSeqCount; idx++) {
    const prospect =
      UNDERWRITING_PROSPECTS[(simDay * 3 + idx * 5) % UNDERWRITING_PROSPECTS.length];
    const tierRoll = rand();
    const riskTier: "Prime" | "Standard" | "Subprime" =
      tierRoll < 0.45 ? "Prime" : tierRoll < 0.8 ? "Standard" : "Subprime";

    const creditScore =
      riskTier === "Prime"
        ? Math.round(705 + rand() * 75)
        : riskTier === "Standard"
        ? Math.round(635 + rand() * 65)
        : Math.round(545 + rand() * 85);

    const requestedAmount = round4(
      riskTier === "Prime"
        ? Math.round((85 + rand() * 55) * 1000)
        : riskTier === "Standard"
        ? Math.round((65 + rand() * 45) * 1000)
        : Math.round((45 + rand() * 35) * 1000)
    );

    const dscr = round2(
      riskTier === "Prime"
        ? 1.45 + rand() * 0.75
        : riskTier === "Standard"
        ? 1.1 + rand() * 0.5
        : 0.92 + rand() * 0.42
    );

    const collateralLtv = round2(
      riskTier === "Prime"
        ? 52 + rand() * 18
        : riskTier === "Standard"
        ? 62 + rand() * 20
        : 72 + rand() * 22
    );

    const annualEbitda = round4(requestedAmount * (0.28 + dscr * 0.14));
    const baseApy =
      riskTier === "Prime" ? 0.075 : riskTier === "Standard" ? 0.109 : 0.162;
    const proposedApy = round4(baseApy * spreadMult);

    const currentLdr = totalDeposits > 0 ? totalLoans / totalDeposits : 0;
    const minDscr = spreadMult > 1.03 ? 1.25 : 1.15;

    let decision: "approved" | "rejected" = "approved";
    let rejectionReason: string | null = null;
    if (creditScore < minCreditScore) {
      decision = "rejected";
      rejectionReason = "credit_score_cutoff";
    } else if (dscr < minDscr) {
      decision = "rejected";
      rejectionReason = "low_dscr";
    } else if (collateralLtv > 85) {
      decision = "rejected";
      rejectionReason = "high_ltv";
    } else if (currentLdr > 0.795) {
      decision = "rejected";
      rejectionReason = "liquidity_ldr_cap";
    }

    const appCode = `SV-APP-D${String(simDay).padStart(3, "0")}-${idx + 1}`;
    let disbursedLoanId: number | null = null;
    let origFee = 0;

    if (decision === "approved") {
      const effectiveOrigRate = round4(origFeeRate * (1 - promoPct / 200));
      origFee = round4(requestedAmount * Math.max(0.001, effectiveOrigRate));
      const initAllowance = round4(requestedAmount * 0.005);
      const loanCode = `SV-LN-D${String(simDay).padStart(3, "0")}-${idx + 1}`;
      const assignedBranchId =
        branchIds.length > 0 ? branchIds[(simDay + idx) % branchIds.length] : null;

      const loanIns = await client.query<{ id: string }>(
        `
        INSERT INTO bank_loans (
          bank_business_id, loan_code, loan_scope, borrower_business_id,
          borrower_name, risk_tier, principal, outstanding_balance,
          interest_rate_apy, originated_day, days_past_due, status,
          allowance_balance, collateral_ltv_pct, branch_id
        )
        VALUES ($1, $2, 'external_sme', NULL, $3, $4, $5, $5, $6, $7, 0, 'active', $8, $9, $10)
        ON CONFLICT (loan_code) DO UPDATE SET
          outstanding_balance = EXCLUDED.outstanding_balance
        RETURNING id::text
        `,
        [
          bankId,
          loanCode,
          `${prospect.name} D${simDay}`,
          riskTier,
          requestedAmount,
          proposedApy,
          simDay,
          initAllowance,
          collateralLtv,
          assignedBranchId,
        ]
      );

      disbursedLoanId = Number(loanIns.rows[0].id);

      const mPrin = round4(requestedAmount / 12);
      const mInt = round4((requestedAmount * proposedApy) / 12);
      const sLoanIds: number[] = [];
      const sInst: number[] = [];
      const sDue: number[] = [];
      const sPrinArr: number[] = [];
      const sIntArr: number[] = [];
      for (let inst = 1; inst <= 12; inst++) {
        sLoanIds.push(disbursedLoanId);
        sInst.push(inst);
        sDue.push(simDay + inst * 30);
        sPrinArr.push(mPrin);
        sIntArr.push(mInt);
      }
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
        [
          sLoanIds,
          sInst,
          sDue,
          sPrinArr,
          sIntArr,
          sInst.map(() => 0),
          sInst.map(() => "due"),
        ]
      );
      totalLoans = round4(totalLoans + requestedAmount);
      originationFeeIncome = round4(originationFeeIncome + origFee);
      loanLossProvision = round4(loanLossProvision + initAllowance);

      txTypes.push("loan_disbursement");
      txIntercompany.push(false);
      txCounterparties.push(null);
      txLoanIds.push(disbursedLoanId);
      txAmounts.push(requestedAmount);
      txMemos.push(`Disbursed ${loanCode} (${riskTier}, DSCR ${dscr}x)`);

      txTypes.push("origination_fee_income");
      txIntercompany.push(false);
      txCounterparties.push(null);
      txLoanIds.push(disbursedLoanId);
      txAmounts.push(origFee);
      txMemos.push(`1.5% underwriting origination fee ${loanCode}`);

      txTypes.push("loan_loss_provision");
      txIntercompany.push(false);
      txCounterparties.push(null);
      txLoanIds.push(disbursedLoanId);
      txAmounts.push(initAllowance);
      txMemos.push(`Stage-1 0.5% initial CECL reserve on ${loanCode}`);
    }

    await client.query(
      `
      INSERT INTO bank_loan_applications (
        bank_business_id, application_code, sim_day, applicant_scope,
        borrower_business_id, applicant_name, sector_industry, risk_tier,
        credit_score, requested_amount, annual_ebitda, dscr,
        collateral_ltv_pct, proposed_apy, decision, rejection_reason,
        disbursed_loan_id, origination_fee
      )
      VALUES (
        $1, $2, $3, 'external_sme', NULL, $4, $5, $6,
        $7, $8, $9, $10, $11, $12, $13, $14, $15, $16
      )
      ON CONFLICT (application_code) DO NOTHING
      `,
      [
        bankId,
        appCode,
        simDay,
        `${prospect.name} D${simDay}`,
        prospect.industry,
        riskTier,
        creditScore,
        requestedAmount,
        annualEbitda,
        dscr,
        collateralLtv,
        proposedApy,
        decision,
        rejectionReason,
        disbursedLoanId,
        origFee,
      ]
    );
  }

  // Update maturing loan repayment schedule installments through simDay
  await client.query(
    `
    UPDATE bank_loan_schedules AS s
    SET
      status = CASE
        WHEN l.status IN ('active', 'repaid') THEN 'paid'
        WHEN l.status = 'written_off' THEN 'defaulted'
        ELSE 'overdue'
      END,
      paid_amount = CASE
        WHEN l.status IN ('active', 'repaid') THEN ROUND((s.scheduled_principal + s.scheduled_interest)::numeric, 4)
        ELSE s.paid_amount
      END
    FROM bank_loans l
    WHERE l.id = s.loan_id
      AND l.bank_business_id = $1
      AND s.due_day <= $2
      AND s.status = 'due'
    `,
    [bankId, simDay]
  );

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

  // 4. Banking ratios (NIM, LDR, NPL, Fee Income Share)
  const netInterestDaily = round4(loanInterestIncome - depositInterestExpense);
  const earningAssets = Math.max(1, totalLoans);
  const nimPct = round2(((netInterestDaily * 365) / earningAssets) * 100);
  const ldrPct = round2(
    totalDeposits > 0 ? (totalLoans / totalDeposits) * 100 : 0
  );
  const nplRatioPct = round2(
    totalLoans > 0 ? (nplBalance / totalLoans) * 100 : 0
  );
  const netRevenue = round4(
    loanInterestIncome + originationFeeIncome + mdrIncome + recoveryIncome
  );
  const totalFeeIncome = round4(mdrIncome + originationFeeIncome);
  const feeIncomeSharePct = round2(
    netRevenue > 0 ? (totalFeeIncome / netRevenue) * 100 : 0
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

  // 5. Daily P&L and exact double-entry ledger
  const cogs = depositInterestExpense;
  const wasteAndProvisions = loanLossProvision;
  const laborCost = round4(staffCount * 8 * hourlyWage * 0.34);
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

  const externalLoanInterest = round4(loanInterestIncome - icLoanInterestIncome);
  if (externalLoanInterest > 0) {
    ledgerLines.push({
      account_code: "4020",
      account_name: "External SME Loan Interest Income",
      debit: 0,
      credit: externalLoanInterest,
      is_intercompany: false,
      elimination_category: null,
    });
  }
  if (icLoanInterestIncome > 0) {
    ledgerLines.push({
      account_code: "4065",
      account_name: "Intercompany CRE Loan Interest Income",
      debit: 0,
      credit: icLoanInterestIncome,
      is_intercompany: true,
      elimination_category: "intercompany_loan_interest",
    });
  }
  if (originationFeeIncome > 0) {
    ledgerLines.push({
      account_code: "4030",
      account_name: "Loan Origination Fee Income",
      debit: 0,
      credit: originationFeeIncome,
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
  if (recoveryIncome > 0) {
    ledgerLines.push({
      account_code: "4080",
      account_name: "Loan Collateral & Workout Recovery",
      debit: 0,
      credit: recoveryIncome,
      is_intercompany: false,
      elimination_category: null,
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
      round4(mdrIncome + icLoanInterestIncome),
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
    icLoanInterestIncome,
    originationFeeIncome,
    recoveryIncome,
    netRevenue,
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
