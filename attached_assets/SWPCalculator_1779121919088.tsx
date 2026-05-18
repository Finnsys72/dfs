import { useState, useMemo } from 'react';
import { ArrowLeft, Share2 } from 'lucide-react';
import { CalcSharePanel, buildCalcPDF } from './CalcSharePanel';

interface SWPCalculatorProps {
  onBack: () => void;
}

const fmtShort = (num: number): string => {
  if (num >= 10000000) return `${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `${(num / 100000).toFixed(2)} L`;
  if (num >= 1000) return `${(num / 1000).toFixed(2)} K`;
  return num.toFixed(0);
};
const fmt = (num: number): string => `Rs. ${new Intl.NumberFormat('en-IN').format(Math.round(num))}`;

const inputStyle: React.CSSProperties = {
  border: '2px solid var(--accent-primary)',
  borderRadius: 10,
  padding: '8px 20px',
  fontSize: 20,
  fontWeight: 700,
  color: 'var(--accent-primary)',
  textAlign: 'center',
  width: 200,
  outline: 'none',
  background: 'white',
  appearance: 'textfield' as React.CSSProperties['appearance'],
  MozAppearance: 'textfield',
};

export default function SWPCalculator({ onBack }: SWPCalculatorProps) {
  const [showShare, setShowShare] = useState(false);
  const [investmentAmount, setInvestmentAmount] = useState(10000000);
  const [investmentAmountStr, setInvestmentAmountStr] = useState('10000000');
  const [withdrawalPerLakh, setWithdrawalPerLakh] = useState(750);
  const [withdrawalStr, setWithdrawalStr] = useState('750');
  const [expectedReturn, setExpectedReturn] = useState(12);
  const [returnStr, setReturnStr] = useState('12');
  const [swpPeriod, setSwpPeriod] = useState(5);
  const [periodStr, setPeriodStr] = useState('5');

  const setIA = (v: number) => { const c = Math.max(100000, Math.min(100000000, v)); setInvestmentAmount(c); setInvestmentAmountStr(String(c)); };
  const setWL = (v: number) => { const c = Math.max(100, Math.min(2000, v)); setWithdrawalPerLakh(c); setWithdrawalStr(String(c)); };
  const setRet = (v: number) => { const c = Math.max(1, Math.min(30, v)); setExpectedReturn(c); setReturnStr(String(c)); };
  const setSP = (v: number) => { const c = Math.max(1, Math.min(30, v)); setSwpPeriod(c); setPeriodStr(String(c)); };

  const calculations = useMemo(() => {
    const investmentInLakhs = investmentAmount / 100000;
    const monthlyWithdrawal = withdrawalPerLakh * investmentInLakhs;
    const monthlyRate = expectedReturn / 100 / 12;
    const totalMonths = swpPeriod * 12;
    let balance = investmentAmount, totalWithdrawn = 0, monthsLasted = 0;
    for (let month = 1; month <= totalMonths; month++) {
      balance = balance + balance * monthlyRate - monthlyWithdrawal;
      totalWithdrawn += monthlyWithdrawal;
      if (balance <= 0) { balance = 0; monthsLasted = month; break; }
      monthsLasted = month;
    }
    const finalBalance = Math.max(0, balance);
    const totalGrowth = finalBalance + totalWithdrawn - investmentAmount;
    return {
      monthlyWithdrawal, totalWithdrawn, finalBalance, totalGrowth,
      monthsLasted, yearsLasted: Math.floor(monthsLasted / 12),
      remainingMonths: monthsLasted % 12, corpusExhausted: balance <= 0,
    };
  }, [investmentAmount, withdrawalPerLakh, expectedReturn, swpPeriod]);


  const generateHTML = (clientName?: string) => buildCalcPDF({ clientName,
    title: 'SWP Calculator',
    inputs: [
      { label: 'Total Investment Amount', value: fmt(investmentAmount) },
      { label: 'Withdrawal Rate', sub: 'per Lakh per month', value: `Rs. ${withdrawalPerLakh}` },
      { label: 'Expected Return Rate', value: `${expectedReturn}% p.a.` },
      { label: 'SWP Period', value: `${swpPeriod} years` },
    ],
    results: [
      { label: 'Monthly Withdrawal Amount', value: fmt(calculations.monthlyWithdrawal), highlight: true },
      { label: 'Final Corpus Balance', value: fmt(calculations.finalBalance) },
      { label: 'Total Growth Earned', value: fmt(calculations.totalGrowth) },
      { label: `Total Withdrawn over ${swpPeriod} years`, value: fmt(calculations.totalWithdrawn) },
      ...(calculations.corpusExhausted
        ? [{ label: 'Warning', value: `Corpus exhausted after ${calculations.yearsLasted} yrs ${calculations.remainingMonths} months` }]
        : []),
    ],
    notes: calculations.corpusExhausted
      ? `Corpus will be exhausted after ${calculations.yearsLasted} years and ${calculations.remainingMonths} months with the current withdrawal rate.`
      : `After ${swpPeriod} years, ${fmt(calculations.finalBalance)} will still remain in your corpus.`,
  });

  const getTextSummary = () => {
    const date = new Date().toLocaleDateString('en-IN');
    return `*SWP Calculator — Report*\nGenerated on: ${date}\n\n` +
      `*Inputs:*\n• Investment: ${fmt(investmentAmount)}\n• Withdrawal: Rs. ${withdrawalPerLakh} per Lakh/month\n• Return: ${expectedReturn}% p.a.\n• Period: ${swpPeriod} years\n\n` +
      `*Results:*\n• Monthly Withdrawal: ${fmt(calculations.monthlyWithdrawal)}\n• Total Withdrawn: ${fmt(calculations.totalWithdrawn)}\n• Total Growth: ${fmt(calculations.totalGrowth)}\n• Final Balance: ${fmt(calculations.finalBalance)}\n` +
      (calculations.corpusExhausted ? `\n⚠️ Corpus exhausted after ${calculations.yearsLasted} yrs ${calculations.remainingMonths} months\n` : '') +
      `\n_This is an illustration only. Actual returns may vary._`;
  };

  return (
    <div className="flex flex-col min-h-screen" style={{ backgroundColor: 'var(--bg-secondary)' }}>
      <div className="sticky top-0 z-40 flex items-center justify-between px-4 py-3" style={{ backgroundColor: 'var(--accent-primary)' }}>
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-1"><ArrowLeft className="w-6 h-6 text-black" /></button>
          <h1 className="text-lg font-semibold text-black">SWP Calculator</h1>
        </div>
        <button onClick={() => setShowShare(true)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
          <Share2 className="w-5 h-5 text-black" />
        </button>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4 pb-24">
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="block text-sm font-medium mb-2" style={{ color: 'var(--accent-primary)' }}>What is your total investment amount?</label>
          <div className="flex items-center justify-center mb-3">
            <input
              type="number"
              style={inputStyle}
              value={investmentAmountStr}
              onChange={(e) => {
                setInvestmentAmountStr(e.target.value);
                const v = parseFloat(e.target.value);
                if (!isNaN(v)) setInvestmentAmount(Math.max(100000, Math.min(100000000, v)));
              }}
              onBlur={() => setIA(investmentAmount)}
            />
          </div>
          <p className="text-center text-xs text-gray-400 mb-2">{fmtShort(investmentAmount)}</p>
          <input type="range" min={100000} max={100000000} step={100000} value={investmentAmount} onChange={(e) => { const v = Number(e.target.value); setInvestmentAmount(v); setInvestmentAmountStr(String(v)); }} className="w-full accent-yellow-500" />
          <div className="flex justify-between text-xs text-gray-500 mt-1"><span>1 Lakh</span><span>10 Crore</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="block text-sm font-medium mb-2" style={{ color: 'var(--accent-primary)' }}>What is the withdrawal rate per Lakh per month?</label>
          <div className="flex items-center justify-center mb-3">
            <input
              type="number"
              style={inputStyle}
              value={withdrawalStr}
              onChange={(e) => {
                setWithdrawalStr(e.target.value);
                const v = parseFloat(e.target.value);
                if (!isNaN(v)) setWithdrawalPerLakh(Math.max(100, Math.min(2000, v)));
              }}
              onBlur={() => setWL(withdrawalPerLakh)}
            />
          </div>
          <input type="range" min={100} max={2000} step={50} value={withdrawalPerLakh} onChange={(e) => { const v = Number(e.target.value); setWithdrawalPerLakh(v); setWithdrawalStr(String(v)); }} className="w-full accent-yellow-500" />
          <div className="flex justify-between text-xs text-gray-500 mt-1"><span>Rs. 100</span><span>Rs. 2000</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="block text-sm font-medium mb-2" style={{ color: 'var(--accent-primary)' }}>What is the expected scheme growth rate?</label>
          <div className="flex items-center justify-center mb-3">
            <input
              type="number"
              style={inputStyle}
              step="0.5"
              value={returnStr}
              onChange={(e) => {
                setReturnStr(e.target.value);
                const v = parseFloat(e.target.value);
                if (!isNaN(v)) setExpectedReturn(Math.max(1, Math.min(30, v)));
              }}
              onBlur={() => setRet(expectedReturn)}
            />
          </div>
          <input type="range" min={1} max={30} step={0.5} value={expectedReturn} onChange={(e) => { const v = Number(e.target.value); setExpectedReturn(v); setReturnStr(String(v)); }} className="w-full accent-yellow-500" />
          <div className="flex justify-between text-xs text-gray-500 mt-1"><span>1%</span><span>30%</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="block text-sm font-medium mb-2" style={{ color: 'var(--accent-primary)' }}>What is the SWP period (in years)?</label>
          <div className="flex items-center justify-center mb-3">
            <input
              type="number"
              style={inputStyle}
              value={periodStr}
              onChange={(e) => {
                setPeriodStr(e.target.value);
                const v = parseInt(e.target.value, 10);
                if (!isNaN(v)) setSwpPeriod(Math.max(1, Math.min(30, v)));
              }}
              onBlur={() => setSP(swpPeriod)}
            />
          </div>
          <input type="range" min={1} max={30} step={1} value={swpPeriod} onChange={(e) => { const v = Number(e.target.value); setSwpPeriod(v); setPeriodStr(String(v)); }} className="w-full accent-yellow-500" />
          <div className="flex justify-between text-xs text-gray-500 mt-1"><span>1 Year</span><span>30 Years</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="space-y-3">
            <div className="text-center border-b border-gray-100 pb-3">
              <p className="text-sm text-amber-500 font-semibold mb-1">Monthly Withdrawal Amount</p>
              <p className="text-2xl font-bold" style={{ color: 'var(--accent-primary)' }}>{fmt(calculations.monthlyWithdrawal)}</p>
            </div>
            <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-lime-500 mb-1">Final Corpus Balance</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.finalBalance)}</p></div>
            <div className="text-center"><p className="text-sm text-red-400 mb-1">Total Withdrawn in {swpPeriod} years</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.totalWithdrawn)}</p></div>
          </div>
        </div>

        {calculations.corpusExhausted && (
          <div className="bg-red-50 rounded-xl p-3 text-center"><p className="text-sm text-red-600 font-medium">Corpus will exhaust after {calculations.yearsLasted} years {calculations.remainingMonths} months</p></div>
        )}
      </div>

      <CalcSharePanel
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        title="SWP Calculator"
        generateHTML={generateHTML}
        getTextSummary={getTextSummary}
      />
    </div>
  );
}
