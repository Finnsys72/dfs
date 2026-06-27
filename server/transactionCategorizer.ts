/**
 * Transaction categorizer — maps Finnsys gettxns `txnnature` strings to
 * cash-flow categories used to compute Net Investment.
 *
 * Categories:
 *  - INVEST       cash going IN to mutual fund (Purchase, SIP, Switch In, NFO, Additional)
 *  - REDEEM       cash coming OUT of mutual fund (Redemption, SWP, Switch Out, Withdrawal)
 *  - DIV_REINVEST dividend reinvested (no cash flow, but adds to invested amount per Finnsys formula)
 *  - DIV_PAYOUT   dividend paid out as cash (subtracts from invested amount)
 *  - NEUTRAL      no impact on Net Investment (Bonus units, DMAT transfers, Lein, Remat, etc.)
 *
 * Net Investment formula (matches old svc=portfolio):
 *   netInvestment = totalInvest + totalDivr - totalRed - totalDivp
 *
 * Reversals: when isReversal=true, the amount is treated as a negative entry
 * in the same bucket (e.g., a PURCHASE reversal subtracts from totalInvest).
 */

export type TxnCategory = "INVEST" | "REDEEM" | "DIV_REINVEST" | "DIV_PAYOUT" | "NEUTRAL" | "UNKNOWN";

export interface TxnCategoryResult {
  category: TxnCategory;
  isReversal: boolean;
}

/**
 * Categorize a transaction by its Finnsys `txnnature` (and optionally `txntype`).
 * Uses substring matching to handle Finnsys variations (PURCHASE / SIP / SWITCH IN / etc.).
 * Returns NEUTRAL for unknown types so they don't corrupt totals.
 */
export function categorizeTxn(txnnature: string | undefined | null, txntype?: string | null): TxnCategoryResult {
  const nature = (txnnature || "").toUpperCase().trim();
  const type = (txntype || "").toUpperCase().trim();

  if (!nature && !type) return { category: "NEUTRAL", isReversal: false };

  const isReversal =
    nature.includes("REVERSAL") ||
    nature.includes("REJECT") ||
    nature.endsWith(" REJ") ||
    type.includes("REVERSAL") ||
    type.includes("REJECT");

  // Dividend payout (cash to investor)
  if (
    nature.includes("DIV PAYOUT") ||
    nature.includes("DIVIDEND PAYOUT") ||
    nature === "DIV" ||
    type.includes("DIVIDEND PAYOUT") ||
    nature.includes("INTEREST PAID") ||
    nature.includes("DTPOUT") ||
    nature.includes("DIV SWEEP OUT") ||
    nature.includes("DIVIDEND SWEEP OUT")
  ) {
    return { category: "DIV_PAYOUT", isReversal };
  }

  // Dividend reinvestment (units added, no cash, but counts toward invested per Finnsys)
  if (
    nature.includes("DIV_REINVEST") ||
    nature.includes("DIV REINVEST") ||
    nature.includes("DIVIDEND REINVEST") ||
    nature.includes("REINVESTED DIVIDEND") ||
    nature.includes("REINVESTED REDEMPTION") ||
    nature.includes("REINVESTMENT") ||
    nature.includes("DTPIN") ||
    nature.includes("DIV SWEEP IN") ||
    nature.includes("DIVIDEND SWEEP IN") ||
    type.includes("DIVIDEND REINVEST") ||
    type.includes("IDCW REINVEST")
  ) {
    return { category: "DIV_REINVEST", isReversal };
  }

  // Cash inflow to fund
  if (
    nature.includes("PURCHASE") ||
    nature.includes("SIP") ||
    nature.includes("SYSTEMATIC INVESTMENT") ||
    nature.includes("SWITCH IN") ||
    nature.includes("SWITCHIN") ||
    nature.includes("SHIFT IN") ||
    nature.includes("STP IN") ||
    nature.includes("STPI") ||
    nature.includes("ADDITIONAL") ||
    nature === "NFO" ||
    nature.includes("NEW FUND") ||
    nature.includes("CONSOLIDATION IN") ||
    nature.includes("TRANSFER IN") ||
    nature.includes("GIFT IN") ||
    nature.includes("TRANSMISSION IN") ||
    nature.includes("REFUND")
  ) {
    return { category: "INVEST", isReversal };
  }

  // Cash outflow from fund (NOTE: DMAT/Demat transfers handled below as NEUTRAL)
  if (
    nature.includes("REDEMPTION") ||
    nature.includes("REDEEM") ||
    nature.includes("SWP") ||
    nature.includes("SYSTEMATIC WITHDRAWAL") ||
    nature.includes("WITHDRAWAL") ||
    nature.includes("SWITCH OUT") ||
    nature.includes("SWITCHOUT") ||
    nature.includes("SHIFT OUT") ||
    nature.includes("STP OUT") ||
    nature.includes("STPO") ||
    nature.includes("CONSOLIDATION OUT") ||
    nature.includes("TRANSFER OUT") ||
    nature.includes("GIFT OUT") ||
    nature.includes("TRANSMISSION OUT") ||
    nature.includes("SELL")
  ) {
    return { category: "REDEEM", isReversal };
  }

  // Explicit NEUTRAL (no cash impact): Bonus (units only), Demat transfers,
  // Lein, Rematerialisation, Unpledging, Merger/Segregation corporate actions
  if (
    nature.includes("BONUS") ||
    nature.includes("DMAT IN") ||
    nature.includes("DMAT OUT") ||
    nature.includes("DEMAT") ||
    nature.includes("LEIN") ||
    nature.includes("REMATERIAL") ||
    nature.includes("UNPLEDG") ||
    nature.includes("PLEDGE") ||
    nature.includes("MERGER") ||
    nature.includes("SEGREGATION") ||
    nature.includes("STRIP")
  ) {
    return { category: "NEUTRAL", isReversal };
  }

  // Unknown: return UNKNOWN sentinel so caller can track misses (not silently NEUTRAL)
  return { category: "UNKNOWN" as TxnCategory, isReversal };
}

/**
 * Sum transactions into category buckets and compute Net Investment.
 * Reversals are subtracted from their bucket (treated as negative entries).
 */
export interface PortfolioTotals {
  totalInvest: number;
  totalRed: number;
  totalDivr: number;
  totalDivp: number;
  netInvestment: number;
  txnCount: number;
  unknownNatureCount: number;
  unknownNatureSamples: string[];
}

export function computePortfolioTotals(transactions: any[]): PortfolioTotals {
  const parseNum = (val: any): number => {
    if (typeof val === "number") return val;
    if (typeof val === "string") return parseFloat(val.replace(/,/g, "")) || 0;
    return 0;
  };

  let totalInvest = 0;
  let totalRed = 0;
  let totalDivr = 0;
  let totalDivp = 0;
  let unknownNatureCount = 0;
  const unknownNatureSet = new Set<string>();

  for (const t of transactions) {
    const amount = parseNum(t.amount);
    if (amount === 0) continue;

    const { category, isReversal } = categorizeTxn(t.txnnature, t.txntype);
    // Finnsys encodes reversals TWO ways:
    //   1. As a negative amount on the same txnnature (most common — found 143 PURCHASE
    //      and 128 REDEMPTION with negative amounts in Sajal's 4,523 txns).
    //   2. As a separate row whose txnnature contains "REVERSAL" / "REJECT".
    // For (1) we just trust the sign. For (2) we force a negative magnitude.
    const signed = isReversal ? -Math.abs(amount) : amount;

    switch (category) {
      case "INVEST":
        totalInvest += signed;
        break;
      case "REDEEM":
        totalRed += signed;
        break;
      case "DIV_REINVEST":
        totalDivr += signed;
        break;
      case "DIV_PAYOUT":
        totalDivp += signed;
        break;
      case "NEUTRAL":
        // Skip — bonus units, demat transfers, lein, remat have no cash impact
        break;
      case "UNKNOWN":
      default:
        unknownNatureCount++;
        if (t.txnnature && unknownNatureSet.size < 10) unknownNatureSet.add(String(t.txnnature));
    }
  }

  const netInvestment = totalInvest + totalDivr - totalRed - totalDivp;

  return {
    totalInvest,
    totalRed,
    totalDivr,
    totalDivp,
    netInvestment,
    txnCount: transactions.length,
    unknownNatureCount,
    unknownNatureSamples: Array.from(unknownNatureSet),
  };
}

/**
 * Compute per-scheme dividend payouts from transaction data.
 * Returns a map of schemeName -> total dividend payout amount.
 */
export function computePerSchemeDividends(transactions: any[]): Map<string, number> {
  const parseNum = (val: any): number => {
    if (typeof val === "number") return val;
    if (typeof val === "string") return parseFloat(val.replace(/,/g, "")) || 0;
    return 0;
  };

  const dividends = new Map<string, number>();
  for (const t of transactions) {
    const { category } = categorizeTxn(t.txnnature, t.txntype);
    if (category === "DIV_PAYOUT") {
      const scheme = (t.schemename || t.scheme || "").trim();
      if (scheme) {
        const amount = Math.abs(parseNum(t.amount));
        dividends.set(scheme, (dividends.get(scheme) || 0) + amount);
      }
    }
  }
  return dividends;
}

/**
 * Compute weighted-average Unrealised CAGR across holdings.
 *
 * Per-scheme CAGR = ((currval + dividends) / purcost)^(365/avgdays) - 1
 * Portfolio CAGR  = Σ(schemeCAGR * schemeCost) / Σ(schemeCost)
 *
 * @param pandlResults  Array of svc=pandl row objects (must have purcost, currval, avgdays, schemename)
 * @param transactions  Array of gettxns transactions (for dividend payout lookup)
 * @returns Weighted average CAGR as a decimal (e.g. 0.1662 for 16.62%)
 */
export function computeWeightedUnrealisedCAGR(
  pandlResults: any[],
  transactions: any[]
): number {
  const parseNum = (val: any): number => {
    if (typeof val === "number") return val;
    if (typeof val === "string") return parseFloat(val.replace(/,/g, "")) || 0;
    return 0;
  };

  const schemeDividends = computePerSchemeDividends(transactions);

  let weightedCagrSum = 0;
  let totalCostForCagr = 0;

  for (const row of pandlResults) {
    const purcost = parseNum(row.purcost);
    const avgdays = parseNum(row.avgdays);
    const currval = parseNum(row.currval);
    const schemeName = (row.schemename || "").trim();
    const divPayout = schemeDividends.get(schemeName) || 0;
    const adjCval = currval + divPayout;

    if (purcost > 0 && avgdays > 0 && adjCval > 0) {
      const cagr = Math.pow(adjCval / purcost, 365 / avgdays) - 1;
      weightedCagrSum += cagr * purcost;
      totalCostForCagr += purcost;
    }
  }

  return totalCostForCagr > 0 ? weightedCagrSum / totalCostForCagr : 0;
}
