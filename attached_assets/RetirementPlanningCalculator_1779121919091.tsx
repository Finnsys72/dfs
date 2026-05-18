import { useState, useMemo } from 'react';
import { ArrowLeft, Share2 } from 'lucide-react';
import { CalcSharePanel, buildCalcPDF } from './CalcSharePanel';

interface RetirementPlanningCalculatorProps {
  onBack: () => void;
}

const fmt = (num: number) => `Rs. ${Math.round(num).toLocaleString('en-IN')}`;

export function RetirementPlanningCalculator({ onBack }: RetirementPlanningCalculatorProps) {
  const [showShare, setShowShare] = useState(false);
  const [retirementAmount, setRetirementAmount] = useState(20000000);
  const [currentAge, setCurrentAge] = useState(25);
  const [retirementAge, setRetirementAge] = useState(75);
  const [inflationRate, setInflationRate] = useState(7.5);
  const [expectedReturn, setExpectedReturn] = useState(12.5);
  const [currentSavings, setCurrentSavings] = useState(100000);

  const calculations = useMemo(() => {
    const yearsToSave = retirementAge - currentAge;
    const months = yearsToSave * 12;
    const inflationAdjustedAmount = retirementAmount * Math.pow(1 + inflationRate / 100, yearsToSave);
    const savingsGrowth = currentSavings * Math.pow(1 + expectedReturn / 100, yearsToSave);
    const finalTarget = Math.max(0, inflationAdjustedAmount - savingsGrowth);
    const monthlyRate = expectedReturn / 100 / 12;
    let monthlySIP = 0;
    if (months > 0 && monthlyRate > 0) {
      monthlySIP = finalTarget * monthlyRate / ((Math.pow(1 + monthlyRate, months) - 1) * (1 + monthlyRate));
    }
    const totalInvested = monthlySIP * months;
    const totalGrowth = finalTarget - totalInvested;
    return {
      inflationAdjustedAmount: Math.round(inflationAdjustedAmount),
      savingsGrowth: Math.round(savingsGrowth),
      finalTarget: Math.round(finalTarget),
      yearsToSave,
      monthlySIP: Math.round(monthlySIP),
      totalInvested: Math.round(totalInvested),
      totalGrowth: Math.round(totalGrowth),
    };
  }, [retirementAmount, currentAge, retirementAge, inflationRate, expectedReturn, currentSavings]);

  const investedPercent = calculations.totalInvested > 0 && calculations.finalTarget > 0
    ? (calculations.totalInvested / calculations.finalTarget) * 100 : 0;

  const generateHTML = (clientName?: string) => buildCalcPDF({ clientName,
    title: 'Retirement Planning Calculator',
    inputs: [
      { label: 'Retirement Amount', value: fmt(retirementAmount) },
      { label: 'Your Age Today', value: `${currentAge} years` },
      { label: 'Retirement Age', value: `${retirementAge} years` },
      { label: 'Expected Inflation Rate', value: `${inflationRate}% p.a.` },
      { label: 'Expected Return Rate', value: `${expectedReturn}% p.a.` },
      { label: 'Current Savings', value: fmt(currentSavings) },
    ],
    results: [
      { label: 'Retirement Amount (Inflation adjusted)', value: fmt(calculations.inflationAdjustedAmount) },
      { label: 'Growth of Your Savings Amount', sub: `at ${expectedReturn}% p.a.`, value: fmt(calculations.savingsGrowth) },
      { label: 'Final Targeted Amount', sub: '(minus growth of savings)', value: fmt(calculations.finalTarget) },
      { label: 'Years to Save', value: `${calculations.yearsToSave} years` },
      { label: `Total Amount Invested in ${calculations.yearsToSave} years`, value: fmt(calculations.totalInvested) },
      { label: 'Total Growth Amount', value: fmt(calculations.totalGrowth) },
      { label: 'Monthly Savings Required', value: fmt(calculations.monthlySIP), highlight: true },
    ],
  });

  const getTextSummary = () => {
    const date = new Date().toLocaleDateString('en-IN');
    return `*Retirement Planning Calculator — Report*\nGenerated on: ${date}\n\n` +
      `*Inputs:*\n• Retirement Amount: ${fmt(retirementAmount)}\n• Age Today: ${currentAge} yrs\n• Retirement Age: ${retirementAge} yrs\n• Inflation Rate: ${inflationRate}% p.a.\n• Return Rate: ${expectedReturn}% p.a.\n• Current Savings: ${fmt(currentSavings)}\n\n` +
      `*Results:*\n• Inflation Adjusted Amount: ${fmt(calculations.inflationAdjustedAmount)}\n• Savings Growth: ${fmt(calculations.savingsGrowth)}\n• Final Target: ${fmt(calculations.finalTarget)}\n• Years to Save: ${calculations.yearsToSave}\n• Total Invested: ${fmt(calculations.totalInvested)}\n• Total Growth: ${fmt(calculations.totalGrowth)}\n\n` +
      `💰 *Monthly Savings Required: ${fmt(calculations.monthlySIP)}*\n\n_Mutual Fund investments subject to market risks. This is an illustration only._`;
  };

  return (
    <div className="min-h-screen pb-20" style={{ backgroundColor: 'var(--bg-secondary)' }}>
      <div className="px-4 py-4 flex items-center justify-between sticky top-0 z-40 shadow-md" style={{ backgroundColor: '#F0B90B' }}>
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
            <ArrowLeft className="w-6 h-6 text-black" />
          </button>
          <h1 className="text-lg font-bold text-black">Retirement Planning</h1>
        </div>
        <button onClick={() => setShowShare(true)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
          <Share2 className="w-5 h-5 text-black" />
        </button>
      </div>

      <div className="p-4 space-y-4">
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>Amount you want to have for your retirement (Rs)</label>
          <div className="flex justify-center my-3"><span className="px-6 py-2 border border-gray-300 rounded-lg text-lg font-semibold" style={{ color: 'var(--accent-primary)' }}>{retirementAmount.toLocaleString('en-IN')}</span></div>
          <input type="range" min={5000000} max={1000000000} step={500000} value={retirementAmount} onChange={(e) => setRetirementAmount(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>50L</span><span>20 Cr</span><span>40 Cr</span><span>60 Cr</span><span>80 Cr</span><span>100 Cr</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>Your age today (in years)</label>
          <div className="flex justify-center my-3"><span className="px-6 py-2 border border-gray-300 rounded-lg text-lg font-semibold" style={{ color: 'var(--accent-primary)' }}>{currentAge}</span></div>
          <input type="range" min={10} max={100} step={1} value={currentAge} onChange={(e) => setCurrentAge(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>10</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>Age you plan to retire (in years)</label>
          <div className="flex justify-center my-3"><span className="px-6 py-2 border border-gray-300 rounded-lg text-lg font-semibold" style={{ color: 'var(--accent-primary)' }}>{retirementAge}</span></div>
          <input type="range" min={currentAge + 1} max={100} step={1} value={retirementAge} onChange={(e) => setRetirementAge(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>{currentAge + 1}</span><span>50</span><span>75</span><span>100</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>The expected rate of inflation over the years (% per annum)</label>
          <div className="flex justify-center my-3"><span className="px-6 py-2 border border-gray-300 rounded-lg text-lg font-semibold" style={{ color: 'var(--accent-primary)' }}>{inflationRate}</span></div>
          <input type="range" min={5} max={15} step={0.5} value={inflationRate} onChange={(e) => setInflationRate(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>5</span><span>7.5</span><span>10</span><span>12.5</span><span>15</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>The expected rate of return on your investments (% per annum)</label>
          <div className="flex justify-center my-3"><span className="px-6 py-2 border border-gray-300 rounded-lg text-lg font-semibold" style={{ color: 'var(--accent-primary)' }}>{expectedReturn}</span></div>
          <input type="range" min={5} max={20} step={0.5} value={expectedReturn} onChange={(e) => setExpectedReturn(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>5</span><span>7.5</span><span>10</span><span>12.5</span><span>15</span><span>17.5</span><span>20</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>Your Current savings (Rs)</label>
          <div className="flex justify-center my-3"><span className="px-6 py-2 border border-gray-300 rounded-lg text-lg font-semibold" style={{ color: 'var(--accent-primary)' }}>{currentSavings.toLocaleString('en-IN')}</span></div>
          <input type="range" min={0} max={100000000} step={50000} value={currentSavings} onChange={(e) => setCurrentSavings(Number(e.target.value))} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500" />
          <div className="flex justify-between text-xs text-gray-400 mt-1"><span>0</span><span>2 Cr</span><span>4 Cr</span><span>6 Cr</span><span>8 Cr</span><span>10 Cr</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <h3 className="font-semibold text-gray-900 mb-4 text-center">Break-up of Total Payment</h3>
          <div className="flex justify-center mb-4">
            <div className="relative w-48 h-48">
              <svg viewBox="0 0 36 36" className="w-full h-full">
                <circle cx="18" cy="18" r="14" fill="#84cc16" />
                <circle cx="18" cy="18" r="14" fill="transparent" stroke="#60a5fa" strokeWidth="28" strokeDasharray={`${investedPercent * 0.88} ${100}`} strokeDashoffset="0" transform="rotate(-90 18 18)" />
              </svg>
            </div>
          </div>
          <div className="flex justify-center gap-6 text-sm mb-4"><span className="text-blue-400 font-medium">Amount Invested</span><span className="text-lime-500 font-medium">Total Growth</span></div>
          <div className="space-y-3 pt-2 border-t border-gray-100">
            <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-blue-400 mb-1">Total Amount Invested in {calculations.yearsToSave} years</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.totalInvested)}</p></div>
            <div className="text-center"><p className="text-sm text-lime-500 mb-1">Total Growth Amount</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.totalGrowth)}</p></div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm space-y-4">
          <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-gray-500 mb-1">Retirement Amount (Inflation adjusted)</p><p className="text-xl font-bold" style={{ color: 'var(--accent-primary)' }}>{fmt(calculations.inflationAdjustedAmount)}</p></div>
          <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-gray-500 mb-1">Growth of your Savings Amount</p><p className="text-xs text-gray-400 mb-1">({expectedReturn}% per annum)</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.savingsGrowth)}</p></div>
          <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-gray-500 mb-1">Final Targeted Amount</p><p className="text-xs text-gray-400 mb-1">(Minus growth of your savings amount)</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.finalTarget)}</p></div>
          <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-gray-500 mb-1">Number of years you need to save</p><p className="text-xl font-bold text-gray-900">{calculations.yearsToSave} Years</p></div>
          <div className="text-center"><p className="text-sm text-gray-500 mb-1">Monthly Savings required</p><p className="text-2xl font-bold" style={{ color: 'var(--accent-primary)' }}>{fmt(calculations.monthlySIP)}</p></div>
        </div>
      </div>

      <CalcSharePanel
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        title="Retirement Planning Calculator"
        generateHTML={generateHTML}
        getTextSummary={getTextSummary}
      />
    </div>
  );
}

export default RetirementPlanningCalculator;
