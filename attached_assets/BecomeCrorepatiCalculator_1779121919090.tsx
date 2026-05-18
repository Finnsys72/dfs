import { useState, useMemo } from 'react';
import { ArrowLeft, Share2 } from 'lucide-react';
import { CalcSharePanel } from './CalcSharePanel';

interface BecomeCrorepatiCalculatorProps {
  onBack: () => void;
}

const fmt = (num: number): string => {
  const absNum = Math.abs(Math.round(num));
  if (absNum >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (absNum >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  if (absNum >= 1000) return `₹${(num / 1000).toFixed(1)} K`;
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
};

const fmtExact = (num: number) => `₹${Math.round(num).toLocaleString('en-IN')}`;

type Mode = 'crorepati' | 'custom';

export function BecomeCrorepatiCalculator({ onBack }: BecomeCrorepatiCalculatorProps) {
  const [mode, setMode] = useState<Mode>('crorepati');
  const [showShare, setShowShare] = useState(false);

  // Crorepati mode inputs
  const [targetWealth, setTargetWealth] = useState(10000000);
  const [currentAge, setCurrentAge] = useState(25);
  const [targetAge, setTargetAge] = useState(40);
  const [currentSavings, setCurrentSavings] = useState(0);

  // Custom target mode inputs
  const [targetAmount, setTargetAmount] = useState(10000000);
  const [timePeriod, setTimePeriod] = useState(10);

  // Shared
  const [expectedReturn, setExpectedReturn] = useState(12.5);

  const calculations = useMemo(() => {
    const monthlyReturn = expectedReturn / 100 / 12;

    if (mode === 'crorepati') {
      const years = targetAge - currentAge;
      if (years <= 0) return { inflationAdjustedTarget: 0, savingsGrowth: 0, finalTarget: 0, yearsToSave: 0, monthlySIP: 0, totalInvested: 0, totalGrowth: 0 };
      const inflationAdjustedTarget = targetWealth;
      const savingsGrowth = currentSavings * Math.pow(1 + expectedReturn / 100, years);
      const finalTarget = Math.max(0, inflationAdjustedTarget - savingsGrowth);
      const totalMonths = years * 12;
      let monthlySIP = 0;
      if (finalTarget > 0 && monthlyReturn > 0) {
        const fvFactor = (Math.pow(1 + monthlyReturn, totalMonths) - 1) / monthlyReturn;
        monthlySIP = finalTarget / (fvFactor * (1 + monthlyReturn));
      }
      const totalInvested = monthlySIP * totalMonths;
      const totalGrowth = Math.max(0, finalTarget - totalInvested);
      return { inflationAdjustedTarget, savingsGrowth, finalTarget, yearsToSave: years, monthlySIP, totalInvested, totalGrowth };
    } else {
      const months = timePeriod * 12;
      const monthlySIP = monthlyReturn > 0
        ? targetAmount * monthlyReturn / ((Math.pow(1 + monthlyReturn, months) - 1) * (1 + monthlyReturn))
        : targetAmount / months;
      const totalInvested = monthlySIP * months;
      const totalGrowth = Math.max(0, targetAmount - totalInvested);
      return { inflationAdjustedTarget: targetAmount, savingsGrowth: 0, finalTarget: targetAmount, yearsToSave: timePeriod, monthlySIP, totalInvested, totalGrowth };
    }
  }, [mode, targetWealth, currentAge, targetAge, currentSavings, targetAmount, timePeriod, expectedReturn]);

  const investedPercent = calculations.totalInvested > 0
    ? (calculations.totalInvested / (calculations.totalInvested + calculations.totalGrowth)) * 100 : 0;

  const generateHTML = (clientName?: string, clientEmail?: string, clientMobile?: string) => {
    const domain = localStorage.getItem('finnsys_base_url') || '';
    const companyName = sessionStorage.getItem(`finnsys_company_${domain}`) || localStorage.getItem(`finnsys_company_${domain}`) || 'Your Distributor';
    const logoSrc = domain ? `https://${domain}/images/logo.png` : '';
    const agentRaw = sessionStorage.getItem(`finnsys_agent_${domain}`);
    let agentPhone = '', agentEmail = '';
    try { const a = agentRaw ? JSON.parse(agentRaw) : null; agentPhone = a?.phone || a?.mobile || ''; agentEmail = a?.email || ''; } catch {}

    const pieTotal = calculations.totalInvested + calculations.totalGrowth;
    const investedPct = pieTotal > 0 ? (calculations.totalInvested / pieTotal) * 100 : 50;
    const growthPct = 100 - investedPct;
    const r = 60, cx = 80, cy = 80, circ = 2 * Math.PI * r;
    const investedDash = (investedPct / 100) * circ;
    const growthDash = (growthPct / 100) * circ;
    const pieSVG = `<svg viewBox="0 0 160 160" width="160" height="160">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#94a3b8" stroke-width="28"
        stroke-dasharray="${investedDash} ${circ - investedDash}" stroke-dashoffset="${circ * 0.25}" />
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#22c55e" stroke-width="28"
        stroke-dasharray="${growthDash} ${circ - growthDash}" stroke-dashoffset="${circ * 0.25 - investedDash}" />
      <circle cx="${cx}" cy="${cy}" r="${r - 20}" fill="white" />
      <text x="${cx}" y="${cy - 6}" text-anchor="middle" font-size="9" fill="#6b7280">Total</text>
      <text x="${cx}" y="${cy + 8}" text-anchor="middle" font-size="11" font-weight="700" fill="#111827">${fmt(calculations.inflationAdjustedTarget)}</text>
    </svg>`;

    const modeLabel = mode === 'crorepati' ? 'Crorepati Plan' : 'Target Amount SIP';

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Goal Sheet : ${modeLabel}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:Inter,sans-serif;background:#fff;color:#111;font-size:14px}
  @media print{.close-btn{display:none!important}}
  .page{max-width:740px;margin:0 auto;padding:36px 40px;min-height:100vh}
  .top-header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px}
  .goal-title{font-size:16px;font-weight:700}
  .goal-title span{text-decoration:underline}
  .company-block{text-align:right;font-size:13px;line-height:1.8}
  .company-block .co-name{font-weight:700;font-size:14px}
  .company-block a{color:#1d4ed8;text-decoration:underline}
  .divider{border:none;border-top:1.5px solid #111;margin:4px 0 18px}
  .center-note{text-align:center;font-size:13px;margin-bottom:20px;line-height:1.8}
  .client-row{display:flex;gap:0;margin-bottom:20px}
  .client-cell{flex:1;font-size:13px}
  .client-cell span{text-decoration:underline}
  .illustration-block{margin-bottom:28px;font-size:14px;line-height:2}
  .illustration-block .rate{font-weight:700;font-style:italic;text-decoration:underline}
  .sip-hero{text-align:center;margin:28px 0 32px}
  .sip-hero h2{font-size:26px;font-weight:700;margin-bottom:6px}
  .sip-hero .amount{font-size:30px;font-weight:800}
  .pie-section{display:flex;align-items:center;gap:32px;margin-bottom:24px}
  .pie-legend{font-size:13px;line-height:2.2}
  .legend-dot{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;vertical-align:middle}
  .savings-lines{margin-bottom:24px;font-size:14px;line-height:2.4}
  .savings-lines u{font-weight:600}
  table.result-table{width:100%;border-collapse:collapse;margin-bottom:28px}
  table.result-table th,table.result-table td{border:1.5px solid #111;padding:10px 12px;font-size:13px;vertical-align:top}
  table.result-table th{font-weight:700;background:#fff}
  .disclaimer{font-size:10px;color:#444;line-height:1.6;font-style:italic}
  .close-btn{position:fixed;top:14px;left:14px;background:#0B0E11;color:#F0B90B;border:none;padding:9px 18px;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;z-index:9999;box-shadow:0 2px 8px rgba(0,0,0,0.25)}
  .close-btn:hover{background:#1E2329}
</style>
</head>
<body>
<button class="close-btn" onclick="window.close()">← Close</button>
<div class="page">
  <div class="top-header">
    <div><div class="goal-title">Goal <span>Sheet</span> : ${modeLabel}</div></div>
    <div class="company-block">
      ${logoSrc ? `<img src="${logoSrc}" alt="" height="40" style="margin-bottom:4px;display:block;margin-left:auto" onerror="this.style.display='none'">` : ''}
      <div class="co-name">${companyName}</div>
      ${agentPhone ? `<div>Phone : <a href="tel:${agentPhone}">${agentPhone}</a></div>` : '<div>Phone : &nbsp;</div>'}
      ${agentEmail ? `<div>Email : <a href="mailto:${agentEmail}">${agentEmail}</a></div>` : '<div>Email : &nbsp;</div>'}
    </div>
  </div>
  <hr class="divider">
  <div class="center-note">(For Illustration Purpose Only)<br>Private and Confidential – Not for Circulation</div>
  <div class="client-row">
    <div class="client-cell">Client <span>Name</span> : ${clientName || '_______________'}</div>
    ${mode === 'crorepati'
      ? `<div class="client-cell">Client <span>Age</span> : ${currentAge} Years</div><div class="client-cell">Goal <span>for</span> : ${fmt(targetWealth)}</div>`
      : `<div class="client-cell">Target <span>Amount</span> : ${fmt(targetAmount)}</div><div class="client-cell">Time <span>Period</span> : ${timePeriod} Years</div>`
    }
  </div>
  ${(clientEmail || clientMobile) ? `<div style="margin-bottom:20px;font-size:13px;line-height:2">
    ${clientEmail ? `<div>Client <span style="text-decoration:underline">Email</span> : ${clientEmail}</div>` : ''}
    ${clientMobile ? `<div>Client <span style="text-decoration:underline">Mobile</span> : ${clientMobile}</div>` : ''}
  </div>` : ''}
  <div class="illustration-block">
    <div><strong class="rate">Illustration @ ${expectedReturn}% p.a.</strong></div>
    ${mode === 'crorepati'
      ? `<div>Age when you want to achieve this Goal : ${targetAge} Years &nbsp;(in ${calculations.yearsToSave} years)</div>`
      : `<div>Investment Horizon : ${timePeriod} Years</div>`
    }
  </div>
  <div class="sip-hero">
    <h2>Required Monthly SIP</h2>
    <div class="amount">{${fmt(calculations.monthlySIP)}}</div>
  </div>
  <div class="pie-section">
    <div>${pieSVG}</div>
    <div class="pie-legend">
      <div><span class="legend-dot" style="background:#94a3b8"></span> Amount Invested via SIP &nbsp;<strong>${fmt(calculations.totalInvested)}</strong></div>
      <div><span class="legend-dot" style="background:#22c55e"></span> Growth from SIP &nbsp;<strong>${fmt(calculations.totalGrowth)}</strong></div>
      ${calculations.savingsGrowth > 0 ? `<div><span class="legend-dot" style="background:#3b82f6"></span> Growth from Savings &nbsp;<strong>${fmt(calculations.savingsGrowth)}</strong></div>` : ''}
    </div>
  </div>
  <div class="savings-lines">
    ${mode === 'crorepati' && currentSavings > 0 ? `<div>Your existing Savings for this <u>Goal</u> : <strong>${fmt(currentSavings)}</strong></div>` : ''}
    <div>Proposed Monthly SIP for this <u>Goal</u> : <strong>${fmt(calculations.monthlySIP)}</strong></div>
  </div>
  <table class="result-table">
    <thead><tr>
      ${mode === 'crorepati' ? '<th>Future Value of Current Savings</th>' : ''}
      <th>Future Value of Monthly SIPs</th>
      <th>Total Future Value</th>
    </tr></thead>
    <tbody><tr>
      ${mode === 'crorepati' ? `<td>${fmt(calculations.savingsGrowth)}</td>` : ''}
      <td>${fmt(calculations.finalTarget)}</td>
      <td><strong>${fmt(calculations.inflationAdjustedTarget)}</strong></td>
    </tr></tbody>
  </table>
  <div class="disclaimer">
    <strong>Disclaimer:</strong> This financial calculator is intended for informational and educational purposes only and does not constitute financial, investment, tax, or legal advice. The calculations are based on user-provided inputs and assumptions, which may not reflect real-world market conditions or future results. Actual investment returns may vary significantly. Past performance is not indicative of future results.
  </div>
</div>
</body>
</html>`;
  };

  const getTextSummary = () => {
    const date = new Date().toLocaleDateString('en-IN');
    if (mode === 'crorepati') {
      return `*Crorepati Plan — Report*\nGenerated on: ${date}\n\n` +
        `*Your Inputs:*\n• Target Wealth: ${fmt(targetWealth)}\n• Current Age: ${currentAge} yrs\n• Target Age: ${targetAge} yrs\n• Expected Return: ${expectedReturn}% p.a.\n• Current Savings: ${fmt(currentSavings)}\n\n` +
        `*Results:*\n• Targeted Wealth: ${fmt(calculations.inflationAdjustedTarget)}\n• Savings Growth: ${fmt(calculations.savingsGrowth)}\n• Years to Save: ${calculations.yearsToSave}\n• Total Invested: ${fmt(calculations.totalInvested)}\n• Total Growth: ${fmt(calculations.totalGrowth)}\n\n` +
        `💰 *Monthly SIP Required: ${fmt(calculations.monthlySIP)}*\n\n_Mutual Fund investments subject to market risks. This is an illustration only._`;
    } else {
      return `*Target Amount SIP Calculator — Report*\nGenerated on: ${date}\n\n` +
        `*Inputs:*\n• Target Amount: ${fmt(targetAmount)}\n• Expected Return: ${expectedReturn}% p.a.\n• Time Period: ${timePeriod} years\n\n` +
        `*Results:*\n• Total to Invest: ${fmtExact(calculations.totalInvested)}\n• Total Growth: ${fmtExact(calculations.totalGrowth)}\n\n` +
        `💰 *Monthly SIP Required: ${fmtExact(calculations.monthlySIP)}*\n\n_Mutual Fund investments subject to market risks. This is an illustration only._`;
    }
  };

  const getEmailContent = (link: string | null, clientName?: string, clientEmail?: string): { subject: string; body: string } => {
    const domain = localStorage.getItem('finnsys_base_url') || '';
    const companyName = sessionStorage.getItem(`finnsys_company_${domain}`) || localStorage.getItem(`finnsys_company_${domain}`) || 'Your Distributor';
    const greeting = clientName ? `Dear ${clientName},` : 'Dear Investor,';
    const subject = mode === 'crorepati'
      ? `Your Plan to ${fmt(calculations.inflationAdjustedTarget)} Starts at Just ${fmt(calculations.monthlySIP)}/month`
      : `Reach ${fmt(targetAmount)} with Just ${fmtExact(calculations.monthlySIP)}/month SIP`;
    const linkSection = link ? `You can view your detailed goal sheet here:\n🔗 ${link}\n(Link valid for 90 days)\n` : '';
    const body = [
      greeting, ``,
      `Greetings from ${companyName},`, ``,
      mode === 'crorepati'
        ? `We've prepared your personalised "Become a Crorepati" Goal Plan.`
        : `We've prepared your personalised Target Amount SIP plan.`,
      ``,
      `💰 Monthly SIP Required: ${mode === 'crorepati' ? fmt(calculations.monthlySIP) : fmtExact(calculations.monthlySIP)}`,
      `📈 Total Wealth Target: ${fmt(calculations.inflationAdjustedTarget)}`,
      `⏳ Investment Horizon: ${calculations.yearsToSave} Years`,
      `📊 Expected Return: ${expectedReturn}% p.a.`,
      ``,
      linkSection,
      `Mutual Fund investments are subject to market risks. This is an illustration based on assumed returns.`,
      ``,
      `Warm Regards,`,
      `${companyName}`,
    ].join('\n');
    return { subject, body };
  };

  const getWhatsAppContent = (link: string | null, clientName?: string, clientMobile?: string): string => {
    const domain = localStorage.getItem('finnsys_base_url') || '';
    const companyName = sessionStorage.getItem(`finnsys_company_${domain}`) || localStorage.getItem(`finnsys_company_${domain}`) || 'Your Distributor';
    const firstName = clientName ? clientName.split(' ')[0] : 'there';
    const linkSection = link ? `\n\n👉 View your plan:\n${link}` : '';
    const sipAmt = mode === 'crorepati' ? fmt(calculations.monthlySIP) : fmtExact(calculations.monthlySIP);
    return [
      `Hi ${firstName},`,
      ``,
      `Your personalised ${fmt(calculations.inflationAdjustedTarget)} plan is ready 🎯`,
      ``,
      `With just *${sipAmt}/month* SIP, you can potentially build ${fmt(calculations.inflationAdjustedTarget)} in ${calculations.yearsToSave} years.`,
      linkSection,
      ``,
      `– ${companyName}`,
    ].join('\n');
  };

  return (
    <div className="min-h-screen pb-20" style={{ backgroundColor: 'var(--bg-secondary)' }}>
      <div className="px-4 py-4 flex items-center justify-between sticky top-0 z-40 shadow-md" style={{ backgroundColor: '#F0B90B' }}>
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
            <ArrowLeft className="w-6 h-6 text-black" />
          </button>
          <h1 className="text-lg font-bold text-black">Crorepati Plan</h1>
        </div>
        <button onClick={() => setShowShare(true)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
          <Share2 className="w-5 h-5 text-black" />
        </button>
      </div>

      {/* Mode Toggle */}
      <div className="px-4 pt-4">
        <div className="flex rounded-xl overflow-hidden border border-gray-200 bg-white shadow-sm">
          <button
            onClick={() => setMode('crorepati')}
            className="flex-1 py-2.5 text-sm font-semibold transition-all"
            style={mode === 'crorepati' ? { background: '#1A1A1A', color: '#F0B90B' } : { background: '#fff', color: '#6B7280' }}
          >
            Crorepati Plan
          </button>
          <button
            onClick={() => setMode('custom')}
            className="flex-1 py-2.5 text-sm font-semibold transition-all"
            style={mode === 'custom' ? { background: '#1A1A1A', color: '#F0B90B' } : { background: '#fff', color: '#6B7280' }}
          >
            Custom Target
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">

        {/* === CROREPATI MODE INPUTS === */}
        {mode === 'crorepati' && (
          <>
            <div className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex justify-between items-start mb-2">
                <label className="text-sm font-medium text-gray-700">How many Crores would you need to consider yourself wealthy?</label>
                <span className="text-sm font-semibold ml-2 shrink-0" style={{ color: 'var(--accent-primary)' }}>{fmt(targetWealth)}</span>
              </div>
              <input type="range" min={10000000} max={1000000000} step={10000000} value={targetWealth} onChange={(e) => setTargetWealth(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
              <div className="flex justify-between text-xs text-gray-400 mt-1"><span>1 Cr</span><span>25 Cr</span><span>50 Cr</span><span>75 Cr</span><span>100 Cr</span></div>
            </div>

            <div className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-gray-700">Your current age (years)</label>
                <span className="text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>{currentAge}</span>
              </div>
              <input type="range" min={10} max={100} value={currentAge} onChange={(e) => setCurrentAge(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
              <div className="flex justify-between text-xs text-gray-400 mt-1"><span>10</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
            </div>

            <div className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-gray-700">Age when you want to become Crorepati</label>
                <span className="text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>{targetAge}</span>
              </div>
              <input type="range" min={currentAge + 1} max={100} value={targetAge} onChange={(e) => setTargetAge(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
              <div className="flex justify-between text-xs text-gray-400 mt-1"><span>{currentAge + 1}</span><span>50</span><span>75</span><span>100</span></div>
            </div>

            <div className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-gray-700">Current savings (₹)</label>
                <span className="text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>{fmt(currentSavings)}</span>
              </div>
              <input type="range" min={0} max={10000000} step={100000} value={currentSavings} onChange={(e) => setCurrentSavings(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
              <div className="flex justify-between text-xs text-gray-400 mt-1"><span>0</span><span>25L</span><span>50L</span><span>75L</span><span>1 Cr</span></div>
            </div>
          </>
        )}

        {/* === CUSTOM TARGET MODE INPUTS === */}
        {mode === 'custom' && (
          <>
            <div className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-gray-700">Target Amount (₹)</label>
                <span className="text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>{fmt(targetAmount)}</span>
              </div>
              <input type="range" min={100000} max={100000000} step={100000} value={targetAmount} onChange={(e) => setTargetAmount(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
              <div className="flex justify-between text-xs text-gray-400 mt-1"><span>₹1L</span><span>₹25L</span><span>₹50L</span><span>₹1Cr</span><span>₹10Cr</span></div>
            </div>

            <div className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-gray-700">Time Period (Years)</label>
                <span className="text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>{timePeriod} Years</span>
              </div>
              <input type="range" min={1} max={40} step={1} value={timePeriod} onChange={(e) => setTimePeriod(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
              <div className="flex justify-between text-xs text-gray-400 mt-1"><span>1 Yr</span><span>10 Yrs</span><span>20 Yrs</span><span>30 Yrs</span><span>40 Yrs</span></div>
            </div>
          </>
        )}

        {/* === SHARED: Expected Return === */}
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex justify-between items-center mb-2">
            <label className="text-sm font-medium text-gray-700">Expected SIP return (% p.a.)</label>
            <span className="text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>{expectedReturn}%</span>
          </div>
          <input type="range" min={5} max={20} step={0.5} value={expectedReturn} onChange={(e) => setExpectedReturn(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>5%</span><span>10%</span><span>12.5%</span><span>15%</span><span>20%</span></div>
        </div>

        {/* === SHARED: Monthly SIP Result === */}
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex justify-between py-2 bg-amber-50 -mx-4 px-4 rounded-lg">
            <span className="text-sm font-medium text-gray-700">
              {mode === 'crorepati' ? 'Monthly SIP required to become Crorepati' : 'Monthly SIP required to reach your target'}
            </span>
            <span className="text-xl font-bold" style={{ color: 'var(--accent-primary)' }}>{fmt(calculations.monthlySIP)}</span>
          </div>
        </div>

        {/* === SHARED: Donut Chart === */}
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <h3 className="font-semibold text-gray-900 mb-4 text-center">Break-up of Total Payment</h3>
          <div className="flex justify-center mb-4">
            <div className="relative w-32 h-32">
              <svg viewBox="0 0 36 36" className="w-full h-full">
                <circle cx="18" cy="18" r="15.9" fill="transparent" stroke="#94a3b8" strokeWidth="3" strokeDasharray={`${investedPercent} ${100 - investedPercent}`} strokeDashoffset="25" />
                <circle cx="18" cy="18" r="15.9" fill="transparent" stroke="#22c55e" strokeWidth="3" strokeDasharray={`${100 - investedPercent} ${investedPercent}`} strokeDashoffset={25 - investedPercent} />
              </svg>
            </div>
          </div>
          <div className="space-y-2 mb-4">
            <div className="flex justify-between items-center py-2 border-b border-gray-100">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-slate-400"></div><span className="text-xs text-gray-600">Total Amount Invested through SIP in {calculations.yearsToSave} years</span></div>
              <span className="text-sm font-semibold text-gray-700">{fmt(calculations.totalInvested)}</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-gray-100">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-green-500"></div><span className="text-xs text-gray-600">Total Growth Amount</span></div>
              <span className="text-sm font-semibold text-green-600">{fmt(calculations.totalGrowth)}</span>
            </div>
            <div className="flex justify-between items-center py-2">
              <span className="text-xs text-gray-600">Number of years to save</span>
              <span className="text-sm font-bold text-gray-900">{calculations.yearsToSave} Years</span>
            </div>
          </div>
        </div>

        {/* === SHARED: Calculation Details === */}
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <h3 className="font-semibold text-gray-900 mb-3 text-base">Calculation Details</h3>
          <div className="space-y-3">
            <div className="flex justify-between py-2 border-b border-gray-100">
              <span className="text-sm text-gray-600">Your targeted Wealth Amount</span>
              <span className="text-base font-semibold" style={{ color: 'var(--accent-primary)' }}>{fmt(calculations.inflationAdjustedTarget)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-100">
              <span className="text-sm text-gray-600">Growth of your SIP Investments</span>
              <span className="text-base font-semibold" style={{ color: 'var(--accent-primary)' }}>{fmt(calculations.finalTarget)}</span>
            </div>
            {mode === 'crorepati' && (
              <div className="flex justify-between py-2">
                <span className="text-sm text-gray-600">Growth of your Savings Amount<br/>({expectedReturn}% per annum)</span>
                <span className="text-base font-semibold" style={{ color: 'var(--accent-primary)' }}>{fmt(calculations.savingsGrowth)}</span>
              </div>
            )}
          </div>
        </div>
      </div>


      <CalcSharePanel
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        title="Crorepati Plan"
        generateHTML={generateHTML}
        getTextSummary={getTextSummary}
        getEmailContent={getEmailContent}
        getWhatsAppContent={getWhatsAppContent}
      />
    </div>
  );
}

export default BecomeCrorepatiCalculator;
