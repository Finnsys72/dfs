import { useState, useMemo } from 'react';
import { ArrowLeft, Share2 } from 'lucide-react';
import { CalcSharePanel, buildCalcPDF } from './CalcSharePanel';

interface TargetSIPCalculatorProps {
  onBack: () => void;
}

const fmtShort = (num: number) => {
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  return `₹${num.toLocaleString('en-IN')}`;
};
const fmt = (num: number) => `₹${Math.round(num).toLocaleString('en-IN')}`;

export function TargetSIPCalculator({ onBack }: TargetSIPCalculatorProps) {
  const [showShare, setShowShare] = useState(false);
  const [targetAmount, setTargetAmount] = useState(10000000);
  const [expectedReturn, setExpectedReturn] = useState(12);
  const [timePeriod, setTimePeriod] = useState(10);

  const calculations = useMemo(() => {
    const monthlyRate = expectedReturn / 100 / 12;
    const months = timePeriod * 12;
    const monthlySIP = targetAmount * monthlyRate / ((Math.pow(1 + monthlyRate, months) - 1) * (1 + monthlyRate));
    const totalInvested = monthlySIP * months;
    const totalGrowth = targetAmount - totalInvested;
    return { monthlySIP: Math.round(monthlySIP), totalInvested: Math.round(totalInvested), totalGrowth: Math.round(totalGrowth) };
  }, [targetAmount, expectedReturn, timePeriod]);

  const investedPercent = calculations.totalInvested > 0 ? (calculations.totalInvested / targetAmount) * 100 : 0;

  const generateHTML = () => buildCalcPDF({
    title: 'Target Amount SIP Calculator',
    inputs: [
      { label: 'Target Amount', value: fmt(targetAmount) },
      { label: 'Expected Return Rate', value: `${expectedReturn}% p.a.` },
      { label: 'Time Period', value: `${timePeriod} years` },
    ],
    results: [
      { label: 'Total Amount to be Invested', value: fmt(calculations.totalInvested) },
      { label: 'Total Growth Amount', value: fmt(calculations.totalGrowth) },
      { label: 'Monthly SIP Required to reach your target', value: fmt(calculations.monthlySIP), highlight: true },
    ],
  });

  const getTextSummary = () => {
    const date = new Date().toLocaleDateString('en-IN');
    return `*Target Amount SIP Calculator — Report*\nGenerated on: ${date}\n\n` +
      `*Inputs:*\n• Target Amount: ${fmt(targetAmount)}\n• Expected Return: ${expectedReturn}% p.a.\n• Time Period: ${timePeriod} years\n\n` +
      `*Results:*\n• Total to Invest: ${fmt(calculations.totalInvested)}\n• Total Growth: ${fmt(calculations.totalGrowth)}\n\n` +
      `💰 *Monthly SIP Required: ${fmt(calculations.monthlySIP)}*\n\n_Mutual Fund investments subject to market risks. This is an illustration only._`;
  };

  return (
    <div className="min-h-screen pb-20" style={{ backgroundColor: 'var(--bg-secondary)' }}>
      <div className="px-4 py-4 flex items-center justify-between sticky top-0 z-40 shadow-md" style={{ backgroundColor: '#F0B90B' }}>
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
            <ArrowLeft className="w-6 h-6 text-black" />
          </button>
          <h1 className="text-lg font-bold text-black">Target Amount SIP</h1>
        </div>
        <button onClick={() => setShowShare(true)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
          <Share2 className="w-5 h-5 text-black" />
        </button>
      </div>

      <div className="p-4 space-y-4">
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex justify-between items-center mb-2">
            <label className="text-sm font-medium text-gray-700">Target Amount (₹)</label>
            <span className="text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>{fmtShort(targetAmount)}</span>
          </div>
          <input type="range" min={100000} max={100000000} step={100000} value={targetAmount} onChange={(e) => setTargetAmount(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>₹1L</span><span>₹25L</span><span>₹50L</span><span>₹1Cr</span><span>₹10Cr</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex justify-between items-center mb-2">
            <label className="text-sm font-medium text-gray-700">Expected Return (% p.a.)</label>
            <span className="text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>{expectedReturn}%</span>
          </div>
          <input type="range" min={1} max={30} step={0.5} value={expectedReturn} onChange={(e) => setExpectedReturn(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>1%</span><span>10%</span><span>20%</span><span>30%</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex justify-between items-center mb-2">
            <label className="text-sm font-medium text-gray-700">Time Period (Years)</label>
            <span className="text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>{timePeriod} Years</span>
          </div>
          <input type="range" min={1} max={40} step={1} value={timePeriod} onChange={(e) => setTimePeriod(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>1 Yr</span><span>10 Yrs</span><span>20 Yrs</span><span>30 Yrs</span><span>40 Yrs</span></div>
        </div>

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
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-slate-400"></div><span className="text-sm text-gray-600">Total Amount to be Invested</span></div>
              <span className="text-base font-semibold text-gray-700">{fmt(calculations.totalInvested)}</span>
            </div>
            <div className="flex justify-between items-center py-2">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-green-500"></div><span className="text-sm text-gray-600">Total Growth Amount</span></div>
              <span className="text-base font-semibold text-green-600">{fmt(calculations.totalGrowth)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex justify-between py-2 bg-amber-50 -mx-4 px-4 rounded-lg">
            <span className="text-sm font-medium text-gray-700">Monthly SIP Required<br/>to reach your target</span>
            <span className="text-xl font-bold" style={{ color: 'var(--accent-primary)' }}>{fmt(calculations.monthlySIP)}</span>
          </div>
        </div>
      </div>

      <CalcSharePanel
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        title="Target Amount SIP Calculator"
        generateHTML={generateHTML}
        getTextSummary={getTextSummary}
      />
    </div>
  );
}

export default TargetSIPCalculator;
