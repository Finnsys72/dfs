import { useState, useMemo } from 'react';
import { ArrowLeft, Share2 } from 'lucide-react';
import { CalcSharePanel, buildCalcPDF } from './CalcSharePanel';

interface SIPStepUpCalculatorProps {
  onBack: () => void;
}

const fmt = (num: number) => `Rs. ${Math.round(num).toLocaleString('en-IN')}`;

const fmtC = (n: number) => {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Crore`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} Lakh`;
  if (n >= 1000) return `₹${Math.round(n / 1000)}K`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
};

const fmtSIP = (n: number) => {
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} Lakh`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
};

const inputStyle: React.CSSProperties = {
  border: '2px solid var(--accent-primary)',
  borderRadius: 10,
  padding: '8px 20px',
  fontSize: 20,
  fontWeight: 700,
  color: 'var(--accent-primary)',
  textAlign: 'center',
  width: 180,
  outline: 'none',
  background: 'white',
  appearance: 'textfield' as React.CSSProperties['appearance'],
  MozAppearance: 'textfield',
};

export function SIPStepUpCalculator({ onBack }: SIPStepUpCalculatorProps) {
  const [showShare, setShowShare] = useState(false);
  const [monthlyInvestment, setMonthlyInvestment] = useState(25000);
  const [monthlyInvestmentStr, setMonthlyInvestmentStr] = useState('25000');
  const [months, setMonths] = useState(120);
  const [monthsStr, setMonthsStr] = useState('120');
  const [expectedReturn, setExpectedReturn] = useState(12.5);
  const [returnStr, setReturnStr] = useState('12.5');
  const [annualStepUp, setAnnualStepUp] = useState(0);
  const [stepUpStr, setStepUpStr] = useState('0');

  const setMI = (v: number) => { const c = Math.max(0, Math.min(10000000, v)); setMonthlyInvestment(c); setMonthlyInvestmentStr(String(c)); };
  const setMo = (v: number) => { const c = Math.max(0, Math.min(999, v)); setMonths(c); setMonthsStr(String(c)); };
  const setRet = (v: number) => { const c = Math.max(5, Math.min(20, v)); setExpectedReturn(c); setReturnStr(String(c)); };
  const setSU = (v: number) => { const c = Math.max(0, Math.min(60, v)); setAnnualStepUp(c); setStepUpStr(String(c)); };

  const calculations = useMemo(() => {
    const monthlyRate = expectedReturn / 100 / 12;
    const years = Math.ceil(months / 12);
    const futureValueWithout = monthlyInvestment * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
    const totalInvestedWithout = monthlyInvestment * months;
    let totalInvestedWith = 0, futureValueWith = 0, currentSIP = monthlyInvestment, monthsProcessed = 0;
    for (let year = 1; year <= years && monthsProcessed < months; year++) {
      const monthsThisYear = Math.min(12, months - monthsProcessed);
      for (let m = 1; m <= monthsThisYear; m++) {
        futureValueWith += currentSIP * Math.pow(1 + monthlyRate, months - monthsProcessed);
        totalInvestedWith += currentSIP;
        monthsProcessed++;
      }
      if (year < years) currentSIP = currentSIP * (1 + annualStepUp / 100);
    }
    return {
      totalInvestedWithout: Math.round(totalInvestedWithout),
      totalGrowthWithout: Math.round(futureValueWithout - totalInvestedWithout),
      futureValueWithout: Math.round(futureValueWithout),
      totalInvestedWith: Math.round(totalInvestedWith),
      totalGrowthWith: Math.round(futureValueWith - totalInvestedWith),
      futureValueWith: Math.round(futureValueWith),
    };
  }, [monthlyInvestment, months, expectedReturn, annualStepUp]);

  const investedPercent = calculations.totalInvestedWith > 0 ? (calculations.totalInvestedWith / calculations.futureValueWith) * 100 : 0;

  const generateHTML = (clientName?: string) => buildCalcPDF({ clientName,
    title: 'SIP Illustration',
    inputs: [
      { label: 'Monthly Investment', value: fmt(monthlyInvestment) },
      { label: 'Time Period', value: `${months} months` },
      { label: 'Expected Return Rate', value: `${expectedReturn}% p.a.` },
      ...(annualStepUp > 0 ? [{ label: 'Annual Step-Up', value: `${annualStepUp}%` }] : []),
    ],
    results: annualStepUp > 0 ? [
      { label: 'Without Annual Increase — Total Invested', value: fmt(calculations.totalInvestedWithout) },
      { label: 'Without Annual Increase — Total Growth', value: fmt(calculations.totalGrowthWithout) },
      { label: 'Without Annual Increase — Future Value', value: fmt(calculations.futureValueWithout) },
      { label: 'With Annual Increase — Total Invested', value: fmt(calculations.totalInvestedWith) },
      { label: 'With Annual Increase — Total Growth', value: fmt(calculations.totalGrowthWith) },
      { label: 'With Annual Increase — Future Value', value: fmt(calculations.futureValueWith), highlight: true },
    ] : [
      { label: 'Total SIP Amount Invested', value: fmt(calculations.totalInvestedWithout) },
      { label: 'Total Growth', value: fmt(calculations.totalGrowthWithout) },
      { label: 'Total Future Value', value: fmt(calculations.futureValueWithout), highlight: true },
    ],
  });

  const getTextSummary = () => {
    const date = new Date().toLocaleDateString('en-IN');
    return `*SIP Illustration — Report*\nGenerated on: ${date}\n\n` +
      `*Inputs:*\n• Monthly Investment: ${fmt(monthlyInvestment)}\n• Period: ${months} months\n• Return: ${expectedReturn}% p.a.\n• Annual Step-Up: ${annualStepUp}%\n\n` +
      `*Without Step-Up:*\n• Invested: ${fmt(calculations.totalInvestedWithout)} | Growth: ${fmt(calculations.totalGrowthWithout)}\n• Future Value: ${fmt(calculations.futureValueWithout)}\n\n` +
      `*With ${annualStepUp}% Annual Step-Up:*\n• Invested: ${fmt(calculations.totalInvestedWith)} | Growth: ${fmt(calculations.totalGrowthWith)}\n\n` +
      `💰 *Future Value with Step-Up: ${fmt(calculations.futureValueWith)}*\n\n_Mutual Fund investments subject to market risks. This is an illustration only._`;
  };

  const getEmailContent = (link: string | null) => {
    const domain = localStorage.getItem('finnsys_base_url') || '';
    const companyName = sessionStorage.getItem(`finnsys_company_${domain}`) || localStorage.getItem(`finnsys_company_${domain}`) || 'Your Distributor';
    const years = Math.round(months / 12);
    const durationStr = years > 0 ? `${years} Year${years > 1 ? 's' : ''} (${months} months)` : `${months} months`;
    const stepUpLine = annualStepUp > 0 ? `  • Annual Step-Up: ${annualStepUp}% per year` : `  • Annual Step-Up: None (flat SIP)`;
    const subject = `Your ${fmtSIP(monthlyInvestment)}/month SIP${annualStepUp > 0 ? ` (${annualStepUp}% Step-Up)` : ''} Can Grow to ${fmtC(calculations.futureValueWith)}`;
    const linkSection = link ? `View Your Detailed Plan\n\n🔗 ${link}\n(Link valid for 90 days)\n` : '';
    const body = [
      `Dear Investor,`, ``, `Greetings from ${companyName},`, ``,
      `We've prepared your personalised SIP Illustration, and the outcome is worth your attention.`, ``,
      `Your Investment Snapshot`,
      `  • Monthly Investment: ${fmtSIP(monthlyInvestment)}`,
      `  • Investment Duration: ${durationStr}`,
      `  • Expected Return: ${expectedReturn}% p.a.`,
      stepUpLine, ``,
      `What This Plan Can Deliver`,
      annualStepUp > 0 ? `  Without Step-Up:` : ``,
      `  • Total Invested: ${fmtC(calculations.totalInvestedWithout)}`,
      `  • Estimated Growth: ${fmtC(calculations.totalGrowthWithout)}`,
      `  • Projected Wealth: ${fmtC(calculations.futureValueWithout)}`,
      annualStepUp > 0 ? `` : ``,
      ...(annualStepUp > 0 ? [
        `  With ${annualStepUp}% Annual Step-Up:`,
        `  • Total Invested: ${fmtC(calculations.totalInvestedWith)}`,
        `  • Estimated Growth: ${fmtC(calculations.totalGrowthWith)}`,
        `  • Projected Wealth: ${fmtC(calculations.futureValueWith)}`, ``,
        `👉 By stepping up just ${annualStepUp}% each year, your projected wealth grows from ${fmtC(calculations.futureValueWithout)} to ${fmtC(calculations.futureValueWith)}—that's ${fmtC(calculations.futureValueWith - calculations.futureValueWithout)} extra from a small annual increase.`,
      ] : [
        ``, `👉 Your money has the potential to nearly double—thanks to disciplined investing and compounding.`,
      ]),
      ``, `What Makes This Powerful`, ``,
      `Most people focus only on how much they invest.`,
      `Smart investors focus on how long they stay invested${annualStepUp > 0 ? '—and how consistently they step up.' : '.'}`,
      ``, `Your Next Step`, ``,
      `You're already committing a strong monthly amount. The only question now is:`, ``,
      `👉 When do you start?`, ``,
      `The earlier you begin, the more you let compounding work in your favor.`, ``,
      linkSection,
      `Let's Activate Your SIP`, ``,
      `Reply to this email or connect with us, and we'll help you set up your SIP seamlessly.`, ``,
      `Mutual Fund investments are subject to market risks. This is an illustration based on assumed returns; actual results may vary.`,
      ``, `Warm Regards,`, `${companyName}`,
    ].join('\n');
    return { subject, body };
  };

  const getWhatsAppContent = (link: string | null) => {
    const domain = localStorage.getItem('finnsys_base_url') || '';
    const companyName = sessionStorage.getItem(`finnsys_company_${domain}`) || localStorage.getItem(`finnsys_company_${domain}`) || 'Your Distributor';
    const years = Math.round(months / 12);
    const durationStr = years > 0 ? `${years} year${years > 1 ? 's' : ''}` : `${months} months`;
    const stepUpNote = annualStepUp > 0 ? ` with a ${annualStepUp}% annual step-up` : '';
    const linkSection = link ? `👉 View your plan:\n${link}` : '';
    return [
      `Hi,`, ``, `Your SIP Illustration is ready 📊`, ``,
      `Investing ${fmtSIP(monthlyInvestment)}/month${stepUpNote} can potentially grow into *${fmtC(calculations.futureValueWith)}* in ${durationStr}.`, ``,
      annualStepUp > 0
        ? `Without step-up: ~${fmtC(calculations.futureValueWithout)}\nWith ${annualStepUp}% step-up: ~*${fmtC(calculations.futureValueWith)}* 💡`
        : `That's ~${fmtC(calculations.totalInvestedWith)} invested → ~${fmtC(calculations.totalGrowthWith)} growth 💡`,
      ``, linkSection, ``,
      `If you're ready, just reply "START" and we'll activate your SIP.`, ``,
      `📱 Open our app to explore more:`,
      `https://finnsysneo.ideliverserver.com/get-app?domain=${encodeURIComponent(domain)}`,
      ``, `– ${companyName}`,
    ].join('\n');
  };

  return (
    <div className="min-h-screen pb-20" style={{ backgroundColor: 'var(--bg-secondary)' }}>
      <div className="px-4 py-4 flex items-center justify-between sticky top-0 z-40 shadow-md" style={{ backgroundColor: '#F0B90B' }}>
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
            <ArrowLeft className="w-6 h-6 text-black" />
          </button>
          <h1 className="text-lg font-bold text-black">SIP Illustration</h1>
        </div>
        <button onClick={() => setShowShare(true)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
          <Share2 className="w-5 h-5 text-black" />
        </button>
      </div>

      <div className="p-4 space-y-4">
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>How much you can invest through monthly SIP? (Rs)</label>
          <div className="flex justify-center my-3">
            <input
              type="number"
              style={inputStyle}
              value={monthlyInvestmentStr}
              onChange={(e) => {
                setMonthlyInvestmentStr(e.target.value);
                const v = parseFloat(e.target.value);
                if (!isNaN(v)) setMonthlyInvestment(Math.max(0, Math.min(10000000, v)));
              }}
              onBlur={() => setMI(monthlyInvestment)}
            />
          </div>
          <input type="range" min={0} max={10000000} step={1000} value={monthlyInvestment} onChange={(e) => { const v = Number(e.target.value); setMonthlyInvestment(v); setMonthlyInvestmentStr(String(v)); }} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>0</span><span>25L</span><span>50L</span><span>75L</span><span>1 Cr</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>How many months will you continue the SIP?</label>
          <div className="flex justify-center my-3">
            <input
              type="number"
              style={inputStyle}
              value={monthsStr}
              onChange={(e) => {
                setMonthsStr(e.target.value);
                const v = parseInt(e.target.value, 10);
                if (!isNaN(v)) setMonths(Math.max(0, Math.min(999, v)));
              }}
              onBlur={() => setMo(months)}
            />
          </div>
          <input type="range" min={0} max={999} step={1} value={months} onChange={(e) => { const v = Number(e.target.value); setMonths(v); setMonthsStr(String(v)); }} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>0</span><span>250</span><span>500</span><span>750</span><span>999</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>What rate of return do you expect? (% per annum)</label>
          <div className="flex justify-center my-3">
            <input
              type="number"
              style={inputStyle}
              step="0.5"
              value={returnStr}
              onChange={(e) => {
                setReturnStr(e.target.value);
                const v = parseFloat(e.target.value);
                if (!isNaN(v)) setExpectedReturn(Math.max(5, Math.min(20, v)));
              }}
              onBlur={() => setRet(expectedReturn)}
            />
          </div>
          <input type="range" min={5} max={20} step={0.5} value={expectedReturn} onChange={(e) => { const v = Number(e.target.value); setExpectedReturn(v); setReturnStr(String(v)); }} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>5</span><span>7.5</span><span>10</span><span>12.5</span><span>15</span><span>17.5</span><span>20</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>How much annually increase monthly SIP? (% per annum)</label>
          <div className="flex justify-center my-3">
            <input
              type="number"
              style={inputStyle}
              value={stepUpStr}
              onChange={(e) => {
                setStepUpStr(e.target.value);
                const v = parseFloat(e.target.value);
                if (!isNaN(v)) setAnnualStepUp(Math.max(0, Math.min(60, v)));
              }}
              onBlur={() => setSU(annualStepUp)}
            />
          </div>
          <input type="range" min={0} max={60} step={1} value={annualStepUp} onChange={(e) => { const v = Number(e.target.value); setAnnualStepUp(v); setStepUpStr(String(v)); }} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>0</span><span>15</span><span>30</span><span>45</span><span>60</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex justify-center mb-4">
            <div className="relative w-48 h-48">
              <svg viewBox="0 0 36 36" className="w-full h-full">
                <circle cx="18" cy="18" r="14" fill="transparent" stroke="#60a5fa" strokeWidth="4" strokeDasharray={`${investedPercent} ${100 - investedPercent}`} strokeDashoffset="25" />
                <circle cx="18" cy="18" r="14" fill="transparent" stroke="#84cc16" strokeWidth="4" strokeDasharray={`${100 - investedPercent} ${investedPercent}`} strokeDashoffset={25 - investedPercent} />
              </svg>
            </div>
          </div>
          <div className="flex justify-center gap-6 text-sm"><span className="text-blue-400 font-medium">Total SIP Amount Invested</span><span className="text-lime-500 font-medium">Total Growth</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm space-y-3">
          {annualStepUp > 0 && <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Without Annual Increase</p>}
          <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-blue-400 mb-1">Total SIP Amount Invested</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.totalInvestedWithout)}</p></div>
          <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-lime-500 mb-1">Total Growth</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.totalGrowthWithout)}</p></div>
          <div className="text-center pb-2"><p className="text-sm text-gray-500 mb-1">Total Future Value</p><p className="text-xl font-bold" style={{ color: annualStepUp === 0 ? 'var(--accent-primary)' : undefined }}>{fmt(calculations.futureValueWithout)}</p></div>
        </div>

        {annualStepUp > 0 && (
          <div className="bg-white rounded-xl p-4 shadow-sm space-y-3">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">With {annualStepUp}% Annual Increase</p>
            <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-blue-400 mb-1">Total SIP Amount Invested</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.totalInvestedWith)}</p></div>
            <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-lime-500 mb-1">Total Growth</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.totalGrowthWith)}</p></div>
            <div className="text-center pt-2"><p className="text-sm text-gray-500 mb-1">Total Future Value</p><p className="text-2xl font-bold" style={{ color: 'var(--accent-primary)' }}>{fmt(calculations.futureValueWith)}</p></div>
          </div>
        )}
      </div>

      <CalcSharePanel
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        title="SIP Illustration"
        generateHTML={generateHTML}
        getTextSummary={getTextSummary}
        getEmailContent={getEmailContent}
        getWhatsAppContent={getWhatsAppContent}
      />
    </div>
  );
}

export default SIPStepUpCalculator;
